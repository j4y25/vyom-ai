import { currentUser, fail } from "@/lib/auth";
import { getBudgetSnapshot } from "@/lib/budget";
import { listAvailableModels } from "@/lib/settings";

export async function GET() {
  const userId = await currentUser();
  if (!userId) return fail("Authentication required.", 401);

  const { providers, config } = await listAvailableModels(userId);
  const budget = await getBudgetSnapshot(userId, config.voice.disabledProviders ?? []);

  return Response.json({
    budget,
    providers,
    disclaimer:
      "Token and INR figures are local application estimates computed from documented pricing rates. Verify live balance directly on dashboard.sarvam.ai.",
  });
}
