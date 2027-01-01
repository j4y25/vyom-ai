import crypto from "crypto";

export const SARVAM_BASE_URL = "https://api.sarvam.ai";

export const SARVAM_CHAT_MODELS = [
  "sarvam-105b",
  "sarvam-105b-conversations",
] as const;

export const SARVAM_STT_MODELS = ["saaras:v4", "saaras:v3"] as const;
export const SARVAM_TTS_MODELS = ["bulbul:v3", "bulbul:v4-flash"] as const;
export const SARVAM_TRANSLATE_MODELS = ["mayura:v1", "sarvam-translate:v1"] as const;

export type SarvamLanguageOption = {
  code: string;
  label: string;
  nativeLabel: string;
  ttsSupported: boolean;
  sttSupported: boolean;
  translateFormalSupported: boolean;
  translateCasualSupported: boolean;
};

// Strictly curated from official docs.sarvam.ai BCP-47 language support tables
export const SARVAM_LANGUAGES: SarvamLanguageOption[] = [
  {
    code: "en-IN",
    label: "English (India)",
    nativeLabel: "English",
    ttsSupported: true,
    sttSupported: true,
    translateFormalSupported: true,
    translateCasualSupported: true,
  },
  {
    code: "gu-IN",
    label: "Gujarati",
    nativeLabel: "ગુજરાતી",
    ttsSupported: true,
    sttSupported: true,
    translateFormalSupported: true,
    translateCasualSupported: true,
  },
  {
    code: "hi-IN",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    ttsSupported: true,
    sttSupported: true,
    translateFormalSupported: true,
    translateCasualSupported: true,
  },
  {
    code: "mr-IN",
    label: "Marathi",
    nativeLabel: "मराठी",
    ttsSupported: true,
    sttSupported: true,
    translateFormalSupported: true,
    translateCasualSupported: true,
  },
  {
    code: "bn-IN",
    label: "Bengali",
    nativeLabel: "বাংলা",
    ttsSupported: true,
    sttSupported: true,
    translateFormalSupported: true,
    translateCasualSupported: true,
  },
  {
    code: "ta-IN",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    ttsSupported: true,
    sttSupported: true,
    translateFormalSupported: true,
    translateCasualSupported: true,
  },
  {
    code: "te-IN",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    ttsSupported: true,
    sttSupported: true,
    translateFormalSupported: true,
    translateCasualSupported: true,
  },
  {
    code: "kn-IN",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    ttsSupported: true,
    sttSupported: true,
    translateFormalSupported: true,
    translateCasualSupported: true,
  },
  {
    code: "ml-IN",
    label: "Malayalam",
    nativeLabel: "മലയാളം",
    ttsSupported: true,
    sttSupported: true,
    translateFormalSupported: true,
    translateCasualSupported: true,
  },
  {
    code: "pa-IN",
    label: "Punjabi",
    nativeLabel: "ਪੰਜਾਬੀ",
    ttsSupported: true,
    sttSupported: true,
    translateFormalSupported: true,
    translateCasualSupported: true,
  },
  {
    code: "od-IN",
    label: "Odia",
    nativeLabel: "ଓଡ଼ିଆ",
    ttsSupported: true,
    sttSupported: true,
    translateFormalSupported: true,
    translateCasualSupported: true,
  },
];

// Official documented speaker identifiers for bulbul:v3 (flat single-word IDs)
export const SARVAM_BULBUL_V3_SPEAKERS = [
  "shubh",
  "ritu",
  "priya",
  "simran",
  "kavya",
  "ishita",
  "neha",
  "shreya",
  "tanya",
  "aditya",
  "rahul",
  "rohan",
  "amit",
  "kabir",
  "advait",
  "dev",
  "varun",
  "anand",
] as const;

// Sample official persona IDs for bulbul:v4-flash (version-specific, never mixed with v3)
export const SARVAM_BULBUL_V4_SPEAKERS = [
  "shubh_enhi_ads",
  "simran_en_customer",
  "ishita_hi_devotional",
] as const;

export const ALLOWED_SARVAM_AUDIO_MIME_PREFIXES = [
  "audio/webm",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/ogg",
  "audio/flac",
  "audio/aac",
  "audio/mp4",
  "audio/m4a",
  "video/webm",
];

export function isSupportedIndianLanguage(code: string | undefined): boolean {
  if (!code) return false;
  return SARVAM_LANGUAGES.some((l) => l.code === code && l.code !== "en-IN");
}

