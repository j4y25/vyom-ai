"use client";
import { useState } from "react";
import { X } from "lucide-react";
import { LandingView } from "./LandingView";
import { VyomLogo } from "./VyomLogo";

export function AuthGate({ onSuccess }: { onSuccess: () => Promise<void> }) {
  const [authPanel, setAuthPanel] = useState<"closed" | "login" | "register">("closed");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submitAuth(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const mode = authPanel === "register" ? "register" : "login";
      const form = Object.fromEntries(new FormData(e.currentTarget));
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, mode }),
      });
      if (res.ok) {
        await onSuccess();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  async function launchWorkspaceSession() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "demo" }),
      });
      if (res.ok) {
        await onSuccess();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Could not launch workspace.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <LandingView
        onEnterWorkspace={() => void launchWorkspaceSession()}
        onOpenAuth={(mode) => {
          setError("");
          setAuthPanel(mode);
        }}
        loading={loading}
        error={authPanel === "closed" ? error : ""}
      />

      {authPanel !== "closed" && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Account Access">
          <div className="auth-modal">
            <div className="auth-modal-head">
              <div style={{ display: "grid", gap: 6 }}>
                <VyomLogo size={24} variant="silver" withWordmark />
                <h2>{authPanel === "login" ? "Welcome back to VYOM" : "Create your VYOM account"}</h2>
                <p className="hint-text">Personal Spaces, preferences &amp; budget controls</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setAuthPanel("closed")}
                aria-label="Close dialog"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={submitAuth} className="gate-form">
              {authPanel === "register" && (
                <input name="name" type="text" placeholder="Your name" aria-label="Name" />
              )}
              <input name="email" type="email" placeholder="Email" aria-label="Email" required />
              <input
                name="password"
                type="password"
                placeholder="Password (8+ characters)"
                aria-label="Password"
                minLength={8}
                required
              />
              <button type="submit" className="primary" disabled={loading}>
                {loading
                  ? "Authenticating..."
                  : authPanel === "login"
                  ? "Sign in"
                  : "Create account"}
              </button>
              <button
                type="button"
                className="btn-obsidian-outline"
                onClick={() => {
                  setError("");
                  setAuthPanel((p) => (p === "login" ? "register" : "login"));
                }}
              >
                {authPanel === "login"
                  ? "Need an account? Sign up"
                  : "Already registered? Sign in"}
              </button>
              {error && <p role="alert">{error}</p>}
            </form>
          </div>
        </div>
      )}
    </>
  );
}
