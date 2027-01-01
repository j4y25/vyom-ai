import { currentUser, fail, sameOrigin } from "@/lib/auth";
import {
  acquireConcurrentSlot,
  enforceCloudBudget,
  readBudgetEnvConfig,
  recordUsageEvent,
} from "@/lib/budget";
import { ALLOWED_SARVAM_AUDIO_MIME_PREFIXES, sarvamSpeechToText } from "@/lib/sarvam";
import { getResolvedConfig } from "@/lib/settings";

export const maxDuration = 60;

export async function POST(req: Request) {
  const userId = await currentUser();
  if (!userId || !sameOrigin(req)) return fail("Authentication required.", 401);

  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) {
    return fail("Valid audio recording is required.");
  }
  if (audio.size > 5 * 1024 * 1024) {
    return fail("Audio clip exceeds the 5 MB upload safety limit.");
  }

  const mime = (audio.type || "audio/webm").toLowerCase().split(";")[0];
  if (
    mime &&
    !ALLOWED_SARVAM_AUDIO_MIME_PREFIXES.some((prefix) => mime === prefix)
  ) {
    return fail(`Unsupported audio format "${mime}". Supported: WAV, MP3, WebM, OGG, AAC, FLAC, M4A.`);
  }

  const rawDuration = Number(form?.get("durationSeconds") ?? 0);
  const durationSeconds = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 5;
  const languageCode = String(form?.get("languageCode") ?? "unknown").trim() || "unknown";
  const sttModeRaw = String(form?.get("mode") ?? "transcribe").trim();
  const mode = (["transcribe", "translate", "verbatim", "translit", "codemix"].includes(sttModeRaw)
    ? sttModeRaw
    : "transcribe") as "transcribe" | "translate" | "verbatim" | "translit" | "codemix";

  const cfg = await getResolvedConfig(userId);
  const budgetCfg = readBudgetEnvConfig();
  const disabled = cfg.voice.disabledProviders ?? [];

  // Prefer Sarvam Saaras when configured + enabled on backend
  if (cfg.sarvamEnabled && cfg.sarvamKey && !disabled.includes("sarvam")) {
    const gate = await enforceCloudBudget({
      userId,
      provider: "sarvam",
      requestType: "stt",
      audioSeconds: durationSeconds,
      disabledProviders: disabled,
    });
    if (!gate.allowed) return fail(gate.reason, 429);

    const release = acquireConcurrentSlot(userId, budgetCfg.maxConcurrentRequests);
    try {
      const result = await sarvamSpeechToText({
        apiKey: cfg.sarvamKey,
        audio,
        filename: (form?.get("filename") as string) || "vyom-audio.webm",
        languageCode,
        mode,
        signal: req.signal,
      });
      await recordUsageEvent({
        userId,
        provider: "sarvam",
        requestType: "stt",
        audioSeconds: durationSeconds,
      });
      return Response.json({
        transcript: result.transcript,
        detectedLanguage: result.detectedLanguage || languageCode,
        provider: "Sarvam AI (Saaras)",
        audioSeconds: durationSeconds,
      });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Sarvam speech recognition failed.", 502);
    } finally {
      release();
    }
  }

  // Optional fallback ONLY when user/env explicitly configured Groq or OpenAI Whisper
  const useGroq = Boolean(cfg.groqKey) && !disabled.includes("groq");
  const useOpenAi = Boolean(cfg.openaiKey) && !disabled.includes("openai");
  if (!useGroq && !useOpenAi) {
    return fail(
      "Server speech recognition is disabled (SARVAM_ENABLED is false and no Whisper provider is configured). Use browser Web Speech mode at ₹0.",
      400
    );
  }

  const provider = useGroq ? "groq" : "openai";
  const gate = await enforceCloudBudget({
    userId,
    provider,
    requestType: "stt",
    audioSeconds: durationSeconds,
    disabledProviders: disabled,
  });
  if (!gate.allowed) return fail(gate.reason, 429);

  const release = acquireConcurrentSlot(userId, budgetCfg.maxConcurrentRequests);
  try {
    const outForm = new FormData();
    outForm.append("file", audio, "vyom-voice.webm");
    outForm.append("model", useGroq ? "whisper-large-v3-turbo" : "whisper-1");

    const endpoint = useGroq
      ? "https://api.groq.com/openai/v1/audio/transcriptions"
      : `${cfg.openaiBaseUrl.replace(/\/+$/, "")}/audio/transcriptions`;
    const key = useGroq ? cfg.groqKey : cfg.openaiKey;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${key}` },
      body: outForm,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return fail(`Speech API error (${res.status}): ${errText.slice(0, 140)}`, 502);
    }
    const data = (await res.json()) as { text?: string };
    await recordUsageEvent({ userId, provider, requestType: "stt", audioSeconds: durationSeconds });
    return Response.json({
      transcript: String(data.text ?? "").trim(),
      detectedLanguage: languageCode,
      provider: useGroq ? "Groq Whisper" : "OpenAI Whisper",
      audioSeconds: durationSeconds,
    });
  } finally {
    release();
  }
}
