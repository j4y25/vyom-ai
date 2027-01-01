import type { TrainingItem } from "./types";

export type TrainingSeed = {
  id: string;
  kind: "qa" | "doc";
  prompt: string;
  response: string;
  tags: string[];
};

export type TrainingMatch = {
  id: string;
  source: "user" | "builtin";
  kind: "qa" | "doc";
  prompt: string;
  response: string;
  score: number;
};

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "will",
  "would",
  "could",
  "should",
  "can",
  "may",
  "might",
  "to",
  "of",
  "in",
  "for",
  "on",
  "with",
  "at",
  "by",
  "from",
  "as",
  "into",
  "about",
  "like",
  "through",
  "after",
  "over",
  "between",
  "out",
  "against",
  "during",
  "without",
  "before",
  "under",
  "around",
  "among",
  "and",
  "but",
  "or",
  "if",
  "it",
  "its",
  "this",
  "that",
  "these",
  "those",
  "i",
  "me",
  "my",
  "you",
  "your",
  "we",
  "our",
  "please",
  "tell",
  "explain",
  "give",
  "make",
  "show",
  "how",
  "what",
  "why",
  "when",
  "where",
  "who",
]);

export const BUILTIN_TRAINING_DATA: TrainingSeed[] = [
  {
    id: "builtin-train-how",
    kind: "qa",
    prompt: "How do I train JARVIS to give better or excellent responses?",
    response: [
      "You can train JARVIS directly inside **Train AI** (left sidebar) in three ways:",
      "",
      "1. **Q&A Training Pairs (Few-Shot Learning):** Add exact questions and your ideal expert answers. JARVIS matches incoming prompts semantically and injects your top examples into every model prompt.",
      "2. **Knowledge Ingestion (RAG):** Paste project docs, personal context, or technical notes. JARVIS automatically chunks and retrieves the most relevant sections before answering.",
      "3. **Inline Feedback Loop:** Hover over any JARVIS reply and click the **Train** icon to refine the answer—JARVIS remembers it immediately for future conversations.",
      "",
      "For custom open-weight model fine-tuning, use **Export JSONL** inside Train AI to download an OpenAI/Gemini/Ollama-ready `.jsonl` dataset.",
    ].join("\n"),
    tags: ["training", "rag", "fine-tuning"],
  },
  {
    id: "builtin-nextjs-app-router",
    kind: "qa",
    prompt: "Next.js App Router server vs client components best practices",
    response: [
      "Keep **Server Components** as the default and push `'use client'` strictly to interactive leaf components:",
      "",
      "- **Fetch data & read secrets on the server** (zero API keys or DB clients leaked to browser bundles).",
      "- **Isolate client hooks/browser APIs** (`useState`, `WebGL`, `SpeechRecognition`) into small client modules.",
      "- **Validate boundaries with TypeScript** (`tsc --noEmit`) and avoid importing server-only modules (`fs`, `mongodb`) inside client components.",
    ].join("\n"),
    tags: ["nextjs", "react", "architecture"],
  },
  {
    id: "builtin-debug-checklist",
    kind: "qa",
    prompt: "How to debug a production web app issue systematically",
    response: [
      "Follow a strict 4-step root-cause workflow instead of guessing:",
      "",
      "1. **Reproduce & isolate:** Check exact HTTP status codes, network payloads, and console errors.",
      "2. **Verify boundaries:** Confirm environment variables, CORS/origin checks, auth cookies, and serverless container persistence.",
      "3. **Write a regression test:** Capture the failure mode in an automated test before fixing.",
      "4. **Verify after build:** Run typechecks, unit tests, and test the live deployed endpoint end-to-end.",
    ].join("\n"),
    tags: ["debugging", "engineering", "workflow"],
  },
  {
    id: "builtin-rest-api-design",
    kind: "qa",
    prompt: "REST API route security and validation best practices",
    response: [
      "Every production API handler should enforce these 5 invariants:",
      "",
      "- **Authenticate first:** Verify signed session cookies or bearer tokens before reading request bodies.",
      "- **Origin / CSRF protection:** Validate `Origin` / `Sec-Fetch-Site` on state-changing `POST`, `PATCH`, and `DELETE` routes.",
      "- **Strict input validation:** Check types, length bounds, and ID formats before querying storage.",
      "- **Least-privilege responses:** Never return raw secrets, hashed passwords, or internal stack traces to clients.",
      "- **Rate limiting & timeouts:** Cap payload sizes, limit attempts on auth routes, and bound upstream fetches with `AbortSignal.timeout`.",
    ].join("\n"),
    tags: ["api", "security", "backend"],
  },
  {
    id: "builtin-typescript-clean-code",
    kind: "qa",
    prompt: "Write clean maintainable TypeScript code principles",
    response: [
      "Prioritize clarity and correctness over cleverness:",
      "",
      "- Use explicit domain types (`lib/types.ts`) across API and UI boundaries.",
      "- Prefer small single-purpose functions with early returns instead of deep nesting.",
      "- Parameterize repeated logic into shared helpers rather than copy-pasting branches.",
      "- Keep pure business logic (`commands`, `math`, `training`) separate from framework I/O so it is trivially unit-testable.",
    ].join("\n"),
    tags: ["typescript", "clean-code"],
  },
  {
    id: "builtin-react-perf",
    kind: "qa",
    prompt: "How to optimize React performance and prevent unnecessary re-renders",
    response: [
      "Eliminate waterfalls and wasted renders in priority order:",
      "",
      "1. **Parallelize fetches** with `Promise.all` instead of sequential `await` chains.",
      "2. **Use `useCallback` / `useMemo`** for callbacks and derived lists passed to heavy children (e.g., 3D canvases or virtualized lists).",
      "3. **Store transient values in `useRef`** (animation frames, audio meters, abort controllers) rather than triggering state updates on every frame.",
      "4. **Keep client bundles lean** by loading heavy third-party SDKs lazily on interaction or mount.",
    ].join("\n"),
    tags: ["react", "performance"],
  },
  {
    id: "builtin-python-fastapi",
    kind: "qa",
    prompt: "Python FastAPI async endpoint example",
    response: [
      "Here is a clean, typed async FastAPI pattern with Pydantic validation:",
      "",
      "```python",
      "from fastapi import FastAPI, HTTPException",
      "from pydantic import BaseModel, Field",
      "",
      "app = FastAPI()",
      "",
      "class QueryIn(BaseModel):",
      "    prompt: str = Field(min_length=1, max_length=4000)",
      "",
      "@app.post('/api/ask')",
      "async def ask(payload: QueryIn):",
      "    text = payload.prompt.strip()",
      "    if not text:",
      "        raise HTTPException(status_code=400, detail='Prompt cannot be empty')",
      "    return {'ok': True, 'echo': text}",
      "```",
    ].join("\n"),
    tags: ["python", "fastapi", "backend"],
  },
  {
    id: "builtin-daily-plan",
    kind: "qa",
    prompt: "How to structure a productive engineering day",
    response: [
      "Structure your day around **deep execution blocks** rather than reactive multitasking:",
      "",
      "1. **Pick 1–2 Must-Ship Outcomes:** Define what *done* looks like before opening messages.",
      "2. **Morning Deep Block (90 min):** Tackle the highest-leverage architecture or coding task with notifications muted.",
      "3. **Fast Verification Loop:** Test small increments continuously rather than batching debugging at the end.",
      "4. **End-of-Day Shutdown:** Capture open tasks and context notes so tomorrow starts with zero ramp-up friction.",
    ].join("\n"),
    tags: ["productivity", "planning"],
  },
];

