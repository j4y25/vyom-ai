"use client";
import { useEffect, useState } from "react";
import { BookOpen, Download, GraduationCap, Plus, Sparkles, Trash2, X } from "lucide-react";
import { BUILTIN_TRAINING_DATA } from "@/lib/training";
import type { TrainingItem } from "@/lib/types";

export function TrainingModal({
  open,
  onClose,
  items,
  initialDraft,
  onAddQa,
  onAddDoc,
  onDelete,
  onExportJsonl,
}: {
  open: boolean;
  onClose: () => void;
  items: TrainingItem[];
  initialDraft?: { prompt: string; response: string } | null;
  onAddQa: (prompt: string, response: string, tags: string[]) => Promise<void>;
  onAddDoc: (title: string, content: string, tags: string[]) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onExportJsonl: () => void;
}) {
  const [tab, setTab] = useState<"qa" | "doc" | "guide">("qa");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [docTitle, setDocTitle] = useState("");
  const [docBody, setDocBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (open && initialDraft) {
      setTab("qa");
      setPrompt(initialDraft.prompt);
      setResponse(initialDraft.response);
      setNotice("Refine the ideal response below and save to train JARVIS.");
    }
  }, [initialDraft, open]);

  if (!open) return null;

  const parseTags = (s: string) =>
    s
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

  async function submitQa(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || !response.trim()) return;
    setSaving(true);
    setNotice("");
    try {
      await onAddQa(prompt.trim(), response.trim(), parseTags(tagsText));
      setPrompt("");
      setResponse("");
      setTagsText("");
      setNotice("Trained! JARVIS will use this example immediately.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to save training item");
    } finally {
      setSaving(false);
    }
  }

  async function submitDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!docTitle.trim() || !docBody.trim()) return;
    setSaving(true);
    setNotice("");
    try {
      await onAddDoc(docTitle.trim(), docBody.trim(), parseTags(tagsText));
      setDocTitle("");
      setDocBody("");
      setTagsText("");
      setNotice("Knowledge ingested and indexed for retrieval!");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to ingest knowledge");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="JARVIS Training Studio">
      <div className="modal-card">
        <div className="modal-head">
          <div>
            <h2>AI Training Studio</h2>
            <p className="hint-text">
              Teach JARVIS custom answers, inject domain docs, and export fine-tuning datasets.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close training studio">
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs">
          <button type="button" className={tab === "qa" ? "on" : ""} onClick={() => setTab("qa")}>
            <Sparkles size={14} /> Train Q&amp;A ({items.filter((i) => i.kind === "qa").length})
          </button>
          <button type="button" className={tab === "doc" ? "on" : ""} onClick={() => setTab("doc")}>
            <BookOpen size={14} /> Knowledge ({items.filter((i) => i.kind === "doc").length})
          </button>
          <button type="button" className={tab === "guide" ? "on" : ""} onClick={() => setTab("guide")}>
            <GraduationCap size={14} /> How to Train
          </button>
        </div>

        <div className="modal-body">
          {tab === "qa" && (
            <div className="settings-stack">
              <form className="settings-stack" onSubmit={submitQa}>
                <div className="field-block">
                  <label>When the user asks</label>
                  <input
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Example: How should we structure Next.js API routes?"
                    required
                  />
                </div>
                <div className="field-block">
                  <label>Ideal JARVIS response</label>
                  <textarea
                    rows={4}
                    value={response}
                    onChange={(e) => setResponse(e.target.value)}
                    placeholder="Write the exact high-quality answer, format, or code pattern JARVIS should follow..."
                    required
                  />
                </div>
                <div className="p-row">
                  <input
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="Optional tags (comma separated: api, coding)"
                  />
                  <button type="submit" className="primary small-btn" disabled={saving}>
                    <Plus size={14} /> {saving ? "Saving..." : "Save Training Pair"}
                  </button>
                </div>
              </form>

              <div className="ws-list" style={{ marginTop: 8 }}>
                {items
                  .filter((i) => i.kind === "qa")
                  .map((item) => (
                    <div key={item._id} className="ws-card">
                      <div className="ws-card-head">
                        <strong>{item.prompt}</strong>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => void onDelete(item._id)}
                          aria-label="Delete training pair"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <p className="hint-text" style={{ whiteSpace: "pre-wrap" }}>
                        {item.response.slice(0, 260)}
                        {item.response.length > 260 ? "..." : ""}
                      </p>
                    </div>
                  ))}
                {items.filter((i) => i.kind === "qa").length === 0 && (
                  <p className="empty-mini">
                    No custom Q&amp;A pairs yet ({BUILTIN_TRAINING_DATA.length} built-in excellence
                    examples active). Add your first pair above or click the Train icon on any reply.
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === "doc" && (
            <div className="settings-stack">
              <form className="settings-stack" onSubmit={submitDoc}>
                <div className="field-block">
                  <label>Document or Topic Title</label>
                  <input
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Example: Project Architecture Spec or Company FAQ"
                    required
                  />
                </div>
                <div className="field-block">
                  <label>Knowledge Text (automatically chunked for RAG retrieval)</label>
                  <textarea
                    rows={6}
                    value={docBody}
                    onChange={(e) => setDocBody(e.target.value)}
                    placeholder="Paste technical docs, notes, rules, or facts here. Separate sections with blank lines for optimal chunking."
                    required
                  />
                </div>
                <div className="p-row">
                  <input
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="Optional tags (comma separated)"
                  />
                  <button type="submit" className="primary small-btn" disabled={saving}>
                    <Plus size={14} /> {saving ? "Indexing..." : "Ingest Knowledge"}
                  </button>
                </div>
              </form>

              <div className="ws-list" style={{ marginTop: 8 }}>
                {items
                  .filter((i) => i.kind === "doc")
                  .map((item) => (
                    <div key={item._id} className="ws-card">
                      <div className="ws-card-head">
                        <strong>{item.prompt}</strong>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => void onDelete(item._id)}
                          aria-label="Delete knowledge chunk"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <p className="hint-text">
                        {item.response.slice(0, 220)}
                        {item.response.length > 220 ? "..." : ""}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {tab === "guide" && (
            <div className="provider-grid">
              <div className="provider-card">
                <strong>1. Live Few-Shot &amp; RAG Training (Instant)</strong>
                <p className="hint-text">
                  Every Q&amp;A pair and knowledge chunk you save is semantically scored against incoming
                  prompts and injected straight into JARVIS&apos;s system context—improving accuracy,
                  structure, and tone across GPT, Claude, Gemini, DeepSeek, and JARVIS Core immediately.
                </p>
              </div>
              <div className="provider-card">
                <strong>2. Inline Reply Refinement</strong>
                <p className="hint-text">
                  Whenever JARVIS gives a weak or incomplete reply, hover the message and click the{" "}
                  <strong>Train</strong> icon, rewrite the ideal answer, and save. Next time you ask a
                  similar question, JARVIS uses your trained standard.
                </p>
              </div>
              <div className="provider-card">
                <strong>3. Fine-Tune Custom Model Weights (.jsonl Export)</strong>
                <p className="hint-text">
                  Once you curate 20–50+ high-quality Q&amp;A examples, export them as standard{" "}
                  <code>.jsonl</code> chat-completion records ready for OpenAI, Gemini, or LoRA
                  (Unsloth / Ollama) fine-tuning.
                </p>
                <div>
                  <button type="button" className="pill-ghost" onClick={onExportJsonl}>
                    <Download size={14} /> Export Training Dataset (.jsonl)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-foot">
          <span className="save-notice">{notice}</span>
          <div className="foot-btns">
            <button type="button" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
