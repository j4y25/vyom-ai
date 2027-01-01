"use client";
import { useEffect, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Eye,
  Shield,
  Sliders,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import type { FreeModelOption } from "@/lib/free-ai";
import { SARVAM_BULBUL_V3_SPEAKERS, SARVAM_LANGUAGES } from "@/lib/sarvam";
import type {
  BudgetSnapshot,
  FontScale,
  HudMode,
  ResponseStyle,
  RoutingMode,
  ThemeAppearance,
  UserProfile,
  UserSettingsPublic,
  VoiceSettings,
} from "@/lib/types";

export function SettingsModal({
  open,
  onClose,
  settings,
  freeModels,
  puterSignedIn,
  onConnectPuter,
  onDeleteAllSpaces,
  user,
  voices,
  onSave,
  onTestVoice,
}: {
  open: boolean;
  onClose: () => void;
  settings: UserSettingsPublic;
  freeModels: FreeModelOption[];
  puterSignedIn: boolean;
  onConnectPuter: () => Promise<boolean>;
  onDeleteAllSpaces: () => Promise<void>;
  user: UserProfile;
  voices: SpeechSynthesisVoice[];
  onSave: (patch: {
    preferredModel?: string;
    responseStyle?: ResponseStyle;
    customInstructions?: string;
    voice?: Partial<VoiceSettings>;
    name?: string;
  }) => Promise<void>;
  onTestVoice: () => void;
}) {
  const [tab, setTab] = useState<"appearance" | "intelligence" | "voice" | "privacy">("appearance");
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [testingSarvam, setTestingSarvam] = useState("");
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [notice, setNotice] = useState("");
  const [liveBudget, setLiveBudget] = useState<BudgetSnapshot | undefined>(settings.budget);

  const [voice, setVoice] = useState<VoiceSettings>(settings.voice);
  const [preferredModel, setPreferredModel] = useState(settings.preferredModel || "free/auto");
  const [responseStyle, setResponseStyle] = useState<ResponseStyle>(settings.responseStyle);
  const [customInstructions, setCustomInstructions] = useState(settings.customInstructions);
  const [displayName, setDisplayName] = useState(user.name);

  useEffect(() => {
    if (!open) return;
    setVoice(settings.voice);
    setPreferredModel(settings.preferredModel || "free/auto");
    setResponseStyle(settings.responseStyle);
    setCustomInstructions(settings.customInstructions);
    setDisplayName(user.name);
    setLiveBudget(settings.budget);
    setConfirmWipe(false);

    fetch("/api/ai/usage")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { budget?: BudgetSnapshot } | null) => {
        if (d?.budget) setLiveBudget(d.budget);
      })
      .catch(() => {});
  }, [open, settings, user.name]);

  if (!open) return null;

  const sarvamStatus = settings.providers.find((p) => p.id === "sarvam");
  const ollama = settings.providers.find((p) => p.id === "ollama");
  const disabledSet = new Set(voice.disabledProviders ?? []);

  const toggleProviderKillSwitch = (providerId: string) => {
    const next = new Set(voice.disabledProviders ?? []);
    if (next.has(providerId)) next.delete(providerId);
    else next.add(providerId);
    setVoice((v) => ({ ...v, disabledProviders: [...next] }));
  };

  async function testBackendProvider(providerId: string) {
    setTestingSarvam("Checking backend status...");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider: providerId }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      setTestingSarvam(data.message || "Check finished.");
    } catch {
      setTestingSarvam("Could not reach backend status endpoint.");
    }
  }

  async function handleConnectCloud() {
    setConnecting(true);
    setNotice("");
    try {
      const ok = await onConnectPuter();
      setNotice(
        ok
          ? "Open-Access Cloud connected (GPT, Claude, Gemini, DeepSeek, Grok available)."
          : "Connection cancelled or blocked by popup settings."
      );
    } finally {
      setConnecting(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setNotice("");
    try {
      await onSave({
        preferredModel,
        responseStyle,
        customInstructions,
        voice,
        name: displayName.trim() !== user.name ? displayName.trim() : undefined,
      });
      setNotice("Settings saved.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="VYOM AI Settings">
      <div className="modal-card">
        <div className="modal-head">
          <div>
            <h2>VYOM Settings</h2>
            <p className="hint-text">Appearance, hybrid intelligence, Indian languages, and ₹0 budget protection.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs" role="tablist">
          <button type="button" className={tab === "appearance" ? "on" : ""} onClick={() => setTab("appearance")}>
            <Eye size={14} /> Appearance
          </button>
          <button type="button" className={tab === "intelligence" ? "on" : ""} onClick={() => setTab("intelligence")}>
            <Bot size={14} /> Intelligence
          </button>
          <button type="button" className={tab === "voice" ? "on" : ""} onClick={() => setTab("voice")}>
            <Volume2 size={14} /> Language &amp; Voice
          </button>
          <button type="button" className={tab === "privacy" ? "on" : ""} onClick={() => setTab("privacy")}>
            <Shield size={14} /> Privacy &amp; Usage
          </button>
        </div>

        <div className="modal-body">
          {tab === "appearance" && (
            <div className="settings-stack">
              <div className="field-block">
                <label>Obsidian Surface Theme</label>
                <select
                  value={voice.theme || "obsidian"}
                  onChange={(e) => setVoice((v) => ({ ...v, theme: e.target.value as ThemeAppearance }))}
                >
                  <option value="obsidian">Obsidian Noir (#08090B Default)</option>
                  <option value="graphite">Graphite Studio (#17191E Soft Dark)</option>
                </select>
              </div>

              <div className="field-block">
                <label>Workspace Layout Mode</label>
                <select
                  value={voice.hudMode}
                  onChange={(e) => setVoice((v) => ({ ...v, hudMode: e.target.value as HudMode }))}
                >
                  <option value="split">Smart Focus (Orb + Editorial Space)</option>
                  <option value="immersive">Full Orb Stage (Hands-Free Voice View)</option>
                  <option value="compact">Compact Text Mode</option>
                </select>
              </div>

              <div className="field-block">
                <label>Interface Font Size</label>
                <select
                  value={voice.fontSize || "md"}
                  onChange={(e) => setVoice((v) => ({ ...v, fontSize: e.target.value as FontScale }))}
                >
                  <option value="sm">Compact (13.5px)</option>
                  <option value="md">Standard (14.5px)</option>
                  <option value="lg">Comfortable (16px)</option>
                </select>
              </div>

              <label className="toggle-row">
                <div>
                  <strong>Reduced Motion &amp; Low-Power Orb</strong>
                  <span>Disables GSAP choreography and uses a lightweight CSS/SVG fallback orb</span>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(voice.reducedMotion)}
                  onChange={(e) => setVoice((v) => ({ ...v, reducedMotion: e.target.checked }))}
                />
              </label>

              <div className="field-block">
                <label>Profile Display Name</label>
                <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} />
              </div>
            </div>
          )}

          {tab === "intelligence" && (
            <div className="settings-stack">
              <div className="field-block">
                <label>Provider Routing Mode</label>
                <select
                  value={voice.routingMode || "budget-safe"}
                  onChange={(e) => setVoice((v) => ({ ...v, routingMode: e.target.value as RoutingMode }))}
                >
                  <option value="budget-safe">Budget-Safe Hybrid (Enforces Daily/Monthly Caps)</option>
                  <option value="auto">Automatic Hybrid (Routes Indian languages to Sarvam if enabled)</option>
                  <option value="manual">Manual Engine Selection</option>
                  <option value="local-only">Local-Only Mode (Zero Cloud API calls)</option>
                </select>
              </div>

              <div className="field-block">
                <label>Default Intelligence Engine</label>
                <select value={preferredModel} onChange={(e) => setPreferredModel(e.target.value)}>
                  {freeModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-block">
                <label>
                  <Sliders size={13} /> Response Style
                </label>
                <select
                  value={responseStyle}
                  onChange={(e) => setResponseStyle(e.target.value as ResponseStyle)}
                >
                  <option value="balanced">Balanced (Editorial Markdown + Direct Reasoning)</option>
                  <option value="concise-voice">Concise Voice (Optimized for Spoken Replies)</option>
                  <option value="deep-technical">Deep Technical (Architecture &amp; Code Precision)</option>
                  <option value="creative">Creative &amp; Exploratory</option>
                </select>
              </div>

              <div className="field-block">
                <label>Custom Instructions</label>
                <textarea
                  rows={3}
                  placeholder="Example: Respond in Gujarati when asked in Gujarati, use crisp TypeScript examples, and note provider limits honestly."
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                />
              </div>

              <div className="provider-card">
                <div className="p-head">
                  <strong>Sarvam AI Backend Integration</strong>
                  <span className={`badge ${sarvamStatus?.enabled ? "ok" : "dim"}`}>
                    <CheckCircle2 size={12} />{" "}
                    {sarvamStatus?.enabled ? "Backend Active" : sarvamStatus?.configured ? "Key Set / Paused" : "Disabled (₹0 Safe)"}
                  </span>
                </div>
                <p className="hint-text">
                  {sarvamStatus?.note ||
                    "Sarvam credentials live strictly in server environment variables (SARVAM_API_KEY, SARVAM_ENABLED)."}
                </p>
                <div className="p-row">
                  <button type="button" onClick={() => void testBackendProvider("sarvam")}>
                    Verify Backend Sarvam Config
                  </button>
                </div>
                {testingSarvam && <p className="hint-text">{testingSarvam}</p>}
              </div>

              <div className="provider-card">
                <div className="p-head">
                  <strong>Open-Access Cloud Bridge (Puter.js)</strong>
                  <span className={`badge ${puterSignedIn ? "ok" : "dim"}`}>
                    <CheckCircle2 size={12} /> {puterSignedIn ? "Connected" : "Optional"}
                  </span>
                </div>
                <p className="hint-text">
                  Connect user-authenticated open-access models without pasting API keys into browser storage.
                </p>
                {!puterSignedIn && (
                  <div>
                    <button
                      type="button"
                      className="primary small-btn"
                      onClick={handleConnectCloud}
                      disabled={connecting}
                    >
                      {connecting ? "Connecting..." : "Connect Open-Access Cloud"}
                    </button>
                  </div>
                )}
              </div>

              {ollama?.configured && (
                <div className="provider-card">
                  <div className="p-head">
                    <strong>Local Ollama Runtime</strong>
                    <span className="badge ok">
                      <CheckCircle2 size={12} /> {ollama.models.length} local model(s)
                    </span>
                  </div>
                  <p className="hint-text">{ollama.models.join(", ")}</p>
                </div>
              )}
            </div>
          )}

          {tab === "voice" && (
            <div className="settings-stack">
              <div className="field-block">
                <label>Preferred Language (Verified Regional Support)</label>
                <select
                  value={voice.preferredLanguage || "en-IN"}
                  onChange={(e) => setVoice((v) => ({ ...v, preferredLanguage: e.target.value }))}
                >
                  {SARVAM_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} — {l.nativeLabel} ({l.code})
                    </option>
                  ))}
                </select>
              </div>

              <label className="toggle-row">
                <div>
                  <strong>Automatic Language Detection (Saaras STT)</strong>
                  <span>Let speech recognition auto-detect Gujarati, Hindi, Hinglish, or English</span>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(voice.autoDetectLanguage)}
                  onChange={(e) => setVoice((v) => ({ ...v, autoDetectLanguage: e.target.checked }))}
                />
              </label>

              <label className="toggle-row">
                <div>
                  <strong>Review Voice Transcript Before Sending</strong>
                  <span>Edit transcribed speech in the input bar before executing or billing an AI turn</span>
                </div>
                <input
                  type="checkbox"
                  checked={voice.reviewBeforeSend}
                  onChange={(e) => setVoice((v) => ({ ...v, reviewBeforeSend: e.target.checked }))}
                />
              </label>

              <label className="toggle-row">
                <div>
                  <strong>Wake Word Detection (&ldquo;Hey Vyom&rdquo;)</strong>
                  <span>Listen passively for &ldquo;Hey Vyom&rdquo; / &ldquo;Vyom&rdquo; (local browser mic only)</span>
                </div>
                <input
                  type="checkbox"
                  checked={voice.wakeWordEnabled}
                  onChange={(e) => setVoice((v) => ({ ...v, wakeWordEnabled: e.target.checked }))}
                />
              </label>

              <label className="toggle-row">
                <div>
                  <strong>Continuous Voice Mode</strong>
                  <span>Disabled by default to protect privacy and avoid unnecessary API calls</span>
                </div>
                <input
                  type="checkbox"
                  checked={voice.continuousMode}
                  onChange={(e) => setVoice((v) => ({ ...v, continuousMode: e.target.checked }))}
                />
              </label>

              <div className="field-block">
                <label>Voice Synthesis Provider (TTS)</label>
                <select
                  value={voice.ttsEngine || "browser"}
                  onChange={(e) =>
                    setVoice((v) => ({ ...v, ttsEngine: e.target.value as "browser" | "sarvam" }))
                  }
                >
                  <option value="browser">Browser Speech Synthesis (₹0 Free Default)</option>
                  <option value="sarvam">Sarvam Bulbul Neural TTS (Requires Active Backend Credits)</option>
                </select>
              </div>

              <label className="toggle-row">
                <div>
                  <strong>Auto-Speak Every Reply</strong>
                  <span>Keep OFF when using cloud TTS so credits are used only when you click Read Aloud</span>
                </div>
                <input
                  type="checkbox"
                  checked={voice.autoSpeak}
                  onChange={(e) => setVoice((v) => ({ ...v, autoSpeak: e.target.checked }))}
                />
              </label>

              {voice.ttsEngine === "sarvam" ? (
                <div className="field-block">
                  <label>Sarvam Bulbul Speaker (`bulbul:v3` verified roster)</label>
                  <div className="p-row">
                    <select
                      value={voice.sarvamSpeaker || "shubh"}
                      onChange={(e) => setVoice((v) => ({ ...v, sarvamSpeaker: e.target.value }))}
                    >
                      {SARVAM_BULBUL_V3_SPEAKERS.map((spk) => (
                        <option key={spk} value={spk}>
                          {spk}
                        </option>
                      ))}
                    </select>
                    <button type="button" onClick={onTestVoice}>
                      Test Voice
                    </button>
                  </div>
                </div>
              ) : (
                <div className="field-block">
                  <label>Browser Speech Voice</label>
                  <div className="p-row">
                    <select
                      value={voice.voiceName}
                      onChange={(e) => setVoice((v) => ({ ...v, voiceName: e.target.value }))}
                    >
                      <option value="">Auto-select matching language voice</option>
                      {voices.map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                    <button type="button" onClick={onTestVoice}>
                      Test Voice
                    </button>
                  </div>
                </div>
              )}

              <div className="slider-row">
                <div className="field-block">
                  <label>Speech Speed: {voice.rate.toFixed(2)}x</label>
                  <input
                    type="range"
                    min="0.7"
                    max="1.6"
                    step="0.05"
                    value={voice.rate}
                    onChange={(e) => setVoice((v) => ({ ...v, rate: Number(e.target.value) }))}
                  />
                </div>
                <div className="field-block">
                  <label>Pitch: {voice.pitch.toFixed(2)}</label>
                  <input
                    type="range"
                    min="0.7"
                    max="1.4"
                    step="0.05"
                    value={voice.pitch}
                    onChange={(e) => setVoice((v) => ({ ...v, pitch: Number(e.target.value) }))}
                  />
                </div>
              </div>
            </div>
          )}

          {tab === "privacy" && (
            <div className="settings-stack">
              <div className="provider-card">
                <div className="p-head">
                  <strong>Actual Usage &amp; Zero-Budget Caps</strong>
                  <span className={`badge ${liveBudget?.budgetSafeMode ? "ok" : "dim"}`}>
                    {liveBudget?.budgetSafeMode ? "Budget-Safe ON" : "Budget-Safe OFF"}
                  </span>
                </div>
                <div className="tele-row">
                  <span>Recorded Daily Requests</span>
                  <strong>
                    {liveBudget?.userDailyRequests ?? 0} / {liveBudget?.dailyLimit ?? 20}
                  </strong>
                </div>
                <div className="tele-row">
                  <span>Recorded Monthly Requests</span>
                  <strong>
                    {liveBudget?.userMonthlyRequests ?? 0} / {liveBudget?.monthlyLimit ?? 200}
                  </strong>
                </div>
                <div className="tele-row">
                  <span>Audio Processed / Max Clip</span>
                  <strong>
                    {liveBudget?.audioSecondsTotal ?? 0}s / {liveBudget?.maxAudioSeconds ?? 30}s cap
                  </strong>
                </div>
                <div className="tele-row">
                  <span>Tokens (In / Out Recorded)</span>
                  <strong>
                    {liveBudget?.inputTokensTotal ?? 0} / {liveBudget?.outputTokensTotal ?? 0}
                  </strong>
                </div>
                <div className="tele-row">
                  <span>Application Estimated Monthly Spend</span>
                  <strong>₹{(liveBudget?.estimatedMonthlyInr ?? 0).toFixed(4)}</strong>
                </div>
                <p className="hint-text">
                  Estimated figure only based on documented pricing rates — VYOM does not invent credit balances. Verify remaining credits directly on <code>dashboard.sarvam.ai</code>.
                </p>
              </div>

              <div className="provider-card">
                <strong>Provider Kill Switches</strong>
                <p className="hint-text">Pause any cloud provider immediately without editing `.env`.</p>
                <div className="sidebar-ctrl-grid">
                  {settings.providers
                    .filter((p) => p.id !== "vyom" && p.id !== "jarvis")
                    .map((p) => {
                      const paused = disabledSet.has(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`sidebar-ctrl-btn ${paused ? "" : "on"}`}
                          onClick={() => toggleProviderKillSwitch(p.id)}
                        >
                          <span>
                            {p.id.toUpperCase()}: {paused ? "Paused" : p.configured ? "Allowed" : "Unset"}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>

              <label className="toggle-row">
                <div>
                  <strong>Save Conversation Spaces History</strong>
                  <span>Persist Spaces in database/local storage; turn off for ephemeral chat sessions</span>
                </div>
                <input
                  type="checkbox"
                  checked={voice.saveHistory !== false}
                  onChange={(e) => setVoice((v) => ({ ...v, saveHistory: e.target.checked }))}
                />
              </label>

              <label className="toggle-row">
                <div>
                  <strong>Cloud Voice Privacy Consent</strong>
                  <span>Confirm before sending recorded mic audio clips to external STT APIs (no raw audio stored)</span>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(voice.audioPrivacyConsent)}
                  onChange={(e) => setVoice((v) => ({ ...v, audioPrivacyConsent: e.target.checked }))}
                />
              </label>

              <div className="provider-card">
                <div className="p-head">
                  <strong>Conversation Data Deletion</strong>
                  {!confirmWipe ? (
                    <button type="button" onClick={() => setConfirmWipe(true)}>
                      <Trash2 size={13} /> Delete All Spaces
                    </button>
                  ) : (
                    <div className="foot-btns">
                      <button type="button" onClick={() => setConfirmWipe(false)}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="danger-btn"
                        onClick={async () => {
                          await onDeleteAllSpaces();
                          setConfirmWipe(false);
                          setNotice("All conversation Spaces deleted.");
                        }}
                      >
                        Confirm Permanent Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-foot">
          <span className="save-notice">{notice}</span>
          <div className="foot-btns">
            <button type="button" onClick={onClose}>
              Close
            </button>
            <button type="button" className="primary" onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Save Configuration"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