function stemWord(w: string): string {
  return w
    .replace(/(?:ing|ed|es|s|tion|ment|ly)$/i, "")
    .slice(0, 12);
}

export function tokenizeText(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return cleaned.map(stemWord).filter(Boolean);
}

function scoreSimilarity(query: string, candidatePrompt: string, candidateBody: string, tags: string[]): number {
  const qNorm = query.toLowerCase().trim();
  const pNorm = candidatePrompt.toLowerCase().trim();
  if (!qNorm || !pNorm) return 0;
  if (qNorm === pNorm) return 1.0;

  const qTokens = tokenizeText(qNorm);
  if (qTokens.length === 0) return 0;

  const pSet = new Set(tokenizeText(pNorm));
  const bodySet = new Set(tokenizeText(candidateBody));
  const tagSet = new Set(tags.flatMap((t) => tokenizeText(t)));

  let promptHits = 0;
  let bodyHits = 0;
  let tagHits = 0;
  for (const tok of qTokens) {
    if (pSet.has(tok)) promptHits += 1;
    else if (tagSet.has(tok)) tagHits += 1;
    else if (bodySet.has(tok)) bodyHits += 1;
  }

  const unionSize = new Set([...qTokens, ...pSet]).size || 1;
  const promptRecall = promptHits / qTokens.length;
  const promptJaccard = promptHits / unionSize;
  const bodySupport = (bodyHits + tagHits * 1.2) / Math.max(2, qTokens.length);

  let score = promptRecall * 0.56 + promptJaccard * 0.24 + Math.min(0.25, bodySupport * 0.22);

  if (pNorm.includes(qNorm) || qNorm.includes(pNorm)) {
    score = Math.min(1, score + 0.22);
  }
  return Number(Math.min(1, score).toFixed(4));
}