export function detectIndicTextOrRequest(text: string): boolean {
  // Unicode blocks: Devanagari (0900-097F), Bengali (0980-09FF), Gurmukhi (0A00-0A7F),
  // Gujarati (0A80-0AFF), Oriya (0B00-0B7F), Tamil (0B80-0BFF), Telugu (0C00-0C7F),
  // Kannada (0C80-0CFF), Malayalam (0D00-0D7F)
  return /[\u0900-\u0D7F]/.test(text);
}

export function resolveSarvamChatModel(requested?: string): string {
  const envDefault = (process.env.SARVAM_CHAT_MODEL || "sarvam-105b").trim();
  const candidate = (requested || envDefault).replace(/^sarvam\//, "").trim();
  if (candidate === "sarvam-m" || candidate === "sarvam-30b") {
    return "sarvam-105b";
  }
  return candidate || "sarvam-105b";
}

export function resolveSarvamSpeaker(model: string, speaker?: string): string {
  const clean = (speaker || "").trim();
  if (model === "bulbul:v4-flash") {
    return clean.includes("_") ? clean : "shubh_enhi_ads";
  }
  return (SARVAM_BULBUL_V3_SPEAKERS as readonly string[]).includes(clean) ? clean : "shubh";
}

export function buildSarvamHeaders(apiKey: string, sessionSeed?: string): Record<string, string> {
  const headers: Record<string, string> = {
    "api-subscription-key": apiKey,
    "content-type": "application/json",
  };
  if (sessionSeed) {
    headers["x-session-affinity"] = crypto
      .createHash("sha256")
      .update(sessionSeed)
      .digest("hex")
      .slice(0, 24);
  }
  return headers;
}

export function sanitizeSarvamHttpError(status: number, bodyText: string): string {
  if (status === 401 || status === 403) {
    return "Sarvam API authentication failed. Check SARVAM_API_KEY and access permissions.";
  }
  if (status === 402) {
    return "Sarvam API credits exhausted (HTTP 402). Switched off to protect billing.";
  }
  if (status === 429) {
    return "Sarvam API rate limit reached (HTTP 429). Please wait before retrying.";
  }
  const snippet = bodyText.replace(/sk_[a-zA-Z0-9_-]+/g, "[redacted]").slice(0, 140).trim();
  return `Sarvam API returned HTTP ${status}${snippet ? `: ${snippet}` : ""}`;
}

export async function* streamSarvamChat(params: {
  apiKey: string;
  model?: string;
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  maxTokens?: number;
  sessionSeed?: string;
  signal?: AbortSignal;
}): AsyncGenerator<
  | { type: "delta"; text: string }
  | { type: "usage"; inputTokens: number; outputTokens: number }
> {
  const modelId = resolveSarvamChatModel(params.model);
  const res = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
    method: "POST",
    headers: buildSarvamHeaders(params.apiKey, params.sessionSeed),
    body: JSON.stringify({
      model: modelId,
      messages: params.messages,
      stream: true,
      stream_options: { include_usage: true },
      temperature: 0.6,
      max_tokens: params.maxTokens ?? 1024,
    }),
    signal: params.signal ?? AbortSignal.timeout(45000),
  });

  if (!res.ok || !res.body) {
    const errBody = await res.text().catch(() => "");
    throw new Error(sanitizeSarvamHttpError(res.status, errBody));
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      const clean = line.trim();
      if (!clean.startsWith("data:")) continue;
      const payload = clean.slice(5).trim();
      if (payload === "[DONE]") return;
      try {
        const parsed = JSON.parse(payload) as {
          choices?: { delta?: { content?: string } }[];
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        const delta = parsed.choices?.[0]?.delta?.content;
        if (delta) yield { type: "delta", text: delta };
        if (parsed.usage) {
          yield {
            type: "usage",
            inputTokens: Number(parsed.usage.prompt_tokens ?? 0),
            outputTokens: Number(parsed.usage.completion_tokens ?? 0),
          };
        }
      } catch {
        /* ignore malformed SSE frames */
      }
    }
  }
}

