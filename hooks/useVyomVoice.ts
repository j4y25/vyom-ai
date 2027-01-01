"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { stripWakeWord } from "@/lib/commands";
import type { VoiceSettings } from "@/lib/types";

type SpeechRecInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecCtor = new () => SpeechRecInstance;

export type VoiceMode = "off" | "wake" | "listening";
export type PlaybackState = "idle" | "playing" | "paused";

export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " Code snippet below. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>]+/g, " ")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2200);
}

export function useVyomVoice({
  settings,
  onTranscript,
  onWakeOnly,
  maxAudioSeconds = 30,
}: {
  settings: VoiceSettings;
  onTranscript: (text: string, opts?: { detectedLanguage?: string; provider?: string }) => void;
  onWakeOnly?: () => void;
  maxAudioSeconds?: number;
}) {
  const [voiceMode, setVoiceMode] = useState<VoiceMode>("off");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [playbackState, setPlaybackState] = useState<PlaybackState>("idle");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [spectrum, setSpectrum] = useState<number[]>(() => Array(16).fill(0.06));
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [recordingSarvam, setRecordingSarvam] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [processingAudio, setProcessingAudio] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;
  const onWakeOnlyRef = useRef(onWakeOnly);
  onWakeOnlyRef.current = onWakeOnly;

  const modeRef = useRef<VoiceMode>("off");
  const speakingRef = useRef(false);
  const recRef = useRef<SpeechRecInstance | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRafRef = useRef<number>(0);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recCancelledRef = useRef(false);
  const audioChunksRef = useRef<Blob[]>([]);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const playbackRafRef = useRef<number>(0);
  const wakeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastWakeAckRef = useRef<number>(0);
  const speakRef = useRef<(rawText: string, force?: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    setMicSupported(Boolean(navigator.mediaDevices?.getUserMedia));

    const loadVoices = () => {
      if (!("speechSynthesis" in window)) return;
      const list = window.speechSynthesis.getVoices();
      if (list.length) setVoices(list);
    };
    loadVoices();
    if ("speechSynthesis" in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    return () => {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  const getAudioContext = useCallback(() => {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const playTone = useCallback(
    (kind: "wake" | "confirm" | "timer" | "error") => {
      try {
        const ctx = getAudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const note = (freq: number, start: number, dur: number, vol = 0.06) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + start);
          gain.gain.setValueAtTime(0.001, now + start);
          gain.gain.exponentialRampToValueAtTime(vol, now + start + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + start);
          osc.stop(now + start + dur + 0.02);
        };
        if (kind === "wake") {
          note(523.25, 0, 0.09);
          note(783.99, 0.08, 0.14);
        } else if (kind === "confirm") {
          note(659.25, 0, 0.08, 0.05);
          note(987.77, 0.06, 0.11, 0.05);
        } else if (kind === "timer") {
          note(880, 0, 0.16, 0.1);
          note(1046.5, 0.2, 0.16, 0.1);
          note(880, 0.4, 0.22, 0.1);
        } else {
          note(240, 0, 0.16, 0.07);
        }
      } catch {
        /* audio restricted */
      }
    },
    [getAudioContext]
  );

  const stopMicAnalyser = useCallback(() => {
    cancelAnimationFrame(analyserRafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (!speakingRef.current) {
      setAudioLevel(0);
      setSpectrum(Array(16).fill(0.06));
    }
  }, []);

  const attachStreamAnalyser = useCallback(
    (stream: MediaStream) => {
      try {
        const ctx = getAudioContext();
        if (!ctx) return;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);
        const bins = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (!streamRef.current) return;
          analyser.getByteFrequencyData(bins);
          let sum = 0;
          const bars: number[] = [];
          for (let i = 0; i < 16; i++) {
            const v = (bins[i] ?? 0) / 255;
            sum += v;
            bars.push(Math.max(0.06, Math.min(1, v * 1.35)));
          }
          if (!speakingRef.current) {
            setAudioLevel(Math.min(1, (sum / 16) * 1.8));
            setSpectrum(bars);
          }
          analyserRafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        /* ignore analyser failure */
      }
    },
    [getAudioContext]
  );

  const startMicAnalyser = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || streamRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      attachStreamAnalyser(stream);
    } catch {
      /* do not simulate mic input when hardware access is absent */
    }
  }, [attachStreamAnalyser]);

  const stopSpeaking = useCallback(() => {
    speakingRef.current = false;
    setIsSpeaking(false);
    setPlaybackState("idle");
    cancelAnimationFrame(playbackRafRef.current);

    if (htmlAudioRef.current) {
      htmlAudioRef.current.pause();
      htmlAudioRef.current.currentTime = 0;
      htmlAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (!streamRef.current) {
      setAudioLevel(0);
      setSpectrum(Array(16).fill(0.06));
    }
  }, []);

  const pauseSpeaking = useCallback(() => {
    if (htmlAudioRef.current && !htmlAudioRef.current.paused) {
      htmlAudioRef.current.pause();
      setPlaybackState("paused");
      setIsSpeaking(false);
      setAudioLevel(0);
      return;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window && window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setPlaybackState("paused");
      setIsSpeaking(false);
      setAudioLevel(0);
    }
  }, []);

  const resumeSpeaking = useCallback(() => {
    if (htmlAudioRef.current && htmlAudioRef.current.paused) {
      void htmlAudioRef.current.play();
      setPlaybackState("playing");
      setIsSpeaking(true);
      return;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setPlaybackState("playing");
      setIsSpeaking(true);
    }
  }, []);

  const stopRecognition = useCallback(() => {
    if (wakeDebounceRef.current) {
      clearTimeout(wakeDebounceRef.current);
      wakeDebounceRef.current = null;
    }
    modeRef.current = "off";
    setVoiceMode("off");
    setInterimTranscript("");
    try {
      recRef.current?.abort();
    } catch {
      /* ignore */
    }
    recRef.current = null;
    stopMicAnalyser();
  }, [stopMicAnalyser]);

  const launchRecognition = useCallback(
    (targetMode: "wake" | "listening") => {
      if (speakingRef.current) stopSpeaking();
      const win = window as unknown as {
        SpeechRecognition?: SpeechRecCtor;
        webkitSpeechRecognition?: SpeechRecCtor;
      };
      const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!Ctor) {
        setVoiceError("Web Speech API isn't supported here. Use the Cloud Record button instead.");
        return;
      }

      try {
        recRef.current?.abort();
      } catch {
        /* ignore */
      }

      setVoiceError("");
      modeRef.current = targetMode;
      setVoiceMode(targetMode);
      void startMicAnalyser();

      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = settingsRef.current.preferredLanguage || "en-IN";

      const triggerWakeAck = () => {
        if (Date.now() - lastWakeAckRef.current < 2200) return;
        lastWakeAckRef.current = Date.now();
        playTone("wake");
        modeRef.current = "listening";
        setVoiceMode("listening");
        setInterimTranscript("Yes, I'm listening...");
        onWakeOnlyRef.current?.();
      };

      rec.onresult = (ev) => {
        // Prevent assistant from ingesting its own TTS output
        if (speakingRef.current) return;
        let interim = "";
        let finalSeg = "";
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const item = ev.results[i];
          const text = item[0]?.transcript ?? "";
          if (item.isFinal) finalSeg += text + " ";
          else interim += text;
        }
        const cleanInterim = interim.trim();
        setInterimTranscript(cleanInterim);

        if (wakeDebounceRef.current) {
          clearTimeout(wakeDebounceRef.current);
          wakeDebounceRef.current = null;
        }

        const cleanFinal = finalSeg.trim();
        if (!cleanFinal) {
          if (cleanInterim && modeRef.current === "wake") {
            const pInt = stripWakeWord(cleanInterim);
            if (pInt.woken && pInt.bareWakeOnly) {
              wakeDebounceRef.current = setTimeout(() => {
                if (modeRef.current === "wake" && !speakingRef.current) {
                  triggerWakeAck();
                }
              }, 700);
            }
          }
          return;
        }

        if (modeRef.current === "wake") {
          const parsed = stripWakeWord(cleanFinal);
          if (!parsed.woken) return;
          if (parsed.bareWakeOnly) {
            triggerWakeAck();
            return;
          }
          playTone("confirm");
          setInterimTranscript("");
          onTranscriptRef.current(parsed.command, { provider: "Web Speech" });
          return;
        }

        if (modeRef.current === "listening") {
          const parsed = stripWakeWord(cleanFinal);
          if (parsed.woken && parsed.bareWakeOnly) {
            triggerWakeAck();
            return;
          }
          const payload = parsed.woken ? parsed.command : cleanFinal;
          if (!payload) return;
          playTone("confirm");
          setInterimTranscript("");
          if (!settingsRef.current.continuousMode && !settingsRef.current.wakeWordEnabled) {
            stopRecognition();
          } else if (settingsRef.current.wakeWordEnabled && !settingsRef.current.continuousMode) {
            modeRef.current = "wake";
            setVoiceMode("wake");
          }
          onTranscriptRef.current(payload, { provider: "Web Speech" });
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === "aborted" || ev.error === "no-speech") return;
        if (ev.error === "network" && targetMode === "wake") {
          stopRecognition();
          return;
        }
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          if (targetMode === "listening") {
            setVoiceError("Microphone permission denied. Allow microphone access in your browser.");
          }
          stopRecognition();
        } else {
          setVoiceError(
            ev.error === "network"
              ? "Browser speech service unreachable. Use Cloud Record instead."
              : `Voice recognition notice: ${ev.error}`
          );
          if (ev.error === "network") stopRecognition();
        }
      };

      rec.onend = () => {
        if (modeRef.current !== "off" && !speakingRef.current) {
          setTimeout(() => {
            if (modeRef.current !== "off" && !speakingRef.current) {
              try {
                rec.start();
              } catch {
                /* ignore restart race */
              }
            }
          }, 180);
        }
      };

      recRef.current = rec;
      try {
        rec.start();
      } catch (e) {
        setVoiceError(e instanceof Error ? e.message : "Could not start microphone");
        stopRecognition();
      }
    },
    [playTone, startMicAnalyser, stopRecognition, stopSpeaking]
  );

  const speakBrowser = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      const prefLang = settingsRef.current.preferredLanguage || "en-IN";
      const allVoices = window.speechSynthesis.getVoices();
      const chosen =
        allVoices.find((v) => v.name === settingsRef.current.voiceName) ||
        allVoices.find((v) => v.lang.toLowerCase() === prefLang.toLowerCase()) ||
        allVoices.find((v) => v.lang.startsWith(prefLang.split("-")[0])) ||
        allVoices.find((v) => v.lang.startsWith("en"));
      if (chosen) utt.voice = chosen;
      utt.lang = prefLang;
      utt.rate = settingsRef.current.rate || 1.05;
      utt.pitch = settingsRef.current.pitch || 1.0;

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        speakingRef.current = false;
        setIsSpeaking(false);
        setPlaybackState("idle");
        if (!streamRef.current) {
          setAudioLevel(0);
          setSpectrum(Array(16).fill(0.06));
        }
        if (settingsRef.current.continuousMode && modeRef.current === "off") {
          launchRecognition("listening");
        } else if (modeRef.current !== "off" && recRef.current) {
          try {
            recRef.current.start();
          } catch {
            /* already active */
          }
        }
      };

      const safetyTimer = setTimeout(finish, Math.min(25000, Math.max(3000, text.length * 95)));

      utt.onstart = () => {
        speakingRef.current = true;
        setIsSpeaking(true);
        setPlaybackState("playing");
        setAudioLevel(0.28);
      };

      // Real SpeechSynthesis word/boundary cadence (no ungrounded loop)
      utt.onboundary = () => {
        if (!speakingRef.current) return;
        setAudioLevel(0.45);
        setTimeout(() => {
          if (speakingRef.current) setAudioLevel(0.22);
        }, 120);
      };

      utt.onend = finish;
      utt.onerror = finish;

      speakingRef.current = true;
      setIsSpeaking(true);
      setPlaybackState("playing");
      window.speechSynthesis.speak(utt);
    },
    [launchRecognition]
  );

  const speak = useCallback(
    async (rawText: string, force = false) => {
      if (!force && !settingsRef.current.autoSpeak) return;
      const text = cleanTextForSpeech(rawText);
      if (!text) return;

      // Pause active speech recognition so VYOM does not listen to itself
      if (recRef.current) {
        try {
          recRef.current.abort();
        } catch {
          /* ignore */
        }
      }

      if (settingsRef.current.ttsEngine === "sarvam") {
        try {
          stopSpeaking();
          setVoiceError("");
          const res = await fetch("/api/ai/text-to-speech", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              text,
              languageCode: settingsRef.current.preferredLanguage || "en-IN",
              speaker: settingsRef.current.sarvamSpeaker || "shubh",
              pace: settingsRef.current.rate || 1.0,
            }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            audioBase64?: string;
            mimeType?: string;
            error?: string;
          };
          if (!res.ok || !data.audioBase64) {
            throw new Error(data.error || "Sarvam TTS unavailable; falling back to browser voice.");
          }

          const src = `data:${data.mimeType || "audio/mpeg"};base64,${data.audioBase64}`;
          const audio = new Audio(src);
          htmlAudioRef.current = audio;

          const ctx = getAudioContext();
          let analyser: AnalyserNode | null = null;
          if (ctx) {
            const mediaSrc = ctx.createMediaElementSource(audio);
            analyser = ctx.createAnalyser();
            analyser.fftSize = 64;
            mediaSrc.connect(analyser);
            analyser.connect(ctx.destination);
          }

          const bins = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
          const driveMeter = () => {
            if (!htmlAudioRef.current || htmlAudioRef.current.paused || !analyser || !bins) return;
            analyser.getByteFrequencyData(bins);
            let sum = 0;
            const bars: number[] = [];
            for (let i = 0; i < 16; i++) {
              const v = (bins[i] ?? 0) / 255;
              sum += v;
              bars.push(Math.max(0.06, Math.min(1, v * 1.45)));
            }
            setAudioLevel(Math.min(1, (sum / 16) * 2.1));
            setSpectrum(bars);
            playbackRafRef.current = requestAnimationFrame(driveMeter);
          };

          audio.onplay = () => {
            speakingRef.current = true;
            setIsSpeaking(true);
            setPlaybackState("playing");
            driveMeter();
          };
          audio.onended = () => {
            stopSpeaking();
            if (settingsRef.current.continuousMode && modeRef.current === "off") {
              launchRecognition("listening");
            }
          };
          audio.onerror = () => {
            stopSpeaking();
          };
          await audio.play();
          return;
        } catch (err) {
          setVoiceError(err instanceof Error ? err.message : "Sarvam TTS fell back to browser speech.");
          speakBrowser(text);
          return;
        }
      }

      speakBrowser(text);
    },
    [getAudioContext, launchRecognition, speakBrowser, stopSpeaking]
  );
  speakRef.current = speak;

  const toggleMic = useCallback(() => {
    if (speakingRef.current) stopSpeaking();
    if (modeRef.current === "listening") {
      if (settingsRef.current.wakeWordEnabled) {
        launchRecognition("wake");
      } else {
        stopRecognition();
      }
      return;
    }
    playTone("wake");
    launchRecognition("listening");
  }, [launchRecognition, playTone, stopRecognition, stopSpeaking]);

  const toggleWakeMode = useCallback(
    (enabled: boolean) => {
      if (enabled) {
        launchRecognition("wake");
      } else if (modeRef.current === "wake") {
        stopRecognition();
      }
    },
    [launchRecognition, stopRecognition]
  );

  const stopCloudRecording = useCallback((cancelOnly = false) => {
    recCancelledRef.current = cancelOnly;
    if (recTimerRef.current) {
      clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (mediaRecRef.current && mediaRecRef.current.state !== "inactive") {
      mediaRecRef.current.stop();
    }
    setRecordingSarvam(false);
    setRecordingSeconds(0);
    stopMicAnalyser();
  }, [stopMicAnalyser]);

  const toggleSarvamRecord = useCallback(
    async (sttMode: "transcribe" | "translate" | "codemix" = "transcribe") => {
      if (recordingSarvam) {
        stopCloudRecording(false);
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setVoiceError("Microphone recording is unavailable in this browser.");
        return;
      }
      if (speakingRef.current) stopSpeaking();

      try {
        setVoiceError("");
        recCancelledRef.current = false;
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        attachStreamAnalyser(stream);

        const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
        const mr = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);

        audioChunksRef.current = [];
        const startedAt = Date.now();
        mr.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        mr.onstop = async () => {
          stopMicAnalyser();
          if (recCancelledRef.current) {
            audioChunksRef.current = [];
            return;
          }
          const elapsedSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || "audio/webm" });
          if (blob.size === 0) return;

          setProcessingAudio(true);
          try {
            const form = new FormData();
            form.append("audio", blob, "vyom-voice.webm");
            form.append("filename", "vyom-voice.webm");
            form.append("durationSeconds", String(Math.min(maxAudioSeconds, elapsedSec)));
            form.append(
              "languageCode",
              settingsRef.current.autoDetectLanguage ? "unknown" : settingsRef.current.preferredLanguage || "en-IN"
            );
            form.append("mode", sttMode);

            const res = await fetch("/api/ai/speech-to-text", { method: "POST", body: form });
            const data = (await res.json().catch(() => ({}))) as {
              transcript?: string;
              detectedLanguage?: string;
              provider?: string;
              error?: string;
            };
            if (!res.ok) {
              setVoiceError(data.error ?? "Cloud speech recognition failed.");
              return;
            }
            if (data.transcript?.trim()) {
              playTone("confirm");
              onTranscriptRef.current(data.transcript.trim(), {
                detectedLanguage: data.detectedLanguage,
                provider: data.provider || "Sarvam Saaras",
              });
            }
          } finally {
            setProcessingAudio(false);
          }
        };

        mediaRecRef.current = mr;
        mr.start(250);
        playTone("wake");
        setRecordingSarvam(true);
        setRecordingSeconds(0);
        recTimerRef.current = setInterval(() => {
          const sec = Math.floor((Date.now() - startedAt) / 1000);
          setRecordingSeconds(sec);
          if (sec >= maxAudioSeconds) {
            stopCloudRecording(false);
          }
        }, 300);
      } catch (e) {
        setVoiceError(e instanceof Error ? e.message : "Could not record microphone audio.");
      }
    },
    [
      attachStreamAnalyser,
      maxAudioSeconds,
      playTone,
      recordingSarvam,
      stopCloudRecording,
      stopMicAnalyser,
      stopSpeaking,
    ]
  );

  useEffect(() => {
    return () => {
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      stopSpeaking();
      stopRecognition();
      audioCtxRef.current?.close().catch(() => {});
    };
  }, [stopRecognition, stopSpeaking]);

  return {
    voiceMode,
    isSpeaking,
    playbackState,
    interimTranscript,
    audioLevel,
    spectrum,
    voices,
    speechSupported,
    micSupported,
    voiceError,
    recordingSarvam,
    recordingSeconds,
    processingAudio,
    setVoiceError,
    toggleMic,
    toggleWakeMode,
    stopRecognition,
    speak,
    stopSpeaking,
    pauseSpeaking,
    resumeSpeaking,
    playTone,
    toggleSarvamRecord,
    cancelSarvamRecord: () => stopCloudRecording(true),
  };
}

export const useJarvisVoice = useVyomVoice;
