import { cookies } from "next/headers";
import { db } from "./db";
import { decryptSecret, encryptSecret, maskSecret } from "./auth";
import { getBudgetSnapshot, readBudgetEnvConfig } from "./budget";
import { SARVAM_CHAT_MODELS } from "./sarvam";
import type {
  FontScale,
  ProviderStatus,
  ResponseStyle,
  RoutingMode,
  StoredProviderSecrets,
  ThemeAppearance,
  UserSettingsPublic,
  VoiceSettings,
} from "./types";

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  autoSpeak: false,
  wakeWordEnabled: false,
  continuousMode: false,
  reviewBeforeSend: false,
  voiceName: "",
  rate: 1.05,
  pitch: 1.0,
  hudMode: "split",
  preferredLanguage: "en-IN",
  autoDetectLanguage: false,
  ttsEngine: "browser",
  sarvamSpeaker: "shubh",
  routingMode: "budget-safe",
  theme: "obsidian",
  reducedMotion: false,
  fontSize: "md",
  saveHistory: true,
  audioPrivacyConsent: false,
  disabledProviders: [],
};

const splitList = (s?: string) =>
  (s ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

export type ResolvedRuntimeConfig = {
  preferredModel: string;
  responseStyle: ResponseStyle;
  customInstructions: string;
  voice: VoiceSettings;
  sarvamKey: string;
  sarvamEnabled: boolean;
  sarvamModels: string[];
  ollamaBaseUrl: string;
  geminiKey: string;
  geminiModels: string[];
  openaiKey: string;
  openaiBaseUrl: string;
  openaiModels: string[];
  anthropicKey: string;
  anthropicModels: string[];
  groqKey: string;
  groqModels: string[];
  openrouterKey: string;
  openrouterModels: string[];
  sources: Record<string, "user" | "env" | "none">;
};

async function readSettingsCookie(userId: string): Promise<Record<string, unknown> | null> {
  try {
    const jar = await cookies();
    const raw = jar.get("vyom_cfg")?.value || jar.get("jarvis_cfg")?.value;
    if (!raw) return null;
    const dec = decryptSecret(raw);
    if (!dec) return null;
    const parsed = JSON.parse(dec) as Record<string, unknown>;
    if (parsed.userId !== userId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getResolvedConfig(userId: string): Promise<ResolvedRuntimeConfig> {
  const dbDoc = await (await db()).collection("settings").findOne({ userId });
  const doc = dbDoc ?? (await readSettingsCookie(userId));
  const stored = (doc?.providers ?? {}) as StoredProviderSecrets;
  const env = process.env;
  const budgetCfg = readBudgetEnvConfig();

  const pickSecret = (enc: string | undefined, envVal: string | undefined) => {
    const dec = decryptSecret(enc).trim();
    if (dec) return { value: dec, source: "user" as const };
    const ev = (envVal ?? "").trim();
    if (ev) return { value: ev, source: "env" as const };
    return { value: "", source: "none" as const };
  };

  // Sarvam credentials MUST stay exclusively backend env-configured
  const sarvamKey = (env.SARVAM_API_KEY ?? "").trim();
  const sarvamModelsEnv = splitList(env.SARVAM_CHAT_MODEL);

  const gemini = pickSecret(stored.geminiKey, env.GEMINI_API_KEY || env.GOOGLE_API_KEY);
  const openai = pickSecret(stored.openaiKey, env.OPENAI_API_KEY);
  const anthropic = pickSecret(stored.anthropicKey, env.ANTHROPIC_API_KEY);
  const groq = pickSecret(stored.groqKey, env.GROQ_API_KEY);
  const openrouter = pickSecret(stored.openrouterKey, env.OPENROUTER_API_KEY);

  const ollamaUrl = (stored.ollamaBaseUrl || env.OLLAMA_BASE_URL || "").trim();
  const openaiBaseUrl = (
    stored.openaiBaseUrl ||
    env.OPENAI_BASE_URL ||
    "https://api.openai.com/v1"
  ).trim();

  const geminiModels = splitList(stored.geminiModels || env.GEMINI_MODELS);
  const openaiModels = splitList(stored.openaiModels || env.OPENAI_MODELS);
  const anthropicModels = splitList(stored.anthropicModels || env.ANTHROPIC_MODELS);
  const groqModels = splitList(stored.groqModels || env.GROQ_MODELS);
  const openrouterModels = splitList(stored.openrouterModels || env.OPENROUTER_MODELS);

  const rawVoice = (doc?.voice as Partial<VoiceSettings> | undefined) ?? {};
  const routingMode: RoutingMode =
    rawVoice.routingMode && ["auto", "manual", "local-only", "budget-safe"].includes(rawVoice.routingMode)
      ? rawVoice.routingMode
      : "budget-safe";
  const theme: ThemeAppearance = rawVoice.theme === "graphite" ? "graphite" : "obsidian";
  const fontSize: FontScale =
    rawVoice.fontSize === "sm" || rawVoice.fontSize === "lg" ? rawVoice.fontSize : "md";

  return {
    preferredModel: String(doc?.preferredModel ?? ""),
    responseStyle: (["balanced", "concise-voice", "deep-technical", "creative"].includes(
      String(doc?.responseStyle)
    )
      ? String(doc?.responseStyle)
      : "balanced") as ResponseStyle,
    customInstructions: String(doc?.customInstructions ?? ""),
    voice: {
      ...DEFAULT_VOICE_SETTINGS,
      ...rawVoice,
      routingMode,
      theme,
      fontSize,
      ttsEngine: rawVoice.ttsEngine === "sarvam" ? "sarvam" : "browser",
      disabledProviders: Array.isArray(rawVoice.disabledProviders)
        ? rawVoice.disabledProviders.map(String)
        : [],
    },
    sarvamKey,
    sarvamEnabled: budgetCfg.sarvamEnabled,
    sarvamModels: sarvamModelsEnv.length ? sarvamModelsEnv : [...SARVAM_CHAT_MODELS],
    ollamaBaseUrl: ollamaUrl,
    geminiKey: gemini.value,
    geminiModels: geminiModels.length
      ? geminiModels
      : ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
    openaiKey: openai.value,
    openaiBaseUrl,
    openaiModels: openaiModels.length ? openaiModels : ["gpt-4o", "gpt-4o-mini", "o3-mini"],
    anthropicKey: anthropic.value,
    anthropicModels: anthropicModels.length
      ? anthropicModels
      : ["claude-sonnet-4-5", "claude-3-7-sonnet-latest"],
    groqKey: groq.value,
    groqModels: groqModels.length
      ? groqModels
      : ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
    openrouterKey: openrouter.value,
    openrouterModels: openrouterModels.length
      ? openrouterModels
      : ["openai/gpt-4o-mini", "anthropic/claude-3.7-sonnet", "google/gemini-2.5-flash"],
    sources: {
      sarvam: sarvamKey ? "env" : "none",
      gemini: gemini.source,
      openai: openai.source,
      anthropic: anthropic.source,
      groq: groq.source,
      openrouter: openrouter.source,
      ollama: ollamaUrl ? (stored.ollamaBaseUrl ? "user" : "env") : "none",
    },
  };
}

export async function discoverOllamaModels(baseUrl: string): Promise<string[]> {
  if (!baseUrl) return [];
  try {
    const clean = baseUrl.replace(/\/+$/, "");
    const res = await fetch(`${clean}/api/tags`, {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { models?: { name: string }[] };
    return (data.models ?? []).map((m) => `ollama/${m.name}`);
  } catch {
    return [];
  }
}

export async function listAvailableModels(userId: string): Promise<{
  models: string[];
  providers: ProviderStatus[];
  config: ResolvedRuntimeConfig;
}> {
  const cfg = await getResolvedConfig(userId);
  const disabled = new Set(cfg.voice.disabledProviders ?? []);
  const ollamaModels = disabled.has("ollama") ? [] : await discoverOllamaModels(cfg.ollamaBaseUrl);
  const sarvamActive = cfg.sarvamEnabled && !disabled.has("sarvam");

  const providers: ProviderStatus[] = [
    {
      id: "vyom",
      name: "VYOM Local Core (Tools & Knowledge)",
      configured: true,
      enabled: true,
      capabilities: ["chat", "tools", "knowledge", "zero-cost"],
      source: "builtin",
      models: ["vyom/core"],
    },
    {
      id: "sarvam",
      name: "Sarvam AI (Indic Languages, STT, TTS, Translate)",
      configured: Boolean(cfg.sarvamKey),
      enabled: sarvamActive,
      capabilities: ["chat", "indic", "stt", "tts", "translate"],
      source: cfg.sources.sarvam,
      maskedKey: maskSecret(cfg.sarvamKey),
      models: sarvamActive ? cfg.sarvamModels.map((m) => `sarvam/${m}`) : [],
      note: !cfg.sarvamKey
        ? "Backend SARVAM_API_KEY not configured."
        : !cfg.sarvamEnabled
        ? "SARVAM_ENABLED is false (₹0 budget guard active)."
        : disabled.has("sarvam")
        ? "Paused by user kill-switch."
        : "Active within zero-budget caps.",
    },
    {
      id: "ollama",
      name: "Ollama (Local LLM)",
      configured: ollamaModels.length > 0,
      enabled: !disabled.has("ollama") && ollamaModels.length > 0,
      capabilities: ["chat", "local", "zero-cost"],
      source: cfg.sources.ollama,
      baseUrl: cfg.ollamaBaseUrl,
      models: ollamaModels,
    },
    {
      id: "gemini",
      name: "Google Gemini",
      configured: Boolean(cfg.geminiKey),
      enabled: Boolean(cfg.geminiKey) && !disabled.has("gemini"),
      capabilities: ["chat", "reasoning", "tools"],
      source: cfg.sources.gemini,
      maskedKey: maskSecret(cfg.geminiKey),
      models: cfg.geminiKey && !disabled.has("gemini") ? cfg.geminiModels.map((m) => `gemini/${m}`) : [],
    },
    {
      id: "openai",
      name: "OpenAI / Compatible",
      configured: Boolean(cfg.openaiKey),
      enabled: Boolean(cfg.openaiKey) && !disabled.has("openai"),
      capabilities: ["chat", "reasoning", "tools"],
      source: cfg.sources.openai,
      maskedKey: maskSecret(cfg.openaiKey),
      baseUrl: cfg.openaiBaseUrl,
      models: cfg.openaiKey && !disabled.has("openai") ? cfg.openaiModels.map((m) => `openai/${m}`) : [],
    },
    {
      id: "anthropic",
      name: "Anthropic Claude",
      configured: Boolean(cfg.anthropicKey),
      enabled: Boolean(cfg.anthropicKey) && !disabled.has("anthropic"),
      capabilities: ["chat", "reasoning", "tools"],
      source: cfg.sources.anthropic,
      maskedKey: maskSecret(cfg.anthropicKey),
      models:
        cfg.anthropicKey && !disabled.has("anthropic")
          ? cfg.anthropicModels.map((m) => `anthropic/${m}`)
          : [],
    },
    {
      id: "groq",
      name: "Groq Cloud",
      configured: Boolean(cfg.groqKey),
      enabled: Boolean(cfg.groqKey) && !disabled.has("groq"),
      capabilities: ["chat", "fast", "tools"],
      source: cfg.sources.groq,
      maskedKey: maskSecret(cfg.groqKey),
      models: cfg.groqKey && !disabled.has("groq") ? cfg.groqModels.map((m) => `groq/${m}`) : [],
    },
    {
      id: "openrouter",
      name: "OpenRouter",
      configured: Boolean(cfg.openrouterKey),
      enabled: Boolean(cfg.openrouterKey) && !disabled.has("openrouter"),
      capabilities: ["chat", "multi-model"],
      source: cfg.sources.openrouter,
      maskedKey: maskSecret(cfg.openrouterKey),
      models:
        cfg.openrouterKey && !disabled.has("openrouter")
          ? cfg.openrouterModels.map((m) => `openrouter/${m}`)
          : [],
    },
  ];

  const external = providers.filter((p) => p.id !== "vyom").flatMap((p) => p.models);
  const models = [...external, "vyom/core"];
  return { models, providers, config: cfg };
}

export async function getUserSettingsPublic(userId: string): Promise<UserSettingsPublic> {
  const { models, providers, config } = await listAvailableModels(userId);
  const budget = await getBudgetSnapshot(userId, config.voice.disabledProviders ?? []);
  const isClientFree =
    config.preferredModel === "free/auto" ||
    config.preferredModel === "free/pollinations" ||
    config.preferredModel.startsWith("puter/");
  const preferred =
    config.preferredModel &&
    (isClientFree || models.includes(config.preferredModel) || config.preferredModel === "jarvis/neural-core")
      ? config.preferredModel === "jarvis/neural-core"
        ? "vyom/core"
        : config.preferredModel
      : models.find((m) => m !== "vyom/core") ?? "free/auto";

  return {
    preferredModel: preferred,
    responseStyle: config.responseStyle,
    customInstructions: config.customInstructions,
    voice: config.voice,
    providers,
    budget,
  };
}

export type SaveSettingsPayload = {
  preferredModel?: string;
  responseStyle?: ResponseStyle;
  customInstructions?: string;
  voice?: Partial<VoiceSettings>;
  providers?: Partial<StoredProviderSecrets> & { clearKeys?: string[] };
};

export async function saveUserSettings(userId: string, body: SaveSettingsPayload) {
  const d = await db();
  const col = d.collection("settings");
  const existing = (await col.findOne({ userId })) ?? (await readSettingsCookie(userId));
  const prevProviders = (existing?.providers ?? {}) as StoredProviderSecrets;
  const nextProviders: StoredProviderSecrets = { ...prevProviders };

  if (body.providers) {
    const clear = new Set(body.providers.clearKeys ?? []);
    const secretFields: (keyof StoredProviderSecrets)[] = [
      "geminiKey",
      "openaiKey",
      "anthropicKey",
      "groqKey",
      "openrouterKey",
    ];
    for (const field of secretFields) {
      if (clear.has(field)) {
        delete nextProviders[field];
      } else {
        const val = body.providers[field];
        if (typeof val === "string" && val.trim() && !val.includes("••••")) {
          nextProviders[field] = encryptSecret(val.trim());
        }
      }
    }
    const plainFields: (keyof StoredProviderSecrets)[] = [
      "geminiModels",
      "openaiBaseUrl",
      "openaiModels",
      "anthropicModels",
      "groqModels",
      "openrouterModels",
      "ollamaBaseUrl",
    ];
    for (const field of plainFields) {
      const val = body.providers[field];
      if (typeof val === "string") {
        nextProviders[field] = val.trim();
      }
    }
  }

  const nextVoice: VoiceSettings = {
    ...DEFAULT_VOICE_SETTINGS,
    ...((existing?.voice as Partial<VoiceSettings> | undefined) ?? {}),
    ...(body.voice ?? {}),
  };
  nextVoice.rate = Math.max(0.6, Math.min(1.8, Number(nextVoice.rate) || 1.05));
  nextVoice.pitch = Math.max(0.6, Math.min(1.6, Number(nextVoice.pitch) || 1.0));

  const updateDoc = {
    userId,
    preferredModel:
      typeof body.preferredModel === "string"
        ? body.preferredModel
        : String(existing?.preferredModel ?? ""),
    responseStyle:
      body.responseStyle ?? (String(existing?.responseStyle ?? "balanced") as ResponseStyle),
    customInstructions:
      typeof body.customInstructions === "string"
        ? body.customInstructions.slice(0, 2000)
        : String(existing?.customInstructions ?? ""),
    voice: nextVoice,
    providers: nextProviders,
    updatedAt: new Date().toISOString(),
  };

  await col.updateOne({ userId }, { $set: updateDoc }, { upsert: true });

  if (d.engine === "local-vault") {
    try {
      const compact = { ...updateDoc, customInstructions: updateDoc.customInstructions.slice(0, 600) };
      const enc = encryptSecret(JSON.stringify(compact));
      if (enc.length < 3800) {
        (await cookies()).set("vyom_cfg", enc, {
          httpOnly: true,
          sameSite: "lax",
          secure:
            process.env.NODE_ENV === "production" &&
            (Boolean(process.env.VERCEL) || Boolean(process.env.APP_URL?.startsWith("https://"))),
          maxAge: 14 * 86400,
          path: "/",
        });
      }
    } catch {
      /* ignore cookie write outside request scope */
    }
  }

  return getUserSettingsPublic(userId);
}
