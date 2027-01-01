"use client";
import { useState } from "react";
import { ArrowLeftRight, Check, Copy, Languages, Volume2 } from "lucide-react";
import { SARVAM_LANGUAGES } from "@/lib/sarvam";

export function TranslatePanel({
  sarvamEnabled,
  onSpeak,
}: {
  sarvamEnabled: boolean;
  onSpeak: (text: string, langCode?: string) => void;
}) {
  const [sourceLang, setSourceLang] = useState("en-IN");
  const [targetLang, setTargetLang] = useState("gu-IN");
  const [model, setModel] = useState<"mayura:v1" | "sarvam-translate:v1">("mayura:v1");
  const [mode, setMode] = useState<"formal" | "classic-colloquial" | "modern-colloquial" | "code-mixed">(
    "formal"
  );
  const [inputText, setInputText] = useState("");
  const [outputText, setOutputText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  const swapLanguages = () => {
    if (sourceLang === "auto") return;
    const prevSource = sourceLang;
    setSourceLang(targetLang);
    setTargetLang(prevSource);
    if (outputText) {
      setInputText(outputText);
      setOutputText("");
    }
  };

  async function runTranslate(e: React.FormEvent) {
    e.preventDefault();
    if (!inputText.trim() || busy) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/ai/translate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          input: inputText.trim(),
          sourceLanguageCode: sourceLang,
          targetLanguageCode: targetLang,
          model,
          mode,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        translatedText?: string;
        error?: string;
      };
      if (!res.ok) {
        setErr(data.error || "Translation failed.");
        return;
      }
      setOutputText(data.translatedText ?? "");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="translate-workspace" aria-label="VYOM Translate">
      <div className="translate-head">
        <div>
          <h2>VYOM Translate</h2>
          <p className="hint-text">
            Precision Indian-language translation powered by Sarvam Mayura &amp; Sarvam Translate.
          </p>
        </div>
        <span className={`badge ${sarvamEnabled ? "ok" : "dim"}`}>
          {sarvamEnabled ? "Sarvam Active" : "Backend Key Required"}
        </span>
      </div>

      <div className="translate-quick-chips">
        <button
          type="button"
          className={targetLang === "gu-IN" ? "on" : ""}
          onClick={() => {
            setSourceLang("en-IN");
            setTargetLang("gu-IN");
          }}
        >
          English → ગુજરાતી (Gujarati)
        </button>
        <button
          type="button"
          className={targetLang === "hi-IN" ? "on" : ""}
          onClick={() => {
            setSourceLang("en-IN");
            setTargetLang("hi-IN");
          }}
        >
          English → हिन्दी (Hindi)
        </button>
        <button
          type="button"
          className={sourceLang === "gu-IN" && targetLang === "en-IN" ? "on" : ""}
          onClick={() => {
            setSourceLang("gu-IN");
            setTargetLang("en-IN");
          }}
        >
          ગુજરાતી → English
        </button>
      </div>

      <form className="translate-card" onSubmit={runTranslate}>
        <div className="translate-toolbar">
          <select value={sourceLang} onChange={(e) => setSourceLang(e.target.value)} aria-label="Source language">
            {model === "mayura:v1" && <option value="auto">Auto-detect (Mayura)</option>}
            {SARVAM_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label} ({l.nativeLabel})
              </option>
            ))}
          </select>

          <button
            type="button"
            className="icon-btn"
            onClick={swapLanguages}
            title="Swap languages"
            aria-label="Swap source and target language"
            disabled={sourceLang === "auto"}
          >
            <ArrowLeftRight size={15} />
          </button>

          <select value={targetLang} onChange={(e) => setTargetLang(e.target.value)} aria-label="Target language">
            {SARVAM_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label} ({l.nativeLabel})
              </option>
            ))}
          </select>

          <select
            value={model}
            onChange={(e) => {
              const next = e.target.value as "mayura:v1" | "sarvam-translate:v1";
              setModel(next);
              if (next === "sarvam-translate:v1" && sourceLang === "auto") {
                setSourceLang("en-IN");
              }
            }}
            aria-label="Translation model"
          >
            <option value="mayura:v1">Mayura v1 (Conversational)</option>
            <option value="sarvam-translate:v1">Sarvam Translate v1 (Formal)</option>
          </select>

          <select
            value={mode}
            onChange={(e) =>
              setMode(
                e.target.value as "formal" | "classic-colloquial" | "modern-colloquial" | "code-mixed"
              )
            }
            aria-label="Translation tone"
          >
            <option value="formal">Formal</option>
            <option value="modern-colloquial">Modern Colloquial</option>
            <option value="classic-colloquial">Classic Colloquial</option>
            <option value="code-mixed">Code-Mixed</option>
          </select>
        </div>

        <div className="translate-panes">
          <div className="translate-pane">
            <textarea
              rows={6}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              maxLength={model === "sarvam-translate:v1" ? 2000 : 1000}
              placeholder="Enter text in English, Gujarati, Hindi, or any verified language..."
              aria-label="Source text"
            />
            <span className="char-count">
              {inputText.length} / {model === "sarvam-translate:v1" ? 2000 : 1000}
            </span>
          </div>

          <div className="translate-pane out">
            <div className="translate-result" aria-live="polite">
              {outputText || (
                <span className="muted-placeholder">
                  Translated output will appear here.
                </span>
              )}
            </div>
            {outputText && (
              <div className="translate-out-actions">
                <button
                  type="button"
                  className="btn-obsidian-ghost small-btn"
                  onClick={async () => {
                    await navigator.clipboard.writeText(outputText).catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  className="btn-obsidian-ghost small-btn"
                  onClick={() => onSpeak(outputText, targetLang)}
                >
                  <Volume2 size={13} />
                  <span>Read Aloud</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {err && (
          <p className="test-msg err" role="alert">
            {err}
          </p>
        )}

        <div className="translate-foot">
          <span className="hint-text">
            Only verified languages from Sarvam docs are listed. Audio playback runs on demand to protect credits.
          </span>
          <button type="submit" className="btn-pearl" disabled={busy || !inputText.trim()}>
            <Languages size={15} />
            <span>{busy ? "Translating..." : "Translate"}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
