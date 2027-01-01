export type MsgRole = "user" | "assistant";

export type OrbState = "idle" | "wake" | "listening" | "thinking" | "speaking" | "error";
export type CoreState = OrbState | "standby";

export type ToolTrace = {
  id: string;
  name: string;
  status: "running" | "done" | "error";
  summary: string;
  data?: Record<string, unknown>;
};

export type ClientActionType =
  | "open_url"
  | "set_timer"
  | "cancel_timer"
  | "new_chat"
  | "open_settings"
  | "switch_model"
  | "toggle_mute"
  | "sleep_mic"
  | "copy_text"
  | "toggle_hud"
  | "refresh_workspace";

export type ClientAction = {
  type: ClientActionType;
  label?: string;
  payload?: Record<string, unknown>;
};

export type Msg = {
  id?: string;
  role: MsgRole;
  content: string;
  createdAt?: string;
  model?: string;
  provider?: string;
  language?: string;
  attachmentNames?: string[];
  feedback?: "up" | "down" | null;
  tools?: ToolTrace[];
  actions?: ClientAction[];
  latencyMs?: number;
};

export type ResponseStyle = "balanced" | "concise-voice" | "deep-technical" | "creative";
export type HudMode = "split" | "immersive" | "compact";
export type RoutingMode = "auto" | "manual" | "local-only" | "budget-safe";
export type ThemeAppearance = "obsidian" | "graphite";
export type FontScale = "sm" | "md" | "lg";

export type VoiceSettings = {
  autoSpeak: boolean;
  wakeWordEnabled: boolean;
  continuousMode: boolean;
  reviewBeforeSend: boolean;
  voiceName: string;
  rate: number;
  pitch: number;
  hudMode: HudMode;
  preferredLanguage: string;
  autoDetectLanguage: boolean;
  ttsEngine: "browser" | "sarvam";
  sarvamSpeaker: string;
  routingMode: RoutingMode;
  theme: ThemeAppearance;
  reducedMotion: boolean;
  fontSize: FontScale;
  saveHistory: boolean;
  audioPrivacyConsent: boolean;
  disabledProviders?: string[];
};

export type ProviderId =
  | "vyom"
  | "sarvam"
  | "gemini"
  | "openai"
  | "anthropic"
  | "groq"
  | "openrouter"
  | "ollama"
  | "jarvis";

export type ProviderStatus = {
  id: ProviderId;
  name: string;
  configured: boolean;
  enabled?: boolean;
  capabilities?: string[];
  source: "env" | "user" | "builtin" | "none";
  maskedKey?: string;
  baseUrl?: string;
  models: string[];
  note?: string;
};

export type UsageLedgerRecord = {
  _id: string;
  userId: string;
  provider: string;
  requestType: "chat" | "stt" | "tts" | "translate" | "document";
  requestCount: number;
  inputTokens: number;
  outputTokens: number;
  audioSeconds: number;
  estimatedCostInr: number;
  day: string;
  month: string;
  timestamp: string;
};

export type BudgetSnapshot = {
  sarvamEnabled: boolean;
  budgetSafeMode: boolean;
  dailyLimit: number;
  monthlyLimit: number;
  maxAudioSeconds: number;
  maxInputChars: number;
  maxOutputTokens: number;
  maxConcurrentRequests: number;
  userDailyRequests: number;
  userMonthlyRequests: number;
  globalDailyRequests: number;
  estimatedMonthlyInr: number;
  inputTokensTotal: number;
  outputTokensTotal: number;
  audioSecondsTotal: number;
  balanceStatus: "unverified_estimate" | "disabled";
  disabledProviders: string[];
  byProvider: Record<
    string,
    {
      requests: number;
      estimatedInr: number;
    }
  >;
};

export type UserSettingsPublic = {
  preferredModel: string;
  responseStyle: ResponseStyle;
  customInstructions: string;
  voice: VoiceSettings;
  providers: ProviderStatus[];
  budget?: BudgetSnapshot;
};

export type StoredProviderSecrets = {
  sarvamKey?: string;
  sarvamModel?: string;
  geminiKey?: string;
  geminiModels?: string;
  openaiKey?: string;
  openaiBaseUrl?: string;
  openaiModels?: string;
  anthropicKey?: string;
  anthropicModels?: string;
  groqKey?: string;
  groqModels?: string;
  openrouterKey?: string;
  openrouterModels?: string;
  ollamaBaseUrl?: string;
};

export type NoteItem = {
  _id: string;
  userId: string;
  title: string;
  content: string;
  tag: string;
  createdAt: string;
  updatedAt: string;
};

export type TaskItem = {
  _id: string;
  userId: string;
  title: string;
  completed: boolean;
  priority: "low" | "normal" | "high";
  createdAt: string;
  updatedAt: string;
};

export type MemoryItem = {
  _id: string;
  userId: string;
  fact: string;
  category: string;
  createdAt: string;
};

export type TrainingItem = {
  _id: string;
  userId: string;
  kind: "qa" | "doc";
  prompt: string;
  response: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
};

export type UploadedDoc = {
  id: string;
  name: string;
  mime: string;
  sizeBytes: number;
  charCount: number;
  pageEstimate: number;
  text: string;
  extractor: "local-text" | "local-pdf";
};

export type ConversationSummary = {
  _id: string;
  title: string;
  pinned?: boolean;
  model?: string;
  provider?: string;
  language?: string;
  messageCount?: number;
  updatedAt?: string;
};

export type UserProfile = {
  _id: string;
  email: string;
  name: string;
  isLocalGuest?: boolean;
  createdAt?: string;
};

export type TimerItem = {
  id: string;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  endsAt: number;
  paused: boolean;
  completed: boolean;
};

export type StreamChunk =
  | { type: "meta"; conversationId: string; model: string; provider?: string }
  | { type: "status"; text: string }
  | { type: "tool"; tool: ToolTrace }
  | { type: "action"; action: ClientAction }
  | { type: "text"; delta: string }
  | { type: "done"; latencyMs: number; model: string; provider?: string }
  | { type: "error"; error: string };
