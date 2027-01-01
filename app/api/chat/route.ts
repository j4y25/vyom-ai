import { db, makeId, validId } from "@/lib/db";
import { currentUserProfile, fail, sameOrigin } from "@/lib/auth";
import { runVyomTurn } from "@/lib/ai";
import { getBudgetSnapshot } from "@/lib/budget";
import { wrapUntrustedDocumentContext } from "@/lib/documents";
import { formatProviderAttribution, resolveIntelligenceRoute } from "@/lib/providers";
import { listAvailableModels } from "@/lib/settings";
import type {
  ClientAction,
  MemoryItem,
  Msg,
  NoteItem,
  RoutingMode,
  StreamChunk,
  TaskItem,
  ToolTrace,
  TrainingItem,
} from "@/lib/types";

export const maxDuration = 60;

type ConvoDoc = {
  _id: string;
  userId: string;
  title: string;
  model?: string;
  provider?: string;
  language?: string;
  messages: Msg[];
  updatedAt: Date;
};

export async function POST(req: Request) {
  const user = await currentUserProfile();
  if (!user || !sameOrigin(req)) return fail("Sign in again.", 401);
  const userId = user._id;

  const body = (await req.json().catch(() => ({}))) as {
    id?: string | null;
    model?: string;
    content?: string;
    preferredLanguage?: string;
    routingMode?: RoutingMode;
    documents?: { name: string; text: string }[];
    clientHistory?: Msg[];
    clientTraining?: TrainingItem[];
    trimToIndex?: number;
  };

  const content = typeof body.content === "string" ? body.content.trim() : "";
  if (!content || content.length > 24000) {
    return fail("Message must be 1 to 24,000 characters.");
  }

  const { models, config } = await listAvailableModels(userId);
  const budget = await getBudgetSnapshot(userId, config.voice.disabledProviders ?? []);
  const routingMode = body.routingMode ?? config.voice.routingMode ?? "budget-safe";
  const preferredLanguage = body.preferredLanguage ?? config.voice.preferredLanguage ?? "en-IN";

  const requested = body.model || config.preferredModel || "vyom/core";
  const route = resolveIntelligenceRoute({
    requestedModel: models.includes(requested) || requested === "free/auto" ? requested : "vyom/core",
    routingMode,
    prompt: content,
    preferredLanguage,
    availableModels: models,
    budget,
  });

  const model = models.includes(route.modelId) ? route.modelId : "vyom/core";
  const attr = formatProviderAttribution(model);

  const d = await db();
  const convos = d.collection<ConvoDoc>("conversations");
  const existing =
    body.id && validId(body.id)
      ? await convos.findOne({ _id: body.id, userId })
      : null;

  if (body.id && !validId(body.id)) {
    return fail("Space not found.", 404);
  }

  const day = new Date().toISOString().slice(0, 10);
  const limit = Number(process.env.DAILY_LIMIT || 200);
  const usage = await d
    .collection<{ _id: string; n: number }>("usage")
    .findOneAndUpdate(
      { _id: `${userId}:${day}` },
      { $inc: { n: 1 } },
      { upsert: true, returnDocument: "after" }
    );
  if ((usage?.n ?? 1) > limit) {
    return fail("Daily workspace turn limit reached.", 429);
  }

  const convoId =
    existing?._id ? String(existing._id) : body.id && validId(body.id) ? body.id : makeId();
  let priorMessages = existing?.messages ?? [];
  if (priorMessages.length === 0 && Array.isArray(body.clientHistory)) {
    priorMessages = body.clientHistory.slice(-16);
  }
  if (
    typeof body.trimToIndex === "number" &&
    body.trimToIndex >= 0 &&
    body.trimToIndex <= priorMessages.length
  ) {
    priorMessages = priorMessages.slice(0, body.trimToIndex);
    if (config.voice.saveHistory !== false) {
      await convos.updateOne({ _id: convoId, userId }, { $set: { messages: priorMessages } });
    }
  }

  const docsList = Array.isArray(body.documents)
    ? body.documents
        .filter((doc) => doc && typeof doc.name === "string" && typeof doc.text === "string" && doc.text.trim())
        .slice(0, 4)
    : [];

  const userMessage: Msg = {
    id: makeId(),
    role: "user",
    content,
    language: preferredLanguage,
    attachmentNames: docsList.length ? docsList.map((doc) => doc.name) : undefined,
    createdAt: new Date().toISOString(),
  };

  if (config.voice.saveHistory !== false) {
    await convos.updateOne(
      { _id: convoId, userId },
      {
        $push: { messages: userMessage },
        $set: {
          updatedAt: new Date(),
          model,
          provider: attr.providerName,
          language: preferredLanguage,
        },
        $setOnInsert: { title: content.slice(0, 64), pinned: false },
      },
      { upsert: true }
    );
  }

  const [memories, tasks, notes, dbTraining] = await Promise.all([
    d.collection<MemoryItem>("memories").find({ userId }).sort({ createdAt: -1 }).limit(15).toArray(),
    d.collection<TaskItem>("tasks").find({ userId }).sort({ updatedAt: -1 }).limit(15).toArray(),
    d.collection<NoteItem>("notes").find({ userId }).sort({ updatedAt: -1 }).limit(8).toArray(),
    d.collection<TrainingItem>("training").find({ userId }).sort({ updatedAt: -1 }).limit(80).toArray(),
  ]);
  const clientTraining = Array.isArray(body.clientTraining) ? body.clientTraining : [];
  const trainingMap = new Map<string, TrainingItem>();
  for (const item of [...clientTraining, ...dbTraining]) trainingMap.set(item._id, item);
  const trainingItems = [...trainingMap.values()];

  const documentContext = wrapUntrustedDocumentContext(docsList);
  const history = [...priorMessages, userMessage].slice(-24);
  const abort = new AbortController();
  const encoder = new TextEncoder();
  const startedAt = Date.now();

  let answer = "";
  const tools: ToolTrace[] = [];
  const actions: ClientAction[] = [];
  let saved = false;

  const saveAssistant = async () => {
    if (saved || (!answer && tools.length === 0) || config.voice.saveHistory === false) return;
    saved = true;
    const assistantMsg: Msg = {
      id: makeId(),
      role: "assistant",
      content: answer || "(Completed action)",
      createdAt: new Date().toISOString(),
      model,
      provider: attr.providerName,
      language: preferredLanguage,
      tools: tools.length ? tools : undefined,
      actions: actions.length ? actions : undefined,
      latencyMs: Date.now() - startedAt,
    };
    await convos.updateOne(
      { _id: convoId, userId },
      { $push: { messages: assistantMsg }, $set: { updatedAt: new Date(), model, provider: attr.providerName } }
    );
  };

  const stream = new ReadableStream({
    async start(controller) {
      const send = (chunk: StreamChunk) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(chunk)}\n`));
      };
      send({ type: "meta", conversationId: convoId, model, provider: attr.providerName });
      try {
        for await (const chunk of runVyomTurn({
          userId,
          userName: user.name,
          modelId: model,
          messages: history,
          memories,
          tasks,
          notes,
          trainingItems,
          preferredLanguage,
          documentContext,
          responseStyle: config.responseStyle,
          customInstructions: config.customInstructions,
          config,
          signal: abort.signal,
        })) {
          if (abort.signal.aborted) break;
          if (chunk.type === "text") answer += chunk.delta;
          else if (chunk.type === "tool") tools.push(chunk.tool);
          else if (chunk.type === "action") actions.push(chunk.action);
          send(chunk);
        }
        await saveAssistant();
        send({
          type: "done",
          latencyMs: Date.now() - startedAt,
          model,
          provider: attr.providerName,
        });
        controller.close();
      } catch (e) {
        if (abort.signal.aborted) {
          await saveAssistant();
          return;
        }
        const msg = e instanceof Error ? e.message : "Stream interrupted";
        console.error("[VYOM chat error]", e);
        await saveAssistant();
        send({ type: "error", error: msg });
        controller.close();
      }
    },
    async cancel() {
      abort.abort();
      await saveAssistant();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-conversation-id": convoId,
      "x-vyom-provider": attr.providerName,
    },
  });
}
