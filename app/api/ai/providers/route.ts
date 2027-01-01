import { currentUser, fail } from "@/lib/auth";
import { getBudgetSnapshot } from "@/lib/budget";
import {
  SARVAM_BULBUL_V3_SPEAKERS,
  SARVAM_BULBUL_V4_SPEAKERS,
  SARVAM_CHAT_MODELS,
  SARVAM_LANGUAGES,
  SARVAM_STT_MODELS,
  SARVAM_TRANSLATE_MODELS,
  SARVAM_TTS_MODELS,
} from "@/lib/sarvam";
import { listAvailableModels } from "@/lib/settings";

export async function GET() {
  const userId = await currentUser();
  if (!userId) return fail("Authentication required.", 401);

  const { models, providers, config } = await listAvailableModels(userId);
  const budget = await getBudgetSnapshot(userId, config.voice.disabledProviders ?? []);

  return Response.json({
    models,
    providers,
    budget,
    sarvamCatalog: {
      languages: SARVAM_LANGUAGES,
      chatModels: SARVAM_CHAT_MODELS,
      sttModels: SARVAM_STT_MODELS,
      ttsModels: SARVAM_TTS_MODELS,
      translateModels: SARVAM_TRANSLATE_MODELS,
      speakersByModel: {
        "bulbul:v3": SARVAM_BULBUL_V3_SPEAKERS,
        "bulbul:v4-flash": SARVAM_BULBUL_V4_SPEAKERS,
      },
    },
  });
}
