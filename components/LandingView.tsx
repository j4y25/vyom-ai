"use client";
import { useEffect, useRef } from "react";
import {
  ArrowRight,
  Cpu,
  FileText,
  FolderKanban,
  Globe,
  Languages,
  Mic,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { VyomLogo } from "./VyomLogo";
import { VyomOrb3D } from "./VyomOrb3D";
import { animateLandingEntrance, attachMagneticEffect } from "@/lib/motion";

export function LandingView({
  onEnterWorkspace,
  onOpenAuth,
  loading = false,
  error = "",
  isAuthenticated = false,
}: {
  onEnterWorkspace: () => void;
  onOpenAuth: (mode: "login" | "register") => void;
  loading?: boolean;
  error?: string;
  isAuthenticated?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const primaryCtaRef = useRef<HTMLButtonElement>(null);
  const finalCtaRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const cleanGsap = animateLandingEntrance(rootRef.current, false);
    const cleanMag1 = attachMagneticEffect(primaryCtaRef.current, false);
    const cleanMag2 = attachMagneticEffect(finalCtaRef.current, false);
    return () => {
      cleanGsap();
      cleanMag1();
      cleanMag2();
    };
  }, []);

  return (
    <div ref={rootRef} className="vyom-landing">
      <div className="obsidian-radial-bg" aria-hidden="true" />

      {/* Minimal Obsidian Navbar */}
      <header className="landing-navbar">
        <a href="#top" className="landing-brand gsap-nav-item" aria-label="VYOM AI Home">
          <VyomLogo size={26} variant="silver" withWordmark />
        </a>

        <nav className="landing-nav-links" aria-label="Primary Navigation">
          <a href="#intelligence" className="gsap-nav-item">
            Intelligence
          </a>
          <a href="#voice" className="gsap-nav-item">
            Voice
          </a>
          <a href="#features" className="gsap-nav-item">
            Features
          </a>
          <a href="#about" className="gsap-nav-item">
            About
          </a>
        </nav>

        <div className="landing-nav-actions gsap-nav-item">
          {!isAuthenticated && (
            <button
              type="button"
              className="btn-obsidian-ghost"
              onClick={() => onOpenAuth("login")}
            >
              Sign In
            </button>
          )}
          <button
            type="button"
            className="btn-pearl"
            onClick={onEnterWorkspace}
            disabled={loading}
          >
            <span>{isAuthenticated ? "Return to Workspace" : "Experience VYOM"}</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="landing-hero">
        <div className="hero-editorial">
          <div className="hero-eyebrow gsap-hero-stagger">
            <span>VYOM AI</span>
            <span className="eyebrow-sep" />
            <span>Indian Roots · Global Intelligence</span>
          </div>

          <h1 className="hero-display gsap-hero-stagger">
            INTELLIGENCE WITHOUT LIMITS.
          </h1>

          <p className="hero-subtitle gsap-hero-stagger">
            One intelligence. Every language. Endless possibilities.
          </p>

          <div className="hero-cta-group gsap-hero-stagger">
            <button
              ref={primaryCtaRef}
              type="button"
              className="btn-pearl btn-lg"
              onClick={onEnterWorkspace}
              disabled={loading}
            >
              <span>{loading ? "Entering..." : "Experience VYOM"}</span>
              <ArrowRight size={15} />
            </button>
            <a href="#intelligence" className="btn-obsidian-outline btn-lg">
              Explore Intelligence
            </a>
          </div>
          {error && (
            <p className="landing-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="hero-orb-showcase gsap-hero-orb">
          <div className="orb-pedestal">
            <VyomOrb3D state={loading ? "thinking" : "idle"} size="lg" />
          </div>
          <span className="orb-caption">VYOM LIQUID-CHROME CORE</span>
        </div>
      </section>

      {/* Philosophy & Architecture Band */}
      <section id="intelligence" className="landing-section">
        <div className="section-header gsap-reveal-card">
          <span className="section-kicker">VYOM INTELLIGENCE</span>
          <h2>Engineered for clarity, speed, and Indian-language fluency.</h2>
          <p>
            Named from the Sanskrit word for infinite sky and cosmos, VYOM pairs obsidian interface
            precision with hybrid model routing across local tools, Ollama, Sarvam AI, and
            open-access models.
          </p>
        </div>

        <div id="voice" className="capabilities-bento">
          <article className="bento-card gsap-reveal-card">
            <div className="bento-icon">
              <Sparkles size={18} />
            </div>
            <h3>VYOM Chat</h3>
            <p>
              Clean editorial reasoning with structured Markdown, syntax-highlighted code blocks,
              custom training examples, and responsive generation cancellation.
            </p>
          </article>

          <article className="bento-card gsap-reveal-card">
            <div className="bento-icon">
              <Mic size={18} />
            </div>
            <h3>VYOM Voice</h3>
            <p>
              Natural voice interaction driven by live microphone FFT analysis, wake word detection,
              and optional Sarvam Saaras STT &amp; Bulbul TTS for regional speech.
            </p>
          </article>

          <article className="bento-card gsap-reveal-card">
            <div className="bento-icon">
              <Languages size={18} />
            </div>
            <h3>VYOM Translate</h3>
            <p>
              Focused multilingual translation mode spotlighting English, Gujarati, Hindi, and
              supported Indian languages with tone selection and instant audio playback.
            </p>
          </article>

          <article className="bento-card gsap-reveal-card">
            <div className="bento-icon">
              <FileText size={18} />
            </div>
            <h3>VYOM Intelligence</h3>
            <p>
              Local server-side text extraction for PDFs, Markdown, CSV, JSON, and code files
              without storing raw documents unnecessarily or allowing prompt overrides.
            </p>
          </article>

          <article className="bento-card gsap-reveal-card">
            <div className="bento-icon">
              <Cpu size={18} />
            </div>
            <h3>Hybrid Intelligence Engine</h3>
            <p>
              Choose manual model control, local-only zero-cost mode, or budget-safe automatic
              routing with strict daily, monthly, and audio caps.
            </p>
          </article>

          <article className="bento-card gsap-reveal-card">
            <div className="bento-icon">
              <FolderKanban size={18} />
            </div>
            <h3>Personalised Spaces</h3>
            <p>
              Keep conversations organized across persistent Spaces with instant search, pinning,
              Markdown export, and per-user data controls.
            </p>
          </article>
        </div>
      </section>

      {/* Multilingual & Zero-Budget Integrity Section */}
      <section id="features" className="landing-section">
        <div className="about-grid" id="about">
          <div className="about-card gsap-reveal-card">
            <div className="bento-icon">
              <Globe size={18} />
            </div>
            <h3>Genuine Provider Transparency</h3>
            <p>
              Every reply attributes the actual engine that generated it — whether VYOM Core,
              Ollama, Sarvam AI (`sarvam-105b`), or another configured provider. No disguised models.
            </p>
          </div>
          <div className="about-card gsap-reveal-card">
            <div className="bento-icon">
              <ShieldCheck size={18} />
            </div>
            <h3>Zero-Budget Cloud Guardrails</h3>
            <p>
              Built for strict ₹0 development safety: cloud APIs default to off until configured,
              authenticated routes enforce daily/monthly caps, and TTS stays manual by default.
            </p>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="landing-final-cta gsap-reveal-card">
        <h2>YOUR CURIOSITY. UNLIMITED.</h2>
        <p>Start a Space in Obsidian workspace mode or calibrate your language and budget rules.</p>
        <button
          ref={finalCtaRef}
          type="button"
          className="btn-pearl btn-lg"
          onClick={onEnterWorkspace}
          disabled={loading}
        >
          <span>{isAuthenticated ? "Open VYOM Workspace" : "Start Exploring"}</span>
          <ArrowRight size={15} />
        </button>
      </section>

      <footer className="landing-footer">
        <VyomLogo size={20} variant="mono" withWordmark />
        <span>VYOM AI · Multilingual Hybrid Intelligence Platform</span>
      </footer>
    </div>
  );
}
