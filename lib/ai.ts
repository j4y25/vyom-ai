import {
  acquireConcurrentSlot,
  enforceCloudBudget,
  readBudgetEnvConfig,
  recordUsageEvent,
} from "./budget";
import { matchVoiceCommand } from "./commands";
import { buildSystemPrompt } from "./prompts";
import { formatProviderAttribution } from "./providers";
import { streamSarvamChat } from "./sarvam";
import { type ResolvedRuntimeConfig } from "./settings";
import { retrieveTrainingMatches } from "./training";
import {
  TOOL_DEFINITIONS,
  executeToolCall,
  parseTimerDuration,
} from "./tools";
import type {
  ClientAction,
  MemoryItem,
  Msg,
  NoteItem,
  ResponseStyle,
  StreamChunk,
  TaskItem,
  ToolTrace,
  TrainingItem,
} from "./types";

export type TurnContext = {
  userId: string;
  userName: string;
  modelId: string;
  messages: Msg[];
  memories: MemoryItem[];
  tasks: TaskItem[];
  notes: NoteItem[];
  trainingItems?: TrainingItem[];
  preferredLanguage?: string;
  documentContext?: string;
  responseStyle: ResponseStyle;
  customInstructions: string;
  config: ResolvedRuntimeConfig;
  signal: AbortSignal;
};

function buildContextPrompt(ctx: TurnContext, enableUniversalTools: boolean): string {
  const lastUser = [...ctx.messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const trainingMatches = retrieveTrainingMatches(lastUser, ctx.trainingItems ?? [], 4);
  const attr = formatProviderAttribution(ctx.modelId);
  return buildSystemPrompt({
    userName: ctx.userName,
    responseStyle: ctx.responseStyle,
    preferredLanguage: ctx.preferredLanguage ?? ctx.config.voice.preferredLanguage,
    activeProviderLabel: `${attr.providerName} (${attr.modelLabel})`,
    customInstructions: ctx.customInstructions,
    memories: ctx.memories,
    tasks: ctx.tasks,
    notes: ctx.notes,
    trainingMatches,
    documentContext: ctx.documentContext,
    enableUniversalTools,
  });
}

async function* parseSseLines(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed) yield trimmed;
      }
    }
    if (buffer.trim()) yield buffer.trim();
  } finally {
    reader.releaseLock();
  }
}

