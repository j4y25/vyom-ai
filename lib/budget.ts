import { db, makeId } from "./db";
import type { BudgetSnapshot, UsageLedgerRecord } from "./types";

const activeRequests = new Map<string, number>();

export type BudgetEnvConfig = {
  sarvamEnabled: boolean;
  budgetSafeMode: boolean;
  dailyLimit: number;
  monthlyLimit: number;
  maxAudioSeconds: number;
  maxInputChars: number;
  maxOutputTokens: number;
  maxConcurrentRequests: number;
};

export function readBudgetEnvConfig(): BudgetEnvConfig {
  const sarvamEnabled = process.env.SARVAM_ENABLED === "true" && Boolean(process.env.SARVAM_API_KEY?.trim());
  const budgetSafeMode = process.env.AI_BUDGET_SAFE_MODE !== "false";
  const dailyLimit = Math.max(1, Number(process.env.AI_DAILY_REQUEST_LIMIT || 20));
  const monthlyLimit = Math.max(1, Number(process.env.AI_MONTHLY_REQUEST_LIMIT || 200));
  const maxAudioSeconds = Math.max(1, Math.min(30, Number(process.env.AI_MAX_AUDIO_SECONDS || 30)));
  const maxInputChars = Math.max(200, Number(process.env.AI_MAX_INPUT_CHARS || 4000));
  const maxOutputTokens = Math.max(128, Number(process.env.AI_MAX_OUTPUT_TOKENS || 1024));
  const maxConcurrentRequests = Math.max(1, Number(process.env.AI_MAX_CONCURRENT_REQUESTS || 2));

  return {
    sarvamEnabled,
    budgetSafeMode,
    dailyLimit,
    monthlyLimit,
    maxAudioSeconds,
    maxInputChars,
    maxOutputTokens,
    maxConcurrentRequests,
  };
}

export function estimateCostInr(params: {
  provider: string;
  requestType: UsageLedgerRecord["requestType"];
  inputTokens?: number;
  outputTokens?: number;
  audioSeconds?: number;
  charCount?: number;
}): number {
  if (params.provider === "ollama" || params.provider === "vyom" || params.provider === "jarvis") {
    return 0;
  }
  if (params.provider === "sarvam") {
    if (params.requestType === "chat") {
      const inCost = ((params.inputTokens ?? 0) / 1_000_000) * 10;
      const outCost = ((params.outputTokens ?? 0) / 1_000_000) * 25;
      return Number((inCost + outCost).toFixed(5));
    }
    if (params.requestType === "stt") {
      const mins = Math.max(0, params.audioSeconds ?? 0) / 60;
      return Number((mins * 0.49).toFixed(5));
    }
    if (params.requestType === "tts" || params.requestType === "translate") {
      const blocks = Math.max(0, params.charCount ?? 0) / 1000;
      return Number((blocks * 2.0).toFixed(5));
    }
  }
  return 0;
}

export function acquireConcurrentSlot(userId: string, maxConcurrent: number): () => void {
  const cur = activeRequests.get(userId) ?? 0;
  if (cur >= maxConcurrent) {
    throw new Error(`Too many concurrent AI requests (limit: ${maxConcurrent}). Wait a moment and retry.`);
  }
  activeRequests.set(userId, cur + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const nowCount = activeRequests.get(userId) ?? 1;
    if (nowCount <= 1) activeRequests.delete(userId);
    else activeRequests.set(userId, nowCount - 1);
  };
}

export async function getBudgetSnapshot(
  userId: string | null,
  disabledProviders: string[] = []
): Promise<BudgetSnapshot> {
  const cfg = readBudgetEnvConfig();
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const month = now.toISOString().slice(0, 7);

  let userDailyRequests = 0;
  let userMonthlyRequests = 0;
  let globalDailyRequests = 0;
  let estimatedMonthlyInr = 0;
  let inputTokensTotal = 0;
  let outputTokensTotal = 0;
  let audioSecondsTotal = 0;
  const byProvider: Record<string, { requests: number; estimatedInr: number }> = {};

  try {
    const d = await db();
    const ledger = d.collection<UsageLedgerRecord>("usage_ledger");
    const monthRows = await ledger.find({ month }).limit(500).toArray();
    for (const row of monthRows) {
      if (row.day === day) globalDailyRequests += row.requestCount ?? 1;
      if (userId && row.userId === userId) {
        userMonthlyRequests += row.requestCount ?? 1;
        if (row.day === day) userDailyRequests += row.requestCount ?? 1;
        estimatedMonthlyInr += row.estimatedCostInr ?? 0;
        inputTokensTotal += row.inputTokens ?? 0;
        outputTokensTotal += row.outputTokens ?? 0;
        audioSecondsTotal += row.audioSeconds ?? 0;
        const pKey = row.provider || "unknown";
        if (!byProvider[pKey]) byProvider[pKey] = { requests: 0, estimatedInr: 0 };
        byProvider[pKey].requests += row.requestCount ?? 1;
        byProvider[pKey].estimatedInr = Number(
          (byProvider[pKey].estimatedInr + (row.estimatedCostInr ?? 0)).toFixed(4)
        );
      }
    }
  } catch {
    /* keep zeroed counts if ledger unavailable */
  }

  return {
    sarvamEnabled: cfg.sarvamEnabled && !disabledProviders.includes("sarvam"),
    budgetSafeMode: cfg.budgetSafeMode,
    dailyLimit: cfg.dailyLimit,
    monthlyLimit: cfg.monthlyLimit,
    maxAudioSeconds: cfg.maxAudioSeconds,
    maxInputChars: cfg.maxInputChars,
    maxOutputTokens: cfg.maxOutputTokens,
    maxConcurrentRequests: cfg.maxConcurrentRequests,
    userDailyRequests,
    userMonthlyRequests,
    globalDailyRequests,
    estimatedMonthlyInr: Number(estimatedMonthlyInr.toFixed(4)),
    inputTokensTotal,
    outputTokensTotal,
    audioSecondsTotal: Number(audioSecondsTotal.toFixed(1)),
    balanceStatus: cfg.sarvamEnabled ? "unverified_estimate" : "disabled",
    disabledProviders,
    byProvider,
  };
}

