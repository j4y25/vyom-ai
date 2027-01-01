import { detectIndicTextOrRequest, isSupportedIndianLanguage } from "./sarvam";
import type { BudgetSnapshot, RoutingMode } from "./types";

export interface ChatRequest {
  userId: string;
  modelId: string;
  prompt: string;
  preferredLanguage?: string;
}

export interface ChatResponse {
  text: string;
  providerId: string;
  modelId: string;
}

export interface AIProvider {
  id: string;
  name: string;
  capabilities: string[];
  isLocal: boolean;
  isAvailable(): Promise<boolean>;
}

export type RouteDecision = {
  modelId: string;
  providerId: string;
  providerLabel: string;
  reason: string;
  blockedByBudget?: boolean;
};

export function extractProviderId(modelId: string): string {
  if (!modelId) return "vyom";
  if (modelId === "jarvis/neural-core" || modelId === "vyom/core") return "vyom";
  if (modelId.startsWith("free/")) return "pollinations";
  const slash = modelId.indexOf("/");
  const prefix = slash >= 0 ? modelId.slice(0, slash) : "vyom";
  return prefix === "jarvis" ? "vyom" : prefix;
}

export function formatProviderAttribution(modelId: string): {
  providerId: string;
  providerName: string;
  modelLabel: string;
} {
  if (!modelId || modelId === "vyom/core" || modelId === "jarvis/neural-core") {
    return { providerId: "vyom", providerName: "VYOM Core", modelLabel: "Local Engine" };
  }
  if (modelId === "vyom/voice-router" || modelId === "jarvis/voice-router") {
    return { providerId: "vyom", providerName: "VYOM Voice", modelLabel: "Direct Command" };
  }
  if (modelId.startsWith("sarvam/")) {
    return {
      providerId: "sarvam",
      providerName: "Sarvam AI",
      modelLabel: modelId.slice("sarvam/".length),
    };
  }
  if (modelId.startsWith("ollama/")) {
    return {
      providerId: "ollama",
      providerName: "Ollama Local",
      modelLabel: modelId.slice("ollama/".length),
    };
  }
  if (modelId.startsWith("puter/")) {
    return {
      providerId: "puter",
      providerName: "Open-Access Cloud",
      modelLabel: modelId.slice("puter/".length),
    };
  }
  if (modelId === "free/pollinations") {
    return { providerId: "pollinations", providerName: "Pollinations", modelLabel: "Free Text" };
  }
  const pid = extractProviderId(modelId);
  const cleanName = pid.charAt(0).toUpperCase() + pid.slice(1);
  return {
    providerId: pid,
    providerName: cleanName,
    modelLabel: modelId.includes("/") ? modelId.slice(modelId.indexOf("/") + 1) : modelId,
  };
}

export function resolveIntelligenceRoute(params: {
  requestedModel: string;
  routingMode: RoutingMode;
  prompt: string;
  preferredLanguage?: string;
  availableModels: string[];
  budget?: BudgetSnapshot;
}): RouteDecision {
  const { routingMode, prompt, preferredLanguage, availableModels, budget } = params;
  const normalizedRequested =
    params.requestedModel === "jarvis/neural-core" ? "vyom/core" : params.requestedModel;

  const localOllama = availableModels.find((m) => m.startsWith("ollama/"));
  const sarvamChat = availableModels.find((m) => m.startsWith("sarvam/"));
  const disabled = new Set(budget?.disabledProviders ?? []);

  // 1. Strict Local-Only Mode
  if (routingMode === "local-only") {
    if (normalizedRequested.startsWith("ollama/") && availableModels.includes(normalizedRequested)) {
      return {
        modelId: normalizedRequested,
        providerId: "ollama",
        providerLabel: "Ollama Local",
        reason: "Local-only mode active.",
      };
    }
    if (localOllama) {
      return {
        modelId: localOllama,
        providerId: "ollama",
        providerLabel: "Ollama Local",
        reason: "Local-only mode routed to local Ollama.",
      };
    }
    return {
      modelId: "vyom/core",
      providerId: "vyom",
      providerLabel: "VYOM Core",
      reason: "Local-only mode using built-in zero-cost core.",
    };
  }

  // 2. Explicit manual provider request (not auto/free)
  if (normalizedRequested && normalizedRequested !== "free/auto") {
    const pid = extractProviderId(normalizedRequested);
    if (disabled.has(pid)) {
      return {
        modelId: localOllama ?? "vyom/core",
        providerId: localOllama ? "ollama" : "vyom",
        providerLabel: localOllama ? "Ollama Local" : "VYOM Core",
        reason: `Requested provider "${pid}" is disabled by kill switch.`,
        blockedByBudget: true,
      };
    }
    const attr = formatProviderAttribution(normalizedRequested);
    return {
      modelId: normalizedRequested,
      providerId: attr.providerId,
      providerLabel: attr.providerName,
      reason: `Manual selection (${attr.providerName}).`,
    };
  }

  // 3. Auto / Budget-Safe Hybrid Routing
  const isIndicTask =
    detectIndicTextOrRequest(prompt) || isSupportedIndianLanguage(preferredLanguage);

  const withinDailyBudget =
    !budget?.budgetSafeMode ||
    (budget.userDailyRequests < budget.dailyLimit &&
      budget.userMonthlyRequests < budget.monthlyLimit);

  if (isIndicTask && sarvamChat && budget?.sarvamEnabled && withinDailyBudget) {
    return {
      modelId: sarvamChat,
      providerId: "sarvam",
      providerLabel: "Sarvam AI",
      reason: "Indian-language query routed to Sarvam AI within ₹0 budget caps.",
    };
  }

  const configuredNonSarvamCloud = availableModels.find(
    (m) =>
      !m.startsWith("vyom/") &&
      !m.startsWith("sarvam/") &&
      !m.startsWith("ollama/") &&
      !disabled.has(extractProviderId(m))
  );

  if (configuredNonSarvamCloud && withinDailyBudget) {
    const attr = formatProviderAttribution(configuredNonSarvamCloud);
    return {
      modelId: configuredNonSarvamCloud,
      providerId: attr.providerId,
      providerLabel: attr.providerName,
      reason: "Routed to configured hybrid AI backend.",
    };
  }

  if (localOllama) {
    return {
      modelId: localOllama,
      providerId: "ollama",
      providerLabel: "Ollama Local",
      reason: "Routed to free local Ollama model.",
    };
  }

  if (sarvamChat && budget?.sarvamEnabled && withinDailyBudget) {
    return {
      modelId: sarvamChat,
      providerId: "sarvam",
      providerLabel: "Sarvam AI",
      reason: "Routed to Sarvam AI within ₹0 budget caps.",
    };
  }

  return {
    modelId: "vyom/core",
    providerId: "vyom",
    providerLabel: "VYOM Core",
    reason: withinDailyBudget
      ? "Routed to VYOM local core & knowledge engine."
      : "Cloud budget cap reached; safely fell back to VYOM local core.",
  };
}