export function extractTopicAndSentenceLimit(raw: string): {
  topic: string;
  maxSentences?: number;
} {
  let text = raw.trim().replace(/\?+$/, "");
  const sentMatch = text.match(/\bin\s+(\d+)\s+(?:crisp|short|brief|simple)?\s*sentences?\b/i);
  const maxSentences = sentMatch ? Math.max(1, Math.min(8, Number(sentMatch[1]))) : undefined;

  text = text
    .replace(/\bin\s+\d+\s+(?:crisp|short|brief|simple)?\s*sentences?\b/gi, "")
    .replace(/\b(?:simply|briefly|concisely|in simple terms|like i'm five|eli5|please)\b/gi, "")
    .replace(
      /^(?:can you\s+|could you\s+|please\s+)?(?:explain|describe|summarize|tell me about|tell me|define|search for)\s+/i,
      ""
    )
    .replace(/^(?:what is|what are|who is|who was|how does|how do|why is|why does|what)\s+/i, "")
    .trim()
    .replace(/\s+(?:is|are|was|were|works?)$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  return { topic: text, maxSentences };
}

function takeSentences(text: string, count: number): string {
  const sentences = text.match(/[^.!?]+[.!?]+(?:\s|$)/g);
  if (!sentences || sentences.length <= count) return text;
  return sentences.slice(0, count).join("").trim();
}

// --- Built-in VYOM Core (zero external keys needed) ---
async function* runLocalCore(ctx: TurnContext): AsyncGenerator<StreamChunk> {
  const lastUser = [...ctx.messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const matched = matchVoiceCommand(lastUser);

  const emitTool = async (
    name: string,
    args: Record<string, unknown>,
    statusText: string
  ): Promise<{ trace: ToolTrace; action?: ClientAction; resultText: string; chunks: StreamChunk[] }> => {
    const chunks: StreamChunk[] = [{ type: "status", text: statusText }];
    const res = await executeToolCall(ctx.userId, name, args);
    chunks.push({ type: "tool", tool: res.trace });
    if (res.action) chunks.push({ type: "action", action: res.action });
    return { ...res, chunks };
  };

  if (matched) {
    switch (matched.kind) {
      case "weather": {
        const res = await emitTool("get_weather", { location: matched.location }, `Checking weather for ${matched.location}...`);
        for (const c of res.chunks) yield c;
        if (res.trace.status === "done" && res.trace.data) {
          const d = res.trace.data as Record<string, unknown>;
          yield {
            type: "text",
            delta: `Currently in **${d.city}${d.country ? `, ${d.country}` : ""}**, it is **${d.temperatureC}°C (${d.temperatureF}°F)** with **${String(d.condition).toLowerCase()}**. Humidity is ${d.humidity}% and winds are at ${d.windKmh} km/h.`,
          };
        } else {
          yield { type: "text", delta: `I couldn't retrieve the weather right now: ${res.trace.summary}` };
        }
        return;
      }
      case "calculate": {
        const res = await emitTool("calculate", { expression: matched.expression }, "Computing result...");
        for (const c of res.chunks) yield c;
        if (res.trace.status === "done" && res.trace.data) {
          const d = res.trace.data as Record<string, unknown>;
          yield {
            type: "text",
            delta: `**${d.expression}** equals **${d.result}**${d.note ? ` *(${d.note})*` : ""}.`,
          };
        } else {
          yield { type: "text", delta: `I couldn't evaluate \`${matched.expression}\`: ${res.trace.summary}` };
        }
        return;
      }
      case "set_timer": {
        const parsed = parseTimerDuration(matched.rawDuration);
        if (!parsed) {
          yield { type: "text", delta: "Tell me how long the timer should run — for example, `Set a timer for 5 minutes`." };
          return;
        }
        const res = await emitTool("set_timer", parsed, "Starting timer...");
        for (const c of res.chunks) yield c;
        yield {
          type: "text",
          delta: `Timer armed for **${res.trace.summary.replace("Timer set: ", "")}**. I'll alert you when it finishes.`,
        };
        return;
      }
      case "add_note": {
        const res = await emitTool("create_note", { content: matched.content }, "Saving note...");
        for (const c of res.chunks) yield c;
        yield { type: "text", delta: `Saved to your notes: **"${matched.content}"**.` };
        return;
      }
      case "add_task": {
        const res = await emitTool("create_task", { title: matched.title }, "Adding task...");
        for (const c of res.chunks) yield c;
        yield { type: "text", delta: `Task added: **${matched.title}**.` };
        return;
      }
      case "complete_task": {
        const res = await emitTool("complete_task", { title: matched.title }, "Updating task...");
        for (const c of res.chunks) yield c;
        yield {
          type: "text",
          delta:
            res.trace.status === "done"
              ? `Marked **${res.trace.summary.replace("Completed ", "")}** as completed.`
              : res.trace.summary,
        };
        return;
      }
      case "remember": {
        const res = await emitTool("save_memory", { fact: matched.fact }, "Updating memory...");
        for (const c of res.chunks) yield c;
        yield { type: "text", delta: `Understood, ${ctx.userName}. I'll remember: **${matched.fact}**.` };
        return;
      }
      case "open_site": {
        const res = await emitTool("open_url", { url: matched.url, label: matched.label }, `Launching ${matched.label}...`);
        for (const c of res.chunks) yield c;
        yield { type: "text", delta: `Opening **${matched.label}** for you now.` };
        return;
      }
      case "search_web": {
        const urlMap = {
          google: `https://www.google.com/search?q=${encodeURIComponent(matched.query)}`,
          youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(matched.query)}`,
          github: `https://github.com/search?q=${encodeURIComponent(matched.query)}`,
        };
        const label = `${matched.engine[0].toUpperCase() + matched.engine.slice(1)} Search: ${matched.query}`;
        const res = await emitTool("open_url", { url: urlMap[matched.engine], label }, `Searching ${matched.engine}...`);
        for (const c of res.chunks) yield c;
        yield { type: "text", delta: `Launched a ${matched.engine} search for **"${matched.query}"**.` };
        return;
      }
      case "search_wiki": {
        const res = await emitTool("search_knowledge", { query: matched.query }, `Looking up "${matched.query}"...`);
        for (const c of res.chunks) yield c;
        if (res.trace.data) {
          const d = res.trace.data as Record<string, unknown>;
          yield { type: "text", delta: `### ${d.title}\n\n${d.summary}` };
        }
        return;
      }
      case "system_status": {
        const res = await emitTool("system_status", {}, "Running system diagnostics...");
        for (const c of res.chunks) yield c;
        const d = (res.trace.data ?? {}) as Record<string, unknown>;
        yield {
          type: "text",
          delta: `All local systems are nominal, ${ctx.userName}.\n\n- **Database Engine:** \`${d.engine}\` (${d.detail})\n- **Saved Notes:** ${d.notesCount}\n- **Open Tasks:** ${d.tasksOpen}\n- **Stored Memories:** ${d.memoriesCount}\n- **VYOM Orb & Voice:** Online`,
        };
        return;
      }
      case "time": {
        const now = new Date();
        const formatted = now.toLocaleString("en-US", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        });
        yield { type: "text", delta: `It is currently **${formatted}** (server local time).` };
        return;
      }
      default:
        break;
    }
  }

  // Conversational intelligence + live factual lookup on VYOM Local Core
  const lower = lastUser.toLowerCase().trim();
  if (/^(hi|hello|hey|namaste|good morning|good afternoon|good evening|yo)\b/.test(lower) && lower.length < 40) {
    const openCount = ctx.tasks.filter((t) => !t.completed).length;
    yield {
      type: "text",
      delta: `Ready when you are, **${ctx.userName}**.${
        openCount > 0 ? ` You have **${openCount} open task${openCount === 1 ? "" : "s"}**.` : ""
      } What are we exploring today?`,
    };
    return;
  }

  if (/\b(who are you|what can you do|help|capabilities|commands)\b/i.test(lower) && lower.length < 80) {
    yield {
      type: "text",
      delta: [
        `I'm **VYOM**, an independent multilingual hybrid AI workspace.`,
        "",
        "**Active capabilities:**",
        "- **Multilingual Intelligence & Sarvam AI:** Supports English, Gujarati, Hindi, and regional Indian conversations & translation (when enabled in backend budget caps).",
        "- **VYOM Voice:** Push-to-talk, wake word (*\"Hey Vyom\"*), and optional speech playback.",
        "- **VYOM Intelligence:** Attach PDFs, Markdown, CSV, or text files for local extraction and Q&A.",
        "- **Tools & Spaces:** Timers, notes, tasks, calculations, weather, knowledge cards, and saved Spaces.",
      ].join("\n"),
    };
    return;
  }

  if (/\b(my tasks|show tasks|what are my tasks|list tasks)\b/i.test(lower)) {
    const open = ctx.tasks.filter((t) => !t.completed);
    yield {
      type: "text",
      delta: open.length
        ? `Your open tasks:\n${open.map((t, i) => `${i + 1}. **${t.title}** (${t.priority})`).join("\n")}`
        : "Your task queue is completely clear.",
    };
    return;
  }

  if (/\b(my notes|show notes|list notes)\b/i.test(lower)) {
    yield {
      type: "text",
      delta: ctx.notes.length
        ? `Recent notes:\n${ctx.notes.slice(0, 6).map((n) => `- **${n.title}**: ${n.content}`).join("\n")}`
        : "You don't have any saved notes yet. Say *\"Take a note: ...\"* to create one.",
    };
    return;
  }

  if (/\b(what do you remember|my memories|what do you know about me)\b/i.test(lower)) {
    yield {
      type: "text",
      delta: ctx.memories.length
        ? `Here is what I remember:\n${ctx.memories.map((m) => `- ${m.fact}`).join("\n")}`
        : "No persistent memories saved yet. Say *\"Remember that ...\"* anytime.",
    };
    return;
  }

  // Trained Q&A & Knowledge Base lookup (user-trained priority over built-in corpus)
  const trainedMatches = retrieveTrainingMatches(lastUser, ctx.trainingItems ?? [], 3);
  const topTrained = trainedMatches[0];
  if (
    topTrained &&
    ((topTrained.source === "user" && topTrained.score >= 0.36) || topTrained.score >= 0.48)
  ) {
    yield {
      type: "text",
      delta:
        topTrained.kind === "doc"
          ? `### ${topTrained.prompt}\n\n${topTrained.response}`
          : topTrained.response,
    };
    return;
  }

  // Question lookup via Wikipedia/DuckDuckGo/StackOverflow
  const { topic: questionTopic, maxSentences } = extractTopicAndSentenceLimit(lastUser);

  if (questionTopic.length >= 2 && questionTopic.length <= 120) {
    const res = await emitTool("search_knowledge", { query: questionTopic }, `Searching knowledge for "${questionTopic}"...`);
    for (const c of res.chunks) yield c;
    const d = res.trace.data as { title?: string; summary?: string; source?: string; url?: string } | undefined;
    if (d?.summary && !d.summary.startsWith("No instant knowledge card")) {
      const formatted = maxSentences ? takeSentences(d.summary, maxSentences) : d.summary;
      yield {
        type: "text",
        delta: maxSentences
          ? `${formatted}`
          : `### ${d.title}\n\n${formatted}${
              d.url ? `\n\n*Source: [${d.source}](${d.url})*` : ""
            }`,
      };
      return;
    }
  }

  yield {
    type: "text",
    delta: `I don't have a trained response for **"${lastUser.slice(0, 80)}"** yet. Open **Train AI** in the sidebar to teach me this answer, or switch to an **All-AI Cloud** model in the sidebar for generative reasoning.`,
  };
}

// --- OpenAI-Compatible Streaming + Native Tool Loop (OpenAI, Groq, OpenRouter) ---
async function* runOpenAiCompat(
  ctx: TurnContext,
  url: string,
  apiKey: string,
  model: string,
  extraHeaders: Record<string, string> = {}
): AsyncGenerator<StreamChunk> {
  const systemPrompt = buildContextPrompt(ctx, false);

  type OaiMsg = {
    role: string;
    content: string | null;
    tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
    tool_call_id?: string;
  };

  const convo: OaiMsg[] = [
    { role: "system", content: systemPrompt },
    ...ctx.messages.map((m) => ({ role: m.role, content: m.content })),
  ];

  const tools = TOOL_DEFINITIONS.map((t) => ({
    type: "function" as const,
    function: t,
  }));

  for (let round = 0; round < 3; round++) {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
        ...extraHeaders,
      },
      body: JSON.stringify({
        model,
        messages: convo,
        tools,
        tool_choice: "auto",
        stream: true,
      }),
      signal: ctx.signal,
    });

    if (!res.ok || !res.body) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Provider returned ${res.status}: ${errBody.slice(0, 220)}`);
    }

    let textAcc = "";
    const toolAcc = new Map<number, { id: string; name: string; arguments: string }>();

    for await (const line of parseSseLines(res.body, ctx.signal)) {
      const raw = line.replace(/^data:\s*/, "");
      if (raw === "[DONE]" || !raw.startsWith("{")) continue;
      const j = JSON.parse(raw) as {
        error?: { message?: string };
        choices?: {
          delta?: {
            content?: string;
            tool_calls?: {
              index: number;
              id?: string;
              function?: { name?: string; arguments?: string };
            }[];
          };
        }[];
      };
      if (j.error) throw new Error(j.error.message || "Provider stream error");
      const delta = j.choices?.[0]?.delta;
      if (!delta) continue;
      if (delta.content) {
        textAcc += delta.content;
        yield { type: "text", delta: delta.content };
      }
      if (delta.tool_calls) {
        for (const tc of delta.tool_calls) {
          const entry = toolAcc.get(tc.index) ?? { id: tc.id || `call_${tc.index}`, name: "", arguments: "" };
          if (tc.id) entry.id = tc.id;
          if (tc.function?.name) entry.name += tc.function.name;
          if (tc.function?.arguments) entry.arguments += tc.function.arguments;
          toolAcc.set(tc.index, entry);
        }
      }
    }

    if (toolAcc.size === 0) break;

    const calls = [...toolAcc.values()];
    convo.push({
      role: "assistant",
      content: textAcc || null,
      tool_calls: calls.map((c) => ({
        id: c.id,
        type: "function",
        function: { name: c.name, arguments: c.arguments },
      })),
    });

    for (const c of calls) {
      yield { type: "status", text: `Running ${c.name.replace(/_/g, " ")}...` };
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(c.arguments || "{}");
      } catch {
        args = {};
      }
      const executed = await executeToolCall(ctx.userId, c.name, args);
      yield { type: "tool", tool: executed.trace };
      if (executed.action) yield { type: "action", action: executed.action };
      convo.push({ role: "tool", tool_call_id: c.id, content: executed.resultText });
    }
  }
}

// --- Google Gemini Native SSE Streaming + Function Calling ---
async function* runGemini(ctx: TurnContext, model: string): AsyncGenerator<StreamChunk> {
  const systemPrompt = buildContextPrompt(ctx, false);

  type GeminiPart =
    | { text: string }
    | { functionCall: { name: string; args: Record<string, unknown> } }
    | { functionResponse: { name: string; response: { result: string } } };

  const contents: { role: "user" | "model"; parts: GeminiPart[] }[] = ctx.messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse`;

  for (let round = 0; round < 3; round++) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": ctx.config.geminiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        tools: [{ functionDeclarations: TOOL_DEFINITIONS }],
      }),
      signal: ctx.signal,
    });

    if (!res.ok || !res.body) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Gemini returned ${res.status}: ${errBody.slice(0, 220)}`);
    }

    const modelParts: GeminiPart[] = [];
    const fnCalls: { name: string; args: Record<string, unknown> }[] = [];

    for await (const line of parseSseLines(res.body, ctx.signal)) {
      const raw = line.replace(/^data:\s*/, "");
      if (!raw.startsWith("{")) continue;
      const j = JSON.parse(raw) as {
        error?: { message?: string };
        candidates?: { content?: { parts?: GeminiPart[] } }[];
      };
      if (j.error) throw new Error(j.error.message || "Gemini stream error");
      const parts = j.candidates?.[0]?.content?.parts ?? [];
      for (const p of parts) {
        if ("text" in p && p.text) {
          modelParts.push({ text: p.text });
          yield { type: "text", delta: p.text };
        } else if ("functionCall" in p && p.functionCall) {
          modelParts.push(p);
          fnCalls.push(p.functionCall);
        }
      }
    }

    if (fnCalls.length === 0) break;

    contents.push({ role: "model", parts: modelParts });
    const responseParts: GeminiPart[] = [];
    for (const fc of fnCalls) {
      yield { type: "status", text: `Running ${fc.name.replace(/_/g, " ")}...` };
      const executed = await executeToolCall(ctx.userId, fc.name, fc.args ?? {});
      yield { type: "tool", tool: executed.trace };
      if (executed.action) yield { type: "action", action: executed.action };
      responseParts.push({
        functionResponse: { name: fc.name, response: { result: executed.resultText } },
      });
    }
    contents.push({ role: "user", parts: responseParts });
  }
}

// --- Universal Tool-Aware Streamer for Ollama & Anthropic ---
function extractToolCalls(text: string): { calls: { name: string; arguments: Record<string, unknown> }[]; cleaned: string } {
  const calls: { name: string; arguments: Record<string, unknown> }[] = [];
  const cleaned = text.replace(/<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/g, (_, inner) => {
    try {
      const parsed = JSON.parse(inner) as { name?: string; arguments?: Record<string, unknown> };
      if (parsed.name) calls.push({ name: parsed.name, arguments: parsed.arguments ?? {} });
    } catch {
      /* ignore malformed */
    }
    return "";
  });
  return { calls, cleaned: cleaned.trim() };
}

function pendingTagPrefixLength(text: string, tag = "<tool_call>"): number {
  const maxCheck = Math.min(text.length, tag.length - 1);
  for (let len = maxCheck; len >= 1; len--) {
    if (tag.startsWith(text.slice(-len))) return len;
  }
  return 0;
}

async function* streamWithUniversalToolSupport(
  ctx: TurnContext,
  initialSystem: string,
  fetchTurn: (
    convo: { role: "user" | "assistant"; content: string }[],
    system: string
  ) => AsyncGenerator<string>
): AsyncGenerator<StreamChunk> {
  const convo: { role: "user" | "assistant"; content: string }[] = ctx.messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  for (let round = 0; round < 3; round++) {
    let full = "";
    let emittedLen = 0;
    let inToolBlock = false;

    for await (const delta of fetchTurn(convo, initialSystem)) {
      full += delta;
      if (inToolBlock) {
        const closeIdx = full.indexOf("</tool_call>", emittedLen);
        if (closeIdx >= 0) {
          inToolBlock = false;
          emittedLen = closeIdx + "</tool_call>".length;
        }
        continue;
      }
      const openIdx = full.indexOf("<tool_call>", emittedLen);
      if (openIdx >= 0) {
        if (openIdx > emittedLen) {
          yield { type: "text", delta: full.slice(emittedLen, openIdx) };
        }
        inToolBlock = true;
        emittedLen = openIdx;
        const closeIdx = full.indexOf("</tool_call>", openIdx);
        if (closeIdx >= 0) {
          inToolBlock = false;
          emittedLen = closeIdx + "</tool_call>".length;
        }
        continue;
      }
      const visibleCandidate = full.slice(emittedLen);
      const holdLen = pendingTagPrefixLength(visibleCandidate);
      const safeCount = visibleCandidate.length - holdLen;
      if (safeCount > 0) {
        yield { type: "text", delta: visibleCandidate.slice(0, safeCount) };
        emittedLen += safeCount;
      }
    }

    if (!inToolBlock && emittedLen < full.length) {
      yield { type: "text", delta: full.slice(emittedLen) };
    }

    const { calls } = extractToolCalls(full);
    if (!calls.length) break;

    convo.push({ role: "assistant", content: full });
    const results: string[] = [];
    for (const c of calls) {
      yield { type: "status", text: `Running ${c.name.replace(/_/g, " ")}...` };
      const executed = await executeToolCall(ctx.userId, c.name, c.arguments);
      yield { type: "tool", tool: executed.trace };
      if (executed.action) yield { type: "action", action: executed.action };
      results.push(`[Tool ${c.name}]: ${executed.resultText}`);
    }
    convo.push({
      role: "user",
      content: `Tool results:\n${results.join("\n")}\nNow give the final answer.`,
    });
  }
}

async function* runAnthropic(ctx: TurnContext, model: string): AsyncGenerator<StreamChunk> {
  const systemPrompt = buildContextPrompt(ctx, true);

  yield* streamWithUniversalToolSupport(ctx, systemPrompt, async function* (convo, system) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": ctx.config.anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ model, max_tokens: 4096, system, messages: convo, stream: true }),
      signal: ctx.signal,
    });
    if (!res.ok || !res.body) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Anthropic returned ${res.status}: ${errBody.slice(0, 220)}`);
    }
    for await (const line of parseSseLines(res.body, ctx.signal)) {
      const raw = line.replace(/^data:\s*/, "");
      if (!raw.startsWith("{")) continue;
      const j = JSON.parse(raw) as { error?: { message?: string }; delta?: { text?: string } };
      if (j.error) throw new Error(j.error.message || "Anthropic stream error");
      if (j.delta?.text) yield j.delta.text;
    }
  });
}

