# VYOM AI — Intelligence Without Limits

**Indian roots. Global intelligence. Limitless possibilities.**

Repository: https://github.com/j4y25/vyom-ai

VYOM AI is an original, multilingual hybrid AI platform built with **Next.js 15, React 19, TypeScript, Three.js, GSAP (`ScrollTrigger`), Web Audio/Speech APIs, Sarvam AI, Ollama, and MongoDB (with Upstash Redis & Local Vault persistence)**.

---

## Core Capabilities

- **Original Obsidian Identity (`app/globals.css`, `components/VyomLogo.tsx`, `public/brand/*`)**: Minimal dark obsidian (`#08090B`), elevated graphite (`#17191E`), metallic titanium (`#343841`), chrome (`#C4C8D0`), and pearl (`#F5F5F7`) visual system using **Space Grotesk**, **Geist**, and **JetBrains Mono**.
- **Interactive Liquid-Chrome VYOM Orb (`components/VyomOrb3D.tsx`)**: Procedural studio reflections and sculptural geometric displacement responding to **Idle**, **Listening** (real microphone RMS input), **Thinking**, **Speaking** (real audio amplitude), and **Error** states—with a lightweight CSS/SVG fallback when Reduced Motion is active.
- **GSAP Motion Choreography (`lib/motion.ts`)**: Staggered landing typography, `ScrollTrigger` feature reveals, magnetic primary CTAs, and workspace transitions respecting `prefers-reduced-motion` with deterministic context cleanup.
- **Sarvam AI Multilingual Suite (`lib/sarvam.ts`)**:
  - **Chat Completions**: `POST /v2/chat/completions` (`sarvam-105b`, `sarvam-105b-conversations`) with genuine SSE streaming and session affinity.
  - **VYOM Voice STT (Saaras `saaras:v4`)**: `POST /api/ai/speech-to-text` (`transcribe`, `translate`, `verbatim`, `translit`, `codemix`) supporting Gujarati (`gu-IN`), Hindi (`hi-IN`), English (`en-IN`), and verified Indian languages, with duration caps and editable pre-send transcripts.
  - **VYOM Voice TTS (Bulbul `bulbul:v3` & `bulbul:v4-flash`)**: `POST /api/ai/text-to-speech` on-demand playback (Play / Pause / Resume / Stop) — auto-speak stays **OFF by default** to protect credits.
  - **VYOM Translate (`mayura:v1` & `sarvam-translate:v1`)**: `POST /api/ai/translate` with prominent English / Gujarati / Hindi selection, style modes, swap, copy, and optional audio playback.
- **VYOM Intelligence Document Engine (`lib/documents.ts`, `/api/documents`)**: Local server-memory extraction for `.pdf`, `.txt`, `.md`, `.csv`, `.json`, and code files (4 MB limit) wrapped in untrusted-data security delimiters with zero unconsented file retention.
- **Zero-Budget Protection (`lib/budget.ts`, `/api/ai/usage`)**:
  - `SARVAM_ENABLED=false` by default until explicitly enabled alongside `SARVAM_API_KEY` on the server.
  - Hard daily, monthly, global, input-character, output-token, audio-duration, and concurrency caps (`AI_BUDGET_SAFE_MODE=true`).
  - Per-provider kill switches and explicit distinction between local estimated spend vs live provider dashboard balance.
- **Hybrid Intelligence Router (`lib/providers.ts`)**: Automatic Indic routing, Manual engine selection, Local-Only mode (Ollama + VYOM Core), and Budget-Safe mode with transparent model/provider attribution on every response.

---

## Quick Setup

1. Copy `.env.example` to `.env.local` and configure values as needed:
   ```bash
   cp .env.example .env.local
   ```
2. Keep zero-budget protection active (`AI_BUDGET_SAFE_MODE=true`, `SARVAM_ENABLED=false`) until you add a server `SARVAM_API_KEY` and verify your credits at [dashboard.sarvam.ai](https://dashboard.sarvam.ai/).
3. Install dependencies and start locally:
   ```bash
   npm install
   npm run dev        # http://localhost:3000
   ```
4. Verification commands:
   ```bash
   npm test           # Unit & integration logic tests
   npx tsc --noEmit   # Strict TypeScript check
   npm run build      # Production Next.js build
   ```

---

## Architecture & API Endpoints

| Endpoint | Purpose |
|---|---|
| `GET /api/ai/providers` | Configured providers, verified Sarvam languages/speakers, and budget caps |
| `POST /api/ai/chat` (and `/api/chat`) | Hybrid routed streaming chat completion (`vyom/core`, `sarvam/*`, `ollama/*`, configured backends) |
| `POST /api/ai/speech-to-text` | Validated audio recognition via Sarvam Saaras (or optional configured Whisper fallback) |
| `POST /api/ai/text-to-speech` | On-demand Sarvam Bulbul synthesis returning base64 audio |
| `POST /api/ai/translate` | Sarvam Mayura / Sarvam-Translate endpoint across verified Indian languages |
| `GET /api/ai/usage` | Local recorded request/token/audio counters and estimated INR ledger |
| `POST /api/documents` | Ephemeral local PDF and text document extraction (4 MB cap) |
| `GET/POST/PATCH/DELETE /api/conversations` | Backward-compatible Space history persistence, feedback, and wipe controls |

---

## Known Limitations & Configuration Notes

- **Live Sarvam AI Calls**: Require `SARVAM_API_KEY` and `SARVAM_ENABLED=true` on the backend; without them, VYOM runs strictly in zero-cost mode (`VYOM Core`, local `Ollama`, browser Web Speech, and local document extraction) and clearly reports disabled cloud status without calling Sarvam APIs.
- **PDF Extraction**: `lib/documents.ts` extracts embedded/Flate-compressed PDF text locally in memory; scanned image-only PDFs without an embedded text layer require external OCR.
- **Live Balance Verification**: VYOM calculates estimated spend using documented pricing rates locally; always verify actual remaining balance directly on `dashboard.sarvam.ai`.