export async function enforceCloudBudget(params: {
  userId: string | null;
  provider: string;
  requestType: UsageLedgerRecord["requestType"];
  inputChars?: number;
  audioSeconds?: number;
  disabledProviders?: string[];
  snapshotOverride?: BudgetSnapshot;
}): Promise<{ allowed: true; snapshot: BudgetSnapshot } | { allowed: false; reason: string; snapshot: BudgetSnapshot }> {
  const cfg = readBudgetEnvConfig();
  const disabled = params.disabledProviders ?? [];
  const snapshot =
    params.snapshotOverride ?? (await getBudgetSnapshot(params.userId, disabled));

  if (!params.userId) {
    return {
      allowed: false,
      reason: "Authentication is required before invoking external AI providers.",
      snapshot,
    };
  }

  if (disabled.includes(params.provider)) {
    return {
      allowed: false,
      reason: `Provider "${params.provider}" is switched off in Settings > Privacy & Usage.`,
      snapshot,
    };
  }

  if (params.provider === "ollama" || params.provider === "vyom" || params.provider === "jarvis") {
    return { allowed: true, snapshot };
  }

  if (params.provider === "sarvam" && !cfg.sarvamEnabled) {
    return {
      allowed: false,
      reason:
        "Sarvam AI is disabled. Set SARVAM_ENABLED=true and SARVAM_API_KEY on the backend after checking your credits.",
      snapshot,
    };
  }

  if (params.inputChars && params.inputChars > cfg.maxInputChars) {
    return {
      allowed: false,
      reason: `Input exceeds zero-budget max length (${cfg.maxInputChars} characters). Shorten the prompt or switch to local mode.`,
      snapshot,
    };
  }

  if (params.audioSeconds && params.audioSeconds > cfg.maxAudioSeconds) {
    return {
      allowed: false,
      reason: `Audio duration (${Math.round(params.audioSeconds)}s) exceeds max audio budget (${cfg.maxAudioSeconds}s).`,
      snapshot,
    };
  }

  if (cfg.budgetSafeMode) {
    if (snapshot.userDailyRequests >= cfg.dailyLimit) {
      return {
        allowed: false,
        reason: `Daily cloud limit reached (${snapshot.userDailyRequests}/${cfg.dailyLimit}). Cloud calls paused to protect your ₹0 budget.`,
        snapshot,
      };
    }
    if (snapshot.userMonthlyRequests >= cfg.monthlyLimit) {
      return {
        allowed: false,
        reason: `Monthly cloud limit reached (${snapshot.userMonthlyRequests}/${cfg.monthlyLimit}). Switch to local Ollama or VYOM Core.`,
        snapshot,
      };
    }
    const globalDailyCap = cfg.dailyLimit * 5;
    if (snapshot.globalDailyRequests >= globalDailyCap) {
      return {
        allowed: false,
        reason: `Global daily cloud safeguard reached (${globalDailyCap} requests).`,
        snapshot,
      };
    }
  }

  return { allowed: true, snapshot };
}

export async function recordUsageEvent(params: {
  userId: string;
  provider: string;
  requestType: UsageLedgerRecord["requestType"];
  inputTokens?: number;
  outputTokens?: number;
  audioSeconds?: number;
  charCount?: number;
}): Promise<void> {
  try {
    const d = await db();
    const now = new Date();
    const doc: UsageLedgerRecord = {
      _id: makeId(),
      userId: params.userId,
      provider: params.provider,
      requestType: params.requestType,
      requestCount: 1,
      inputTokens: Math.max(0, Math.round(params.inputTokens ?? 0)),
      outputTokens: Math.max(0, Math.round(params.outputTokens ?? 0)),
      audioSeconds: Math.max(0, Number(params.audioSeconds ?? 0)),
      estimatedCostInr: estimateCostInr(params),
      day: now.toISOString().slice(0, 10),
      month: now.toISOString().slice(0, 7),
      timestamp: now.toISOString(),
    };
    await d.collection<UsageLedgerRecord>("usage_ledger").insertOne(doc);
  } catch {
    /* non-fatal ledger failure */
  }
}
