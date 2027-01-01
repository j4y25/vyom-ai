import { currentUser, fail, sameOrigin } from "@/lib/auth";
import {
  acquireConcurrentSlot,
  enforceCloudBudget,
  readBudgetEnvConfig,
  recordUsageEvent,
} from "@/lib/budget";
import { sarvamTextToSpeech } from "@/lib/sarvam";
import { getResolvedConfig } from "@/lib/settings";

export const maxDuration = 60;

export async function POST(req: Request) {
  const userId = await currentUser();
  if (!userId || !sameOrigin(req)) return fail("Authentication required.", 401);

  const body = (await req.json().catch(() => ({}))) as {
    text?: string;
    languageCode?: string;
    model?: string;
    speaker?: string;
    pace?: number;
    codec?: "mp3" | "wav" | "aac" | "flac";
  };

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 2500) {
    return fail("Speech text must be 1 to 2,500 characters.");
  }

  const cfg = await getResolvedConfig(userId);
  const budgetCfg = readBudgetEnvConfig();
  const disabled = cfg.voice.disabledProviders ?? [];

  const gate = await enforceCloudBudget({
    userId,
    provider: "sarvam",
    requestType: "tts",
    inputChars: text.length,
    disabledProviders: disabled,
  });
  if (!gate.allowed) return fail(gate.reason, 429);

  if (!cfg.sarvamKey) {
    return fail("Sarvam API key is not configured on the backend.", 400);
  }

  const release = acquireConcurrentSlot(userId, budgetCfg.maxConcurrentRequests);
  try {
    const out = await sarvamTextToSpeech({
      apiKey: cfg.sarvamKey,
      text,
      languageCode: body.languageCode || cfg.voice.preferredLanguage || "en-IN",
      model: body.model,
      speaker: body.speaker || cfg.voice.sarvamSpeaker || "shubh",
      pace: body.pace ?? cfg.voice.rate ?? 1.0,
      codec: body.codec || "mp3",
      signal: req.signal,
    });
    await recordUsageEvent({
      userId,
      provider: "sarvam",
      requestType: "tts",
      charCount: text.length,
    });
    return Response.json({
      audioBase64: out.audioBase64,
      mimeType: out.mimeType,
      model: out.model,
      speaker: out.speaker,
      provider: "Sarvam AI (Bulbul)",
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Sarvam TTS failed.", 502);
  } finally {
    release();
  }
}