export function retrieveTrainingMatches(
  query: string,
  userItems: TrainingItem[] = [],
  limit = 4
): TrainingMatch[] {
  const results: TrainingMatch[] = [];

  for (const item of userItems) {
    const base = scoreSimilarity(query, item.prompt, item.response, item.tags ?? []);
    const boosted = base > 0.12 ? Math.min(1, base + 0.14) : base;
    if (boosted >= 0.22) {
      results.push({
        id: item._id,
        source: "user",
        kind: item.kind,
        prompt: item.prompt,
        response: item.response,
        score: boosted,
      });
    }
  }

  for (const seed of BUILTIN_TRAINING_DATA) {
    const score = scoreSimilarity(query, seed.prompt, seed.response, seed.tags);
    if (score >= 0.28) {
      results.push({
        id: seed.id,
        source: "builtin",
        kind: seed.kind,
        prompt: seed.prompt,
        response: seed.response,
        score,
      });
    }
  }

  return results
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function chunkKnowledgeDoc(title: string, rawBody: string): { prompt: string; response: string }[] {
  const paragraphs = rawBody
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 20);

  if (paragraphs.length === 0) {
    const single = rawBody.trim();
    return single ? [{ prompt: title, response: single }] : [];
  }

  const chunks: { prompt: string; response: string }[] = [];
  let buf = "";
  let idx = 1;

  for (const para of paragraphs) {
    if (buf && buf.length + para.length > 750) {
      chunks.push({
        prompt: `${title} (Part ${idx++})`,
        response: buf.trim(),
      });
      buf = para;
    } else {
      buf = buf ? `${buf}\n\n${para}` : para;
    }
  }
  if (buf.trim()) {
    chunks.push({
      prompt: chunks.length > 0 ? `${title} (Part ${idx})` : title,
      response: buf.trim(),
    });
  }
  return chunks.slice(0, 20);
}

export function toFineTuneJsonl(items: TrainingItem[], systemPrompt = "You are JARVIS, a crisp and accurate AI assistant."): string {
  return items
    .map((item) =>
      JSON.stringify({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: item.prompt },
          { role: "assistant", content: item.response },
        ],
      })
    )
    .join("\n");
}