async function* runOllama(ctx: TurnContext, model: string): AsyncGenerator<StreamChunk> {
  const systemPrompt = buildContextPrompt(ctx, true);
  const cleanBase = ctx.config.ollamaBaseUrl.replace(/\/+$/, "");

  yield* streamWithUniversalToolSupport(ctx, systemPrompt, async function* (convo, system) {
    const res = await fetch(`${cleanBase}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: system }, ...convo],
        stream: true,
      }),
      signal: ctx.signal,
    });
    if (!res.ok || !res.body) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Ollama returned ${res.status}: ${errBody.slice(0, 220)}`);
    }
    for await (const line of parseSseLines(res.body, ctx.signal)) {
      if (!line.startsWith("{")) continue;
      const j = JSON.parse(line) as { error?: string; message?: { content?: string } };
      if (j.error) throw new Error(j.error);
      if (j.message?.content) yield j.message.content;
    }
  });
}

async function* runSarvam(
  ctx: TurnContext,
  model: string,
  onUsage: (inputTok: number, outputTok: number) => void
): AsyncGenerator<StreamChunk> {
  if (!ctx.config.sarvamEnabled || !ctx.config.sarvamKey) {
    throw new Error(
      "Sarvam AI is not enabled on the server. Set SARVAM_ENABLED=true and SARVAM_API_KEY in your environment."
    );
  }
  const systemPrompt = buildContextPrompt(ctx, false);
  const maxOutput = readBudgetEnvConfig().maxOutputTokens;
  const convo: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: systemPrompt },
    ...ctx.messages.slice(-14).map((m) => ({ role: m.role, content: m.content })),
  ];

  let approxOutChars = 0;
  let usageReported = false;
  for await (const ev of streamSarvamChat({
    apiKey: ctx.config.sarvamKey,
    model,
    messages: convo,
    maxTokens: maxOutput,
    sessionSeed: `${ctx.userId}:vyom`,
    signal: ctx.signal,
  })) {
    if (ev.type === "delta") {
      approxOutChars += ev.text.length;
      yield { type: "text", delta: ev.text };
    } else if (ev.type === "usage") {
      usageReported = true;
      onUsage(ev.inputTokens, ev.outputTokens);
    }
  }
  if (!usageReported) {
    const inChars = convo.reduce((sum, m) => sum + m.content.length, 0);
    onUsage(Math.ceil(inChars / 4), Math.ceil(approxOutChars / 4));
  }
}