export async function sarvamSpeechToText(params: {
  apiKey: string;
  audio: Blob;
  filename: string;
  model?: string;
  languageCode?: string;
  mode?: "transcribe" | "translate" | "verbatim" | "translit" | "codemix";
  signal?: AbortSignal;
}): Promise<{ transcript: string; requestId?: string; detectedLanguage?: string }> {
  const model = (params.model || process.env.SARVAM_STT_MODEL || "saaras:v4").trim();
  const form = new FormData();
  form.append("file", params.audio, params.filename || "vyom-audio.webm");
  form.append("model", model);
  form.append("language_code", params.languageCode || "unknown");
  form.append("mode", params.mode || "transcribe");

  const res = await fetch(`${SARVAM_BASE_URL}/speech-to-text`, {
    method: "POST",
    headers: { "api-subscription-key": params.apiKey },
    body: form,
    signal: params.signal ?? AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(sanitizeSarvamHttpError(res.status, errBody));
  }
  const data = (await res.json()) as {
    transcript?: string;
    request_id?: string;
    language_code?: string;
  };
  return {
    transcript: String(data.transcript ?? "").trim(),
    requestId: data.request_id,
    detectedLanguage: data.language_code,
  };
}

export async function sarvamTextToSpeech(params: {
  apiKey: string;
  text: string;
  languageCode: string;
  model?: string;
  speaker?: string;
  pace?: number;
  codec?: "wav" | "mp3" | "aac" | "flac";
  signal?: AbortSignal;
}): Promise<{ audioBase64: string; mimeType: string; requestId?: string; model: string; speaker: string }> {
  const langValid = SARVAM_LANGUAGES.find((l) => l.code === params.languageCode && l.ttsSupported);
  if (!langValid) {
    throw new Error(`Language "${params.languageCode}" is not supported for Sarvam Bulbul TTS.`);
  }
  const model = (params.model || process.env.SARVAM_TTS_MODEL || "bulbul:v3").trim();
  const speaker = resolveSarvamSpeaker(model, params.speaker);
  const codec = params.codec || "mp3";
  const pace = Math.max(0.5, Math.min(2.0, Number(params.pace) || 1.0));

  const res = await fetch(`${SARVAM_BASE_URL}/text-to-speech`, {
    method: "POST",
    headers: buildSarvamHeaders(params.apiKey),
    body: JSON.stringify({
      text: params.text.slice(0, 2400),
      language_code: params.languageCode,
      model,
      speaker,
      pace,
      speech_sample_rate: 22050,
      output_audio_codec: codec,
    }),
    signal: params.signal ?? AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(sanitizeSarvamHttpError(res.status, errBody));
  }
  const data = (await res.json()) as { audios?: string[]; request_id?: string };
  const audioBase64 = data.audios?.[0] ?? "";
  if (!audioBase64) throw new Error("Sarvam TTS returned no audio payload.");

  const mimeMap: Record<string, string> = {
    mp3: "audio/mpeg",
    wav: "audio/wav",
    aac: "audio/aac",
    flac: "audio/flac",
  };
  return {
    audioBase64,
    mimeType: mimeMap[codec] || "audio/wav",
    requestId: data.request_id,
    model,
    speaker,
  };
}

export async function sarvamTranslate(params: {
  apiKey: string;
  input: string;
  sourceLanguageCode: string;
  targetLanguageCode: string;
  model?: string;
  mode?: "formal" | "classic-colloquial" | "modern-colloquial" | "code-mixed";
  signal?: AbortSignal;
}): Promise<{ translatedText: string; requestId?: string; model: string }> {
  const model = (params.model || process.env.SARVAM_TRANSLATION_MODEL || "mayura:v1").trim();
  const maxChars = model === "sarvam-translate:v1" ? 2000 : 1000;
  const targetValid = SARVAM_LANGUAGES.some((l) => l.code === params.targetLanguageCode);
  if (!targetValid) {
    throw new Error(`Target language "${params.targetLanguageCode}" is not verified for translation.`);
  }
  if (
    params.sourceLanguageCode !== "auto" &&
    !SARVAM_LANGUAGES.some((l) => l.code === params.sourceLanguageCode)
  ) {
    throw new Error(`Source language "${params.sourceLanguageCode}" is not verified for translation.`);
  }
  if (params.sourceLanguageCode === "auto" && model === "sarvam-translate:v1") {
    throw new Error('Select an explicit source language when using "sarvam-translate:v1".');
  }

  const res = await fetch(`${SARVAM_BASE_URL}/translate`, {
    method: "POST",
    headers: buildSarvamHeaders(params.apiKey),
    body: JSON.stringify({
      input: params.input.slice(0, maxChars),
      source_language_code: params.sourceLanguageCode,
      target_language_code: params.targetLanguageCode,
      model,
      mode: params.mode || "formal",
    }),
    signal: params.signal ?? AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(sanitizeSarvamHttpError(res.status, errBody));
  }
  const data = (await res.json()) as { translated_text?: string; request_id?: string };
  return {
    translatedText: String(data.translated_text ?? "").trim(),
    requestId: data.request_id,
    model,
  };
}
