import { currentUser, fail, sameOrigin } from "@/lib/auth";
import {
  acquireConcurrentSlot,
  enforceCloudBudget,
  readBudgetEnvConfig,
  recordUsageEvent,
} from "@/lib/budget";
import { sarvamTranslate } from "@/lib/sarvam";
import { getResolvedConfig } from "@/lib/settings";

export const maxDuration = 60;

export async function POST(req: Request) {
  const userId = await currentUser();
  if (!userId || !sameOrigin(req)) return fail("Authentication required.", 401);

  const body = (await req.json().catch(() => ({}))) as {
    input?: string;
    sourceLanguageCode?: string;
    targetLanguageCode?: string;
    model?: string;
    mode?: "formal" | "classic-colloquial" | "modern-colloquial" | "code-mixed";
  };

  const input = typeof body.input === "string" ? body.input.trim() : "";
  const sourceLanguageCode = String(body.sourceLanguageCode ?? "en-IN").trim();
  const targetLanguageCode = String(body.targetLanguageCode ?? "gu-IN").trim();

  if (!input || input.length > 2000) {
    return fail("Translation input must be 1 to 2,000 characters.");
  }

  const cfg = await getResolvedConfig(userId);
  const budgetCfg = readBudgetEnvConfig();
  const disabled = cfg.voice.disabledProviders ?? [];

  const gate = await enforceCloudBudget({
    userId,
    provider: "sarvam",
    requestType: "translate",
    inputChars: input.length,
    disabledProviders: disabled,
  });
  if (!gate.allowed) return fail(gate.reason, 429);

  if (!cfg.sarvamKey) {
    return fail("Sarvam API key is not configured on the backend.", 400);
  }

  const release = acquireConcurrentSlot(userId, budgetCfg.maxConcurrentRequests);
  try {
    const out = await sarvamTranslate({
      apiKey: cfg.sarvamKey,
      input,
      sourceLanguageCode,
      targetLanguageCode,
      model: body.model,
      mode: body.mode || "formal",
      signal: req.signal,
    });
    await recordUsageEvent({
      userId,
      provider: "sarvam",
      requestType: "translate",
      charCount: input.length,
    });
    return Response.json({
      translatedText: out.translatedText,
      model: out.model,
      sourceLanguageCode,
      targetLanguageCode,
      provider: "Sarvam AI Translate",
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Translation failed.", 502);
  } finally {
    release();
  }
}