export async function* runVyomTurn(ctx: TurnContext): AsyncGenerator<StreamChunk> {
  const slash = ctx.modelId.indexOf("/");
  const rawProvider = slash >= 0 ? ctx.modelId.slice(0, slash) : "vyom";
  const provider = rawProvider === "jarvis" ? "vyom" : rawProvider;
  const model = slash >= 0 ? ctx.modelId.slice(slash + 1) : ctx.modelId;

  if (provider === "vyom") {
    yield* runLocalCore(ctx);
    return;
  }

  const budgetCfg = readBudgetEnvConfig();
  const lastUserLen = ([...ctx.messages].reverse().find((m) => m.role === "user")?.content ?? "").length;
  const isLocalEngine = provider === "ollama";

  if (!isLocalEngine) {
    const gate = await enforceCloudBudget({
      userId: ctx.userId,
      provider,
      requestType: "chat",
      inputChars: lastUserLen,
      disabledProviders: ctx.config.voice.disabledProviders ?? [],
    });
    if (!gate.allowed) {
      yield { type: "status", text: "Budget protection triggered — keeping billing safe" };
      yield {
        type: "text",
        delta: `**Budget Protection Notice:** ${gate.reason}\n\nYou can switch **Intelligence Engine** in the sidebar to **VYOM Core** or local **Ollama** for zero-cost local execution.`,
      };
      return;
    }
  }

  const release = acquireConcurrentSlot(ctx.userId, budgetCfg.maxConcurrentRequests);
  let inputTokens = Math.ceil(
    ctx.messages.reduce((sum, m) => sum + m.content.length, 0) / 4
  );
  let outputTokens = 0;

  try {
    switch (provider) {
      case "sarvam":
        yield* runSarvam(ctx, model, (inT, outT) => {
          inputTokens = inT;
          outputTokens = outT;
        });
        break;
      case "gemini":
        yield* runGemini(ctx, model);
        break;
      case "openai":
        yield* runOpenAiCompat(
          ctx,
          `${ctx.config.openaiBaseUrl.replace(/\/+$/, "")}/chat/completions`,
          ctx.config.openaiKey,
          model
        );
        break;
      case "groq":
        yield* runOpenAiCompat(
          ctx,
          "https://api.groq.com/openai/v1/chat/completions",
          ctx.config.groqKey,
          model
        );
        break;
      case "openrouter":
        yield* runOpenAiCompat(
          ctx,
          "https://openrouter.ai/api/v1/chat/completions",
          ctx.config.openrouterKey,
          model,
          { "HTTP-Referer": process.env.APP_URL || "http://localhost:3000", "X-Title": "VYOM AI" }
        );
        break;
      case "anthropic":
        yield* runAnthropic(ctx, model);
        break;
      case "ollama":
        yield* runOllama(ctx, model);
        break;
      default:
        yield* runLocalCore(ctx);
        return;
    }
  } finally {
    release();
    if (!isLocalEngine) {
      await recordUsageEvent({
        userId: ctx.userId,
        provider,
        requestType: "chat",
        inputTokens,
        outputTokens,
      });
    }
  }
}

export const runJarvisTurn = runVyomTurn;
