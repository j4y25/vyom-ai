"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  AudioLines,
  Box,
  Check,
  Copy,
  Download,
  Edit3,
  FileText,
  Globe,
  GraduationCap,
  Languages,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  PanelLeft,
  Paperclip,
  Pause,
  Pin,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { AuthGate } from "@/components/AuthGate";
import { CommandDrawer, type DrawerTab } from "@/components/CommandDrawer";
import { LandingView } from "@/components/LandingView";
import { MarkdownView } from "@/components/MarkdownView";
import { SettingsModal } from "@/components/SettingsModal";
import { ToolResultCard } from "@/components/ToolResultCard";
import { TrainingModal } from "@/components/TrainingModal";
import { TranslatePanel } from "@/components/TranslatePanel";
import { VyomLogo } from "@/components/VyomLogo";
import { VyomOrb3D, type CoreState } from "@/components/VyomOrb3D";
import { useVyomVoice } from "@/hooks/useVyomVoice";
import {
  clientMakeId,
  deleteLocalChat,
  deleteLocalTraining,
  loadLocalChats,
  loadLocalTraining,
  mergeConversationLists,
  mergeTrainingLists,
  patchLocalChat,
  upsertLocalChat,
  upsertLocalTraining,
} from "@/lib/client-store";
import {
  formatDuration,
  matchVoiceCommand,
  parseTimerDuration,
  stripWakeWord,
} from "@/lib/commands";
import { wrapUntrustedDocumentContext } from "@/lib/documents";
import {
  DEFAULT_FREE_MODELS,
  ensurePuterSession,
  fetchCuratedPuterModels,
  isPuterSignedIn,
  loadPuter,
  runPollinationsKeyless,
  runPuterAiTurn,
  type FreeModelOption,
} from "@/lib/free-ai";
import { animateWorkspaceMount } from "@/lib/motion";
import { formatProviderAttribution } from "@/lib/providers";
import { SARVAM_LANGUAGES } from "@/lib/sarvam";
import { chunkKnowledgeDoc, retrieveTrainingMatches, toFineTuneJsonl } from "@/lib/training";
import type {
  ClientAction,
  ConversationSummary,
  HudMode,
  MemoryItem,
  Msg,
  NoteItem,
  ResponseStyle,
  StreamChunk,
  TaskItem,
  TimerItem,
  ToolTrace,
  TrainingItem,
  UploadedDoc,
  UserProfile,
  UserSettingsPublic,
  VoiceSettings,
} from "@/lib/types";

const DEFAULT_VOICE: VoiceSettings = {
  autoSpeak: false,
  wakeWordEnabled: false,
  continuousMode: false,
  reviewBeforeSend: false,
  voiceName: "",
  rate: 1.05,
  pitch: 1.0,
  hudMode: "split",
  preferredLanguage: "en-IN",
  autoDetectLanguage: false,
  ttsEngine: "browser",
  sarvamSpeaker: "shubh",
  routingMode: "budget-safe",
  theme: "obsidian",
  reducedMotion: false,
  fontSize: "md",
  saveHistory: true,
  audioPrivacyConsent: false,
  disabledProviders: [],
};

const SUGGESTED_PROMPTS = [
  "Explain a difficult concept.",
  "Help me write better code.",
  "Teach me something new.",
  "Translate this into Gujarati.",
  "Analyse a document.",
  "Help me prepare for an interview.",
];

export default function Home() {
  const [authed, setAuthed] = useState<boolean>();
  const [showOverview, setShowOverview] = useState(false);
  const [workspaceMode, setWorkspaceMode] = useState<"chat" | "translate">("chat");

  const [user, setUser] = useState<UserProfile | null>(null);
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [puterModels, setPuterModels] = useState<FreeModelOption[]>([]);
  const [puterSignedIn, setPuterSignedIn] = useState(false);
  const [model, setModel] = useState("free/auto");
  const [settings, setSettings] = useState<UserSettingsPublic | null>(null);
  const [usage, setUsage] = useState({ used: 0, limit: 200 });
  const [dbInfo, setDbInfo] = useState({ engine: "local-vault", detail: "Initializing..." });

  const [id, setId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [statusBanner, setStatusBanner] = useState("");
  const [busy, setBusy] = useState(false);

  const [attachedDocs, setAttachedDocs] = useState<UploadedDoc[]>([]);
  const [useDocsInChat, setUseDocsInChat] = useState(true);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [trainingItems, setTrainingItems] = useState<TrainingItem[]>([]);
  const [timers, setTimers] = useState<TimerItem[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("commands");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [trainingOpen, setTrainingOpen] = useState(false);
  const [trainingDraft, setTrainingDraft] = useState<{ prompt: string; response: string } | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [editingTitleVal, setEditingTitleVal] = useState("");
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [hudMode, setHudMode] = useState<HudMode>("split");
  const [sttMode, setSttMode] = useState<"transcribe" | "translate" | "codemix">("transcribe");

  const shellRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wakeInitRef = useRef(false);

  const voiceSettings = settings?.voice ?? DEFAULT_VOICE;
  const sarvamEnabled = Boolean(settings?.budget?.sarvamEnabled);
  const maxAudioSeconds = settings?.budget?.maxAudioSeconds ?? 30;

  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-theme", voiceSettings.theme || "obsidian");
    html.setAttribute("data-font-size", voiceSettings.fontSize || "md");
    html.setAttribute("data-reduced-motion", voiceSettings.reducedMotion ? "true" : "false");
  }, [voiceSettings.fontSize, voiceSettings.reducedMotion, voiceSettings.theme]);

  useEffect(() => {
    if (!authed || showOverview) return;
    return animateWorkspaceMount(shellRef.current, Boolean(voiceSettings.reducedMotion));
  }, [authed, showOverview, voiceSettings.reducedMotion]);

  const refreshWorkspace = useCallback(
    async (userIdOverride?: string, isPersistentOverride?: boolean) => {
      const [wsRes, trRes] = await Promise.all([
        fetch("/api/workspace"),
        fetch("/api/training"),
      ]);
      if (wsRes.ok) {
        const d = (await wsRes.json()) as {
          notes: NoteItem[];
          tasks: TaskItem[];
          memories: MemoryItem[];
        };
        setNotes(d.notes ?? []);
        setTasks(d.tasks ?? []);
        setMemories(d.memories ?? []);
      }
      if (trRes.ok) {
        const td = (await trRes.json()) as { items?: TrainingItem[] };
        const uid = userIdOverride ?? user?._id;
        const persistent =
          isPersistentOverride ??
          (dbInfo.engine === "mongodb" || dbInfo.engine === "upstash-redis");
        setTrainingItems(
          uid ? mergeTrainingLists(td.items ?? [], loadLocalTraining(uid), persistent) : td.items ?? []
        );
      }
    },
    [dbInfo.engine, user?._id]
  );

  const commitTrainingItems = useCallback(
    (created: TrainingItem[]) => {
      if (created.length === 0) return;
      if (user?._id) {
        let nextList = loadLocalTraining(user._id);
        for (const item of created) nextList = upsertLocalTraining(user._id, item);
        setTrainingItems(nextList);
      } else {
        setTrainingItems((prev) => [...created, ...prev]);
      }
    },
    [user?._id]
  );

  const handleAddQa = useCallback(
    async (prompt: string, response: string, tags: string[]) => {
      const res = await fetch("/api/training", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "qa", prompt, response, tags }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Failed to save training pair");
      }
      const data = (await res.json()) as { items?: TrainingItem[] };
      commitTrainingItems(data.items ?? []);
    },
    [commitTrainingItems]
  );

  const handleAddDoc = useCallback(
    async (title: string, content: string, tags: string[]) => {
      const res = await fetch("/api/training", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "doc", title, content, tags }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Failed to ingest knowledge");
      }
      const data = (await res.json()) as { items?: TrainingItem[] };
      const now = new Date().toISOString();
      const created: TrainingItem[] =
        data.items && data.items.length > 0
          ? data.items
          : chunkKnowledgeDoc(title, content).map((c) => ({
              _id: clientMakeId(),
              userId: user?._id ?? "local",
              kind: "doc",
              prompt: c.prompt,
              response: c.response,
              tags,
              createdAt: now,
              updatedAt: now,
            }));
      commitTrainingItems(created);
    },
    [commitTrainingItems, user?._id]
  );

  const handleDeleteTraining = useCallback(
    async (targetId: string) => {
      await fetch(`/api/training?id=${encodeURIComponent(targetId)}`, { method: "DELETE" }).catch(
        () => {}
      );
      if (user?._id) {
        setTrainingItems(deleteLocalTraining(user._id, targetId));
      } else {
        setTrainingItems((prev) => prev.filter((item) => item._id !== targetId));
      }
    },
    [user?._id]
  );

  const handleExportJsonl = useCallback(() => {
    const jsonl = toFineTuneJsonl(
      trainingItems,
      "You are VYOM, an independent multilingual AI assistant."
    );
    const blob = new Blob([jsonl || ""], { type: "application/jsonl;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vyom-training-dataset.jsonl";
    a.click();
    URL.revokeObjectURL(url);
  }, [trainingItems]);

  const loadAll = useCallback(async () => {
    const r = await fetch("/api/conversations");
    if (r.status === 401) {
      setAuthed(false);
      return;
    }
    if (!r.ok) {
      setAuthed(false);
      setError("Could not load VYOM workspace session.");
      return;
    }
    const d = (await r.json()) as {
      items: ConversationSummary[];
      models: string[];
      settings: UserSettingsPublic;
      user: UserProfile;
      usage: { used: number; limit: number };
      db: { engine: string; detail: string };
    };
    const isPersistentDb = d.db?.engine === "mongodb" || d.db?.engine === "upstash-redis";
    const localChats = loadLocalChats(d.user._id);
    setAuthed(true);
    setItems(mergeConversationLists(d.items ?? [], localChats, isPersistentDb));
    setModels(d.models ?? []);
    setSettings(d.settings);
    setUser(d.user);
    setUsage(d.usage ?? { used: 0, limit: 200 });
    setDbInfo(d.db ?? { engine: "local-vault", detail: "" });
    setHudMode((prev) => d.settings?.voice?.hudMode ?? prev);
    setModel((cur) => {
      if (cur && cur !== "jarvis/neural-core") return cur;
      if (d.settings?.preferredModel) return d.settings.preferredModel;
      return "free/auto";
    });
    await refreshWorkspace(d.user._id, isPersistentDb);
  }, [refreshWorkspace]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!authed) return;
    let active = true;
    void (async () => {
      await loadPuter();
      if (!active) return;
      setPuterSignedIn(isPuterSignedIn());
      const live = await fetchCuratedPuterModels();
      if (active && live.length > 0) setPuterModels(live);
    })();
    return () => {
      active = false;
    };
  }, [authed]);

  const allModelOptions = useMemo<FreeModelOption[]>(() => {
    const serverOptions: FreeModelOption[] = models
      .filter((m) => m !== "vyom/core" && m !== "jarvis/neural-core")
      .map((mid) => {
        const attr = formatProviderAttribution(mid);
        return { id: mid, label: `${attr.providerName} · ${attr.modelLabel}`, provider: attr.providerName };
      });
    const base = puterModels.length
      ? [
          DEFAULT_FREE_MODELS[0],
          ...serverOptions,
          ...puterModels,
          ...DEFAULT_FREE_MODELS.filter((m) => !m.id.startsWith("puter/") && m.id !== "free/auto"),
        ]
      : [DEFAULT_FREE_MODELS[0], ...serverOptions, ...DEFAULT_FREE_MODELS.slice(1)];
    const seen = new Set<string>();
    return base.filter((opt) => {
      if (seen.has(opt.id)) return false;
      seen.add(opt.id);
      return true;
    });
  }, [models, puterModels]);

  const handleConnectPuter = useCallback(async () => {
    const ok = await ensurePuterSession(true);
    setPuterSignedIn(ok);
    if (ok) {
      const live = await fetchCuratedPuterModels();
      if (live.length > 0) setPuterModels(live);
    }
    return ok;
  }, []);

  useEffect(() => {
    const el = logRef.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 220) {
      el.scrollTop = el.scrollHeight;
    }
  }, [msgs]);

  const addTimer = useCallback((seconds: number, label: string) => {
    const item: TimerItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label,
      totalSeconds: seconds,
      remainingSeconds: seconds,
      endsAt: Date.now() + seconds * 1000,
      paused: false,
      completed: false,
    };
    setTimers((prev) => [item, ...prev]);
  }, []);

  const toggleTimer = useCallback((timerId: string) => {
    setTimers((prev) =>
      prev.map((t) => {
        if (t.id !== timerId || t.completed) return t;
        if (t.paused) {
          return { ...t, paused: false, endsAt: Date.now() + t.remainingSeconds * 1000 };
        }
        return {
          ...t,
          paused: true,
          remainingSeconds: Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000)),
        };
      })
    );
  }, []);

  const removeTimer = useCallback((timerId: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== timerId));
  }, []);

  const handleActionRef = useRef<(action: ClientAction) => void>(() => {});
  const handleCommandOrChatRef = useRef<(text: string, fromVoice?: boolean) => Promise<void>>(
    async () => {}
  );

  const onVoiceTranscript = useCallback(
    (transcript: string, meta?: { detectedLanguage?: string; provider?: string }) => {
      if (meta?.provider) {
        setStatusBanner(`Recognized via ${meta.provider}`);
      }
      if (voiceSettings.reviewBeforeSend || meta?.provider?.includes("Sarvam")) {
        setDraft((prev) => (prev ? `${prev} ${transcript}` : transcript));
        textareaRef.current?.focus();
        return;
      }
      void handleCommandOrChatRef.current(transcript, true);
    },
    [voiceSettings.reviewBeforeSend]
  );

  const onWakeOnly = useCallback(() => {
    setStatusBanner("Listening...");
  }, []);

  const voice = useVyomVoice({
    settings: voiceSettings,
    onTranscript: onVoiceTranscript,
    onWakeOnly,
    maxAudioSeconds,
  });

  useEffect(() => {
    if (timers.length === 0) return;
    const interval = setInterval(() => {
      let finishedLabel = "";
      setTimers((prev) =>
        prev.map((t) => {
          if (t.paused || t.completed) return t;
          const rem = Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000));
          if (rem === 0) {
            finishedLabel = t.label;
            return { ...t, remainingSeconds: 0, completed: true };
          }
          return { ...t, remainingSeconds: rem };
        })
      );
      if (finishedLabel) {
        voice.playTone("timer");
        void voice.speak(`Timer complete: ${finishedLabel}.`, false);
        setStatusBanner(`Timer complete: ${finishedLabel}`);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [timers.length, voice]);

  useEffect(() => {
    if (!authed || !settings || wakeInitRef.current) return;
    wakeInitRef.current = true;
    if (settings.voice.wakeWordEnabled && voice.speechSupported) {
      voice.toggleWakeMode(true);
    }
  }, [authed, settings, voice]);

  const saveSettingsPatch = useCallback(
    async (patch: {
      preferredModel?: string;
      responseStyle?: ResponseStyle;
      customInstructions?: string;
      voice?: Partial<VoiceSettings>;
      name?: string;
    }) => {
      if (patch.name) {
        await fetch("/api/auth", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: patch.name }),
        });
      }
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Could not save settings");
      const data = (await res.json()) as { settings: UserSettingsPublic; models: string[] };
      setSettings(data.settings);
      setModels(data.models);
      if (data.settings.voice.hudMode) setHudMode(data.settings.voice.hudMode);
      if (patch.preferredModel) setModel(patch.preferredModel);
      if (patch.voice && "wakeWordEnabled" in patch.voice) {
        voice.toggleWakeMode(Boolean(patch.voice.wakeWordEnabled));
      }
      await loadAll();
    },
    [loadAll, voice]
  );

  const openConvo = useCallback(
    async (next: string | null) => {
      if (busy) return;
      setWorkspaceMode("chat");
      setError("");
      setStatusBanner("");
      setId(next);
      setSidebarOpen(false);
      if (!next) {
        setMsgs([]);
        return;
      }
      const localMatch = user ? loadLocalChats(user._id).find((c) => c._id === next) : undefined;
      if (localMatch?.messages?.length) setMsgs(localMatch.messages);
      const r = await fetch(`/api/conversations?id=${next}`);
      if (!r.ok) {
        if (!localMatch) setError("Could not load Space.");
        return;
      }
      const data = (await r.json()) as { messages?: Msg[] };
      const serverMsgs = data.messages ?? [];
      if (!localMatch || serverMsgs.length >= localMatch.messages.length) {
        setMsgs(serverMsgs);
        if (user && serverMsgs.length > 0 && voiceSettings.saveHistory !== false) {
          upsertLocalChat(user._id, { _id: next, messages: serverMsgs });
        }
      }
    },
    [busy, user, voiceSettings.saveHistory]
  );

  const executeClientAction = useCallback(
    (action: ClientAction) => {
      const payload = action.payload ?? {};
      switch (action.type) {
        case "set_timer": {
          const seconds = Number(payload.seconds ?? 60);
          const label = String(payload.label ?? action.label ?? "VYOM Timer");
          addTimer(seconds, label);
          setDrawerTab("timers");
          setDrawerOpen(true);
          break;
        }
        case "open_url": {
          const url = String(payload.url ?? "");
          if (url) {
            const win = window.open(url, "_blank", "noopener,noreferrer");
            if (!win) setStatusBanner(`Ready to open ${action.label ?? url}.`);
          }
          break;
        }
        case "refresh_workspace":
          void refreshWorkspace();
          break;
        case "new_chat":
          void openConvo(null);
          break;
        case "open_settings":
          setSettingsOpen(true);
          break;
        case "toggle_hud": {
          const target = payload.mode as HudMode | undefined;
          setHudMode((cur) => target ?? (cur === "immersive" ? "split" : "immersive"));
          break;
        }
        default:
          break;
      }
    },
    [addTimer, openConvo, refreshWorkspace]
  );
  handleActionRef.current = executeClientAction;

  const handleAttachFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setUploadingDoc(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/documents", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as {
        document?: UploadedDoc;
        error?: string;
      };
      if (!res.ok || !data.document) {
        throw new Error(data.error || "Could not process attached file.");
      }
      setAttachedDocs((prev) => [data.document!, ...prev.filter((d) => d.name !== data.document!.name)].slice(0, 4));
      setUseDocsInChat(true);
      setStatusBanner(`Extracted ${data.document.name} locally (${data.document.charCount} chars)`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Document upload failed.");
    } finally {
      setUploadingDoc(false);
    }
  }, []);

  const sendPrompt = useCallback(
    async (contentInput: string, opts?: { trimToIndex?: number; fromVoice?: boolean }) => {
      const content = contentInput.trim();
      if (!content || !model || busy) return;

      if (content === "Analyse a document." && attachedDocs.length === 0) {
        fileInputRef.current?.click();
        setStatusBanner("Select a PDF, TXT, MD, CSV, JSON, or code file to inspect.");
        return;
      }

      voice.stopSpeaking();
      setWorkspaceMode("chat");
      setBusy(true);
      setError("");
      setStatusBanner("Processing...");
      setDraft("");

      const baseMsgs =
        typeof opts?.trimToIndex === "number" ? msgs.slice(0, opts.trimToIndex) : msgs;
      const convoId = id ?? clientMakeId();
      if (!id) setId(convoId);

      const activeDocs = useDocsInChat ? attachedDocs : [];
      const userMsg: Msg = {
        role: "user",
        content,
        language: voiceSettings.preferredLanguage,
        attachmentNames: activeDocs.length ? activeDocs.map((d) => d.name) : undefined,
        createdAt: new Date().toISOString(),
      };
      const withUser = [...baseMsgs, userMsg];
      setMsgs(withUser);
      if (user?._id && voiceSettings.saveHistory !== false) {
        upsertLocalChat(user._id, { _id: convoId, model, messages: withUser });
      }

      abortRef.current = new AbortController();
      let assistantText = "";
      const collectedTools: ToolTrace[] = [];
      const collectedActions: ClientAction[] = [];
      let usedModel = model;
      let usedProvider = formatProviderAttribution(model).providerName;
      let latencyMs: number | undefined;
      const startedAt = Date.now();

      const buildFinalMsgs = () => [
        ...withUser,
        {
          role: "assistant" as const,
          content: assistantText,
          model: usedModel,
          provider: usedProvider,
          language: voiceSettings.preferredLanguage,
          tools: collectedTools.length ? [...collectedTools] : undefined,
          actions: collectedActions.length ? [...collectedActions] : undefined,
          latencyMs,
        },
      ];

      const syncAssistant = () => setMsgs(buildFinalMsgs());

      const persistLocalAndServer = async (
        finalModel: string,
        finalProvider: string,
        finalText: string,
        sendToServer: boolean
      ) => {
        if (voiceSettings.saveHistory === false) return;
        const finalMsgs = [
          ...withUser,
          {
            role: "assistant" as const,
            content: finalText,
            model: finalModel,
            provider: finalProvider,
            language: voiceSettings.preferredLanguage,
            tools: collectedTools.length ? [...collectedTools] : undefined,
            actions: collectedActions.length ? [...collectedActions] : undefined,
            latencyMs: latencyMs ?? Date.now() - startedAt,
          },
        ];
        if (user?._id) {
          upsertLocalChat(user._id, { _id: convoId, model: finalModel, messages: finalMsgs });
        }
        if (sendToServer) {
          await fetch("/api/conversations", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              id: convoId,
              model: finalModel,
              provider: finalProvider,
              language: voiceSettings.preferredLanguage,
              attachmentNames: userMsg.attachmentNames,
              userContent: content,
              assistantContent: finalText,
              tools: collectedTools,
              actions: collectedActions,
              latencyMs: latencyMs ?? Date.now() - startedAt,
              trimToIndex: opts?.trimToIndex,
            }),
          }).catch(() => {});
        }
      };

      const persistClientTurn = async (
        finalModel: string,
        finalProvider: string,
        finalText: string
      ) => {
        await persistLocalAndServer(finalModel, finalProvider, finalText, true);
      };

      const runServerChat = async (serverModelId: string) => {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: convoId,
            model: serverModelId,
            content,
            preferredLanguage: voiceSettings.preferredLanguage,
            routingMode: voiceSettings.routingMode,
            documents: activeDocs.map((d) => ({ name: d.name, text: d.text })),
            trimToIndex: opts?.trimToIndex,
            clientHistory: baseMsgs.slice(-16).map((m) => ({ role: m.role, content: m.content })),
            clientTraining: trainingItems.slice(0, 80),
          }),
          signal: abortRef.current!.signal,
        });

        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          setMsgs(baseMsgs);
          setDraft(content);
          throw new Error(errData.error || "Request failed");
        }

        const headerConvoId = res.headers.get("x-conversation-id");
        if (headerConvoId) setId(headerConvoId);

        const reader = res.body!.getReader();
        const decoder = new TextDecoder();
        let lineBuf = "";

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          lineBuf += decoder.decode(value, { stream: true });
          const lines = lineBuf.split("\n");
          lineBuf = lines.pop() ?? "";
          for (const rawLine of lines) {
            if (!rawLine.trim()) continue;
            const chunk = JSON.parse(rawLine) as StreamChunk;
            if (chunk.type === "meta") {
              setId(chunk.conversationId);
              usedModel = chunk.model;
              usedProvider = chunk.provider || formatProviderAttribution(chunk.model).providerName;
            } else if (chunk.type === "status") {
              setStatusBanner(chunk.text);
            } else if (chunk.type === "tool") {
              collectedTools.push(chunk.tool);
              syncAssistant();
            } else if (chunk.type === "action") {
              collectedActions.push(chunk.action);
              handleActionRef.current(chunk.action);
            } else if (chunk.type === "text") {
              setStatusBanner("");
              assistantText += chunk.delta;
              syncAssistant();
            } else if (chunk.type === "done") {
              latencyMs = chunk.latencyMs;
              usedModel = chunk.model;
              usedProvider = chunk.provider || usedProvider;
              syncAssistant();
            } else if (chunk.type === "error") {
              setError(chunk.error);
            }
          }
        }
      };

      const docContextString = wrapUntrustedDocumentContext(
        activeDocs.map((d) => ({ name: d.name, text: d.text }))
      );

      try {
        const matchedToolCmd = matchVoiceCommand(content);
        const isFastServerTool =
          matchedToolCmd &&
          [
            "weather",
            "calculate",
            "add_note",
            "add_task",
            "complete_task",
            "remember",
            "search_wiki",
            "system_status",
            "time",
          ].includes(matchedToolCmd.kind);

        const directQaMatch = retrieveTrainingMatches(content, trainingItems, 1)[0];
        const hasDirectTrainedOverride = Boolean(
          directQaMatch &&
            directQaMatch.source === "user" &&
            directQaMatch.kind === "qa" &&
            directQaMatch.score >= 0.85
        );

        const isLocalOnly = voiceSettings.routingMode === "local-only";
        const prefersSarvam =
          sarvamEnabled &&
          (model.startsWith("sarvam/") ||
            (model === "free/auto" &&
              voiceSettings.preferredLanguage !== "en-IN"));

        if (isLocalOnly) {
          const localEngine = models.find((m) => m.startsWith("ollama/")) ?? "vyom/core";
          await runServerChat(localEngine);
          if (assistantText || collectedTools.length) {
            await persistLocalAndServer(usedModel, usedProvider, assistantText || "(Completed)", false);
          }
        } else if (
          hasDirectTrainedOverride ||
          isFastServerTool ||
          prefersSarvam ||
          model === "vyom/core" ||
          model === "jarvis/neural-core" ||
          models.includes(model)
        ) {
          await runServerChat(
            models.includes(model) && model !== "free/auto"
              ? model
              : prefersSarvam
              ? models.find((m) => m.startsWith("sarvam/")) ?? "vyom/core"
              : "vyom/core"
          );
          if (assistantText || collectedTools.length) {
            await persistLocalAndServer(usedModel, usedProvider, assistantText || "(Completed)", false);
          }
        } else if (model.startsWith("puter/")) {
          const targetName = model.slice("puter/".length);
          let authedPuter = isPuterSignedIn();
          if (!authedPuter && !opts?.fromVoice) {
            setStatusBanner("Connecting Open-Access Cloud...");
            authedPuter = await handleConnectPuter();
          }
          if (authedPuter) {
            setStatusBanner("");
            usedModel = model;
            usedProvider = formatProviderAttribution(model).providerName;
            await runPuterAiTurn({
              modelName: targetName,
              userName: user?.name || "Explorer",
              messages: withUser.slice(-20),
              responseStyle: settings?.responseStyle ?? "balanced",
              preferredLanguage: voiceSettings.preferredLanguage,
              customInstructions: settings?.customInstructions ?? "",
              memories,
              tasks,
              notes,
              trainingItems,
              documentContext: docContextString,
              signal: abortRef.current.signal,
              callbacks: {
                onStatus: (t) => setStatusBanner(t),
                onTool: (t) => {
                  collectedTools.push(t);
                  syncAssistant();
                },
                onAction: (a) => {
                  collectedActions.push(a);
                  handleActionRef.current(a);
                },
                onDelta: (d) => {
                  setStatusBanner("");
                  assistantText += d;
                  syncAssistant();
                },
              },
            });
            latencyMs = Date.now() - startedAt;
            syncAssistant();
            await persistClientTurn(model, usedProvider, assistantText || "(Completed)");
          } else {
            await runServerChat("vyom/core");
            if (assistantText || collectedTools.length) {
              await persistLocalAndServer(usedModel, usedProvider, assistantText || "(Completed)", false);
            }
          }
        } else if (model === "free/pollinations") {
          const pol = await runPollinationsKeyless({
            userName: user?.name || "Explorer",
            messages: withUser.slice(-6),
            responseStyle: settings?.responseStyle ?? "balanced",
            preferredLanguage: voiceSettings.preferredLanguage,
            customInstructions: settings?.customInstructions ?? "",
            memories,
            tasks,
            notes,
            trainingItems,
            documentContext: docContextString,
            signal: abortRef.current.signal,
          });
          if (pol.ok) {
            usedModel = "free/pollinations";
            usedProvider = "Pollinations";
            assistantText = pol.text;
            latencyMs = Date.now() - startedAt;
            syncAssistant();
            await persistClientTurn(usedModel, usedProvider, assistantText);
          } else {
            await runServerChat("vyom/core");
            if (assistantText || collectedTools.length) {
              await persistLocalAndServer(usedModel, usedProvider, assistantText || "(Completed)", false);
            }
          }
        } else if (isPuterSignedIn()) {
          const flagship =
            allModelOptions.find((m) => m.id.startsWith("puter/"))?.id ?? "puter/gpt-4o-mini";
          usedModel = flagship;
          usedProvider = formatProviderAttribution(flagship).providerName;
          await runPuterAiTurn({
            modelName: flagship.slice("puter/".length),
            userName: user?.name || "Explorer",
            messages: withUser.slice(-20),
            responseStyle: settings?.responseStyle ?? "balanced",
            preferredLanguage: voiceSettings.preferredLanguage,
            customInstructions: settings?.customInstructions ?? "",
            memories,
            tasks,
            notes,
            trainingItems,
            documentContext: docContextString,
            signal: abortRef.current.signal,
            callbacks: {
              onStatus: (t) => setStatusBanner(t),
              onTool: (t) => {
                collectedTools.push(t);
                syncAssistant();
              },
              onAction: (a) => {
                collectedActions.push(a);
                handleActionRef.current(a);
              },
              onDelta: (d) => {
                setStatusBanner("");
                assistantText += d;
                syncAssistant();
              },
            },
          });
          latencyMs = Date.now() - startedAt;
          syncAssistant();
          await persistClientTurn(usedModel, usedProvider, assistantText || "(Completed)");
        } else {
          await runServerChat("free/auto");
          if (assistantText || collectedTools.length) {
            await persistLocalAndServer(usedModel, usedProvider, assistantText || "(Completed)", false);
          }
        }

        // Speak automatically ONLY when user turned autoSpeak ON (never fires by default)
        if (assistantText && voiceSettings.autoSpeak) {
          void voice.speak(assistantText, false);
        }
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setError((e as Error).message || "The response was interrupted.");
        }
      } finally {
        setBusy(false);
        setStatusBanner("");
        void loadAll();
      }
    },
    [
      allModelOptions,
      attachedDocs,
      busy,
      handleConnectPuter,
      id,
      loadAll,
      memories,
      model,
      models,
      msgs,
      notes,
      sarvamEnabled,
      settings?.customInstructions,
      settings?.responseStyle,
      tasks,
      trainingItems,
      useDocsInChat,
      user?._id,
      user?.name,
      voice,
      voiceSettings.autoSpeak,
      voiceSettings.preferredLanguage,
      voiceSettings.routingMode,
      voiceSettings.saveHistory,
    ]
  );

  const handleCommandOrChat = useCallback(
    async (rawInput: string, fromVoice = false) => {
      const rawText = rawInput.trim();
      if (!rawText) return;

      const wakeParsed = stripWakeWord(rawText);
      const text = wakeParsed.woken && wakeParsed.command ? wakeParsed.command : rawText;

      const pushLocalTurn = (reply: string, tool?: ToolTrace, speakAlways = false) => {
        const convoId = id ?? clientMakeId();
        if (!id) setId(convoId);
        const now = new Date().toISOString();
        const userEntry: Msg = { role: "user", content: rawText, createdAt: now };
        const assistantEntry: Msg = {
          role: "assistant",
          content: reply,
          model: "vyom/voice-router",
          provider: "VYOM Voice",
          tools: tool ? [tool] : undefined,
          createdAt: now,
        };
        const updatedMsgs = [...msgs, userEntry, assistantEntry];
        setMsgs(updatedMsgs);
        if (user?._id && voiceSettings.saveHistory !== false) {
          upsertLocalChat(user._id, {
            _id: convoId,
            model: "vyom/voice-router",
            messages: updatedMsgs,
          });
        }
        if (voiceSettings.saveHistory !== false) {
          void fetch("/api/conversations", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              id: convoId,
              model: "vyom/voice-router",
              provider: "VYOM Voice",
              userContent: rawText,
              assistantContent: reply,
              tools: tool ? [tool] : undefined,
            }),
          })
            .then(() => loadAll())
            .catch(() => {});
        }
        if (speakAlways || voiceSettings.autoSpeak) void voice.speak(reply, speakAlways);
      };

      if (wakeParsed.woken && wakeParsed.bareWakeOnly) {
        if (!fromVoice) setDraft("");
        voice.playTone("wake");
        pushLocalTurn("Yes, I'm listening. What are we exploring today?", undefined, false);
        return;
      }

      const cmd = matchVoiceCommand(text);
      if (cmd) {
        if (!fromVoice) setDraft("");
        switch (cmd.kind) {
          case "new_chat":
            await openConvo(null);
            return;
          case "open_settings":
            setSettingsOpen(true);
            return;
          case "close_settings":
            setSettingsOpen(false);
            return;
          case "toggle_hud": {
            const next = cmd.mode ?? (hudMode === "immersive" ? "split" : "immersive");
            setHudMode(next);
            return;
          }
          case "open_drawer":
            if (cmd.tab) setDrawerTab(cmd.tab);
            setDrawerOpen(true);
            return;
          case "mute":
            voice.stopSpeaking();
            await saveSettingsPatch({ voice: { autoSpeak: false } });
            setStatusBanner("Speech output muted.");
            return;
          case "unmute":
            await saveSettingsPatch({ voice: { autoSpeak: true } });
            void voice.speak("Voice output enabled.", true);
            return;
          case "sleep":
            voice.stopRecognition();
            setStatusBanner("Microphone paused.");
            return;
          case "repeat_last": {
            const lastBot = [...msgs].reverse().find((m) => m.role === "assistant");
            if (lastBot) void voice.speak(lastBot.content, true);
            return;
          }
          case "copy_last": {
            const lastBot = [...msgs].reverse().find((m) => m.role === "assistant");
            if (lastBot) {
              await navigator.clipboard.writeText(lastBot.content).catch(() => {});
              setStatusBanner("Copied last reply.");
            }
            return;
          }
          case "switch_model": {
            const q = cmd.query.toLowerCase();
            const match = allModelOptions.find(
              (m) => m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q)
            );
            if (match) {
              setModel(match.id);
              pushLocalTurn(`Switched Intelligence Engine to **${match.label}**.`);
            } else {
              pushLocalTurn(`Could not find an engine matching "${cmd.query}".`);
            }
            return;
          }
          case "cancel_timer":
            setTimers([]);
            pushLocalTurn("All active timers cleared.");
            return;
          case "set_timer": {
            const parsed = parseTimerDuration(cmd.rawDuration);
            if (parsed) {
              addTimer(parsed.seconds, parsed.label);
              setDrawerTab("timers");
              setDrawerOpen(true);
              voice.playTone("confirm");
              pushLocalTurn(`Timer started for **${formatDuration(parsed.seconds)}** (${parsed.label}).`);
              return;
            }
            break;
          }
          case "open_site":
            window.open(cmd.url, "_blank", "noopener,noreferrer");
            pushLocalTurn(`Opened **${cmd.label}**.`, {
              id: `open-${Date.now()}`,
              name: "open_url",
              status: "done",
              summary: `Launch ${cmd.label}`,
              data: { kind: "link", url: cmd.url, label: cmd.label },
            });
            return;
          case "search_web": {
            const urlMap = {
              google: `https://www.google.com/search?q=${encodeURIComponent(cmd.query)}`,
              youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(cmd.query)}`,
              github: `https://github.com/search?q=${encodeURIComponent(cmd.query)}`,
            };
            window.open(urlMap[cmd.engine], "_blank", "noopener,noreferrer");
            pushLocalTurn(`Opened ${cmd.engine} search for **"${cmd.query}"**.`, {
              id: `search-${Date.now()}`,
              name: "open_url",
              status: "done",
              summary: `${cmd.engine} search: ${cmd.query}`,
              data: { kind: "link", url: urlMap[cmd.engine], label: `${cmd.engine}: ${cmd.query}` },
            });
            return;
          }
          default:
            break;
        }
      }

      await sendPrompt(text, { fromVoice });
    },
    [
      addTimer,
      allModelOptions,
      hudMode,
      id,
      loadAll,
      msgs,
      openConvo,
      saveSettingsPatch,
      sendPrompt,
      user?._id,
      voice,
      voiceSettings.autoSpeak,
      voiceSettings.saveHistory,
    ]
  );
  handleCommandOrChatRef.current = handleCommandOrChat;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.code === "Space") {
        e.preventDefault();
        voice.toggleMic();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if (e.key === "Escape") {
        if (voice.isSpeaking) voice.stopSpeaking();
        else if (voice.voiceMode === "listening") voice.stopRecognition();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [voice]);

  const handleFeedback = useCallback(
    async (idx: number, fb: "up" | "down") => {
      const cur = msgs[idx]?.feedback;
      const next = cur === fb ? null : fb;
      setMsgs((prev) => prev.map((m, i) => (i === idx ? { ...m, feedback: next } : m)));
      if (id) {
        await fetch("/api/conversations", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id, messageIdx: idx, feedback: next }),
        }).catch(() => {});
      }
    },
    [id, msgs]
  );

  const handleDeleteAllSpaces = useCallback(async () => {
    await fetch("/api/conversations?all=true", { method: "DELETE" }).catch(() => {});
    if (user?._id) {
      for (const c of loadLocalChats(user._id)) deleteLocalChat(user._id, c._id);
    }
    setItems([]);
    setMsgs([]);
    setId(null);
    await loadAll();
  }, [loadAll, user?._id]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((c) => c.title.toLowerCase().includes(q));
  }, [items, searchQuery]);

  const coreState: CoreState = useMemo(() => {
    if (error || voice.voiceError) return "error";
    if (voice.isSpeaking) return "speaking";
    if (busy || voice.processingAudio) return "thinking";
    if (voice.voiceMode === "listening" || voice.recordingSarvam) return "listening";
    if (voice.voiceMode === "wake") return "wake";
    return "idle";
  }, [
    busy,
    error,
    voice.isSpeaking,
    voice.processingAudio,
    voice.recordingSarvam,
    voice.voiceError,
    voice.voiceMode,
  ]);

  const stateLabel =
    coreState === "error"
      ? "Attention"
      : coreState === "speaking"
      ? voice.playbackState === "paused"
        ? "Paused"
        : "Speaking"
      : coreState === "thinking"
      ? statusBanner || "Thinking"
      : voice.recordingSarvam
      ? `Recording ${voice.recordingSeconds}s / ${maxAudioSeconds}s · Sending to STT`
      : coreState === "listening"
      ? "Listening (Local Mic)"
      : coreState === "wake"
      ? 'Wake Ready · "Hey Vyom"'
      : "Online";

  const lastAssistantMsg = useMemo(
    () => [...msgs].reverse().find((m) => m.role === "assistant"),
    [msgs]
  );
  const activeTimersCount = timers.filter((t) => !t.completed).length;
  const isHeroEmpty = msgs.length === 0 && hudMode !== "compact";

  if (authed === undefined) {
    return (
      <main className="loading-screen">
        <VyomLogo size={42} variant="silver" withWordmark withTagline />
      </main>
    );
  }

  if (!authed) {
    return <AuthGate onSuccess={loadAll} />;
  }

  if (showOverview) {
    return (
      <LandingView
        isAuthenticated
        onEnterWorkspace={() => setShowOverview(false)}
        onOpenAuth={() => setShowOverview(false)}
      />
    );
  }

  return (
    <div ref={shellRef} className="min-shell">
      <div className="obsidian-radial-bg" aria-hidden="true" />

      {sidebarOpen && <div className="scrim" onClick={() => setSidebarOpen(false)} />}

      {/* Collapsible Obsidian Spaces Sidebar */}
      <aside className={`sidebar-drawer ${sidebarOpen ? "open" : ""}`} aria-label="Spaces and Controls">
        <div className="brand-row">
          <VyomLogo size={24} variant="silver" withWordmark />
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={16} />
          </button>
        </div>

        <button type="button" className="btn-pearl new-chat-pill" onClick={() => void openConvo(null)}>
          <Plus size={15} /> New Space
        </button>

        {/* Product Mode Switcher */}
        <div className="sidebar-mode-row" role="tablist" aria-label="VYOM Mode">
          <button
            type="button"
            className={workspaceMode === "chat" ? "on" : ""}
            onClick={() => {
              setWorkspaceMode("chat");
              setSidebarOpen(false);
            }}
          >
            <MessageSquare size={13} /> VYOM Chat
          </button>
          <button
            type="button"
            className={workspaceMode === "translate" ? "on" : ""}
            onClick={() => {
              setWorkspaceMode("translate");
              setSidebarOpen(false);
            }}
          >
            <Languages size={13} /> Translate
          </button>
        </div>

        <div className="search-box">
          <Search size={14} />
          <input
            placeholder="Search Spaces..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search Spaces"
          />
        </div>

        <nav className="convo-nav" aria-label="Recent Spaces">
          {filteredItems.map((c) => (
            <div key={c._id} className={`convo-row ${c._id === id ? "on" : ""}`}>
              {editingTitleId === c._id ? (
                <form
                  className="rename-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (editingTitleVal.trim()) {
                      const nextTitle = editingTitleVal.trim();
                      if (user?._id) patchLocalChat(user._id, c._id, { title: nextTitle });
                      await fetch("/api/conversations", {
                        method: "PATCH",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ id: c._id, title: nextTitle }),
                      });
                      await loadAll();
                    }
                    setEditingTitleId(null);
                  }}
                >
                  <input
                    autoFocus
                    value={editingTitleVal}
                    onChange={(e) => setEditingTitleVal(e.target.value)}
                    onBlur={() => setEditingTitleId(null)}
                  />
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    className="convo-title"
                    onClick={() => void openConvo(c._id)}
                    title={c.title}
                  >
                    {c.pinned && <Pin size={11} className="chrome-accent" />}
                    <span>{c.title}</span>
                  </button>
                  <div className="convo-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Pin Space"
                      onClick={async () => {
                        if (user?._id) patchLocalChat(user._id, c._id, { pinned: !c.pinned });
                        await fetch("/api/conversations", {
                          method: "PATCH",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ id: c._id, pinned: !c.pinned }),
                        });
                        await loadAll();
                      }}
                    >
                      <Pin size={12} className={c.pinned ? "chrome-accent" : ""} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Rename Space"
                      onClick={() => {
                        setEditingTitleId(c._id);
                        setEditingTitleVal(c.title);
                      }}
                    >
                      <Edit3 size={12} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Delete Space"
                      onClick={async () => {
                        if (user?._id) deleteLocalChat(user._id, c._id);
                        await fetch(`/api/conversations?id=${c._id}`, { method: "DELETE" });
                        if (id === c._id) void openConvo(null);
                        await loadAll();
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </nav>

        <div className="sidebar-controls">
          {!puterSignedIn && (
            <button
              type="button"
              className="sidebar-unlock-btn"
              onClick={() => void handleConnectPuter()}
            >
              <Sparkles size={13} />
              <span>Connect Open-Access Cloud</span>
            </button>
          )}

          <div className="sidebar-ctrl-grid">
            <button
              type="button"
              className={`sidebar-ctrl-btn ${hudMode === "immersive" ? "on" : ""}`}
              onClick={() => {
                setWorkspaceMode("chat");
                setHudMode((m) => (m === "immersive" ? "split" : "immersive"));
                setSidebarOpen(false);
              }}
            >
              <Box size={14} />
              <span>{hudMode === "immersive" ? "Split View" : "Orb Stage"}</span>
            </button>

            <button
              type="button"
              className={`sidebar-ctrl-btn ${voiceSettings.wakeWordEnabled ? "on" : ""}`}
              onClick={() => {
                const next = !voiceSettings.wakeWordEnabled;
                void saveSettingsPatch({ voice: { wakeWordEnabled: next } });
              }}
            >
              <Radio size={14} />
              <span>{voiceSettings.wakeWordEnabled ? "Wake On" : "Hey Vyom"}</span>
            </button>

            <button
              type="button"
              className="sidebar-ctrl-btn"
              onClick={() => {
                setTrainingDraft(null);
                setTrainingOpen(true);
                setSidebarOpen(false);
              }}
            >
              <GraduationCap size={14} />
              <span>Train AI{trainingItems.length > 0 ? ` (${trainingItems.length})` : ""}</span>
            </button>

            <button
              type="button"
              className={`sidebar-ctrl-btn ${drawerOpen ? "on" : ""}`}
              onClick={() => {
                setDrawerOpen((v) => !v);
                setSidebarOpen(false);
              }}
            >
              <LayoutGrid size={14} />
              <span>Utilities{activeTimersCount > 0 ? ` (${activeTimersCount})` : ""}</span>
            </button>

            <button
              type="button"
              className="sidebar-ctrl-btn"
              onClick={() => {
                setShowOverview(true);
                setSidebarOpen(false);
              }}
            >
              <Globe size={14} />
              <span>Overview</span>
            </button>

            <button
              type="button"
              className="sidebar-ctrl-btn"
              onClick={() => {
                setSettingsOpen(true);
                setSidebarOpen(false);
              }}
            >
              <Settings size={14} />
              <span>Settings</span>
            </button>
          </div>

          {id && (
            <a
              className="sidebar-export-link"
              href={`/api/conversations?id=${id}&format=markdown`}
              onClick={() => setSidebarOpen(false)}
            >
              <Download size={13} />
              <span>Export Space (.md)</span>
            </a>
          )}
        </div>

        <div className="sidebar-footer">
          <div className="usage-meter">
            <div className="usage-row">
              <span>{dbInfo.engine === "mongodb" ? "MongoDB" : dbInfo.engine === "upstash-redis" ? "Upstash Cloud" : "Local Vault"}</span>
              <span>
                {settings?.budget?.userDailyRequests ?? usage.used} / {settings?.budget?.dailyLimit ?? usage.limit} today
              </span>
            </div>
            <div className="usage-track">
              <div
                className="usage-fill"
                style={{
                  width: `${Math.min(
                    100,
                    ((settings?.budget?.userDailyRequests ?? usage.used) /
                      Math.max(1, settings?.budget?.dailyLimit ?? usage.limit)) *
                      100
                  )}%`,
                }}
              />
            </div>
          </div>

          <div className="user-card">
            <div className="user-meta">
              <strong>{user?.name || "Explorer"}</strong>
              <small>{user?.email}</small>
            </div>
            <button
              type="button"
              className="icon-btn"
              title="Sign out"
              aria-label="Sign out"
              onClick={async () => {
                await fetch("/api/auth", { method: "DELETE" });
                location.reload();
              }}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Obsidian Workspace */}
      <main className="main-canvas">
        <header className="min-topbar gsap-ws-enter">
          <div className="top-left">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSidebarOpen(true)}
              title="Spaces & Controls (Ctrl+B)"
              aria-label="Open Spaces sidebar"
            >
              <PanelLeft size={17} />
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={() => void openConvo(null)}
              title="New Space"
              aria-label="New Space"
            >
              <Plus size={17} />
            </button>

            <VyomLogo size={20} variant="silver" withWordmark />

            <span className="mode-pill">
              {workspaceMode === "translate"
                ? "VYOM Translate"
                : hudMode === "immersive"
                ? "VYOM Voice"
                : attachedDocs.length > 0 && useDocsInChat
                ? "VYOM Intelligence"
                : "VYOM Chat"}
            </span>
          </div>
        </header>

        <div className="workspace-body">
          <div className="center-column">
            {workspaceMode === "translate" ? (
              <div className="chat-stream-scroll">
                <div className="editorial-feed">
                  <TranslatePanel
                    sarvamEnabled={sarvamEnabled}
                    onSpeak={(txt, langCode) => {
                      if (langCode && settings) {
                        void saveSettingsPatch({ voice: { preferredLanguage: langCode } });
                      }
                      void voice.speak(txt, true);
                    }}
                  />
                </div>
              </div>
            ) : (
              <>
                {(isHeroEmpty || hudMode === "immersive") && (
                  <section
                    className={`hero-core-stage gsap-ws-enter ${
                      hudMode === "immersive" ? "immersive-full" : ""
                    }`}
                  >
                    <VyomOrb3D
                      state={coreState}
                      audioLevel={voice.audioLevel}
                      size="lg"
                      lowPower={Boolean(voiceSettings.reducedMotion)}
                      onPulseClick={voice.toggleMic}
                    />

                    <div className="core-status-row">
                      <span className={`dot-state state-${coreState}`} />
                      <span>{stateLabel}</span>
                    </div>

                    {(voice.voiceMode === "listening" || voice.recordingSarvam || voice.isSpeaking) && (
                      <div className="spectrum-bars minimal" aria-hidden="true">
                        {voice.spectrum.map((v, idx) => (
                          <span
                            key={idx}
                            style={{
                              height: `${Math.round(4 + v * 20)}px`,
                              opacity: 0.32 + v * 0.68,
                            }}
                          />
                        ))}
                      </div>
                    )}

                    {voice.interimTranscript && (
                      <p className="live-caption">&ldquo;{voice.interimTranscript}&rdquo;</p>
                    )}

                    {isHeroEmpty && (
                      <div className="welcome-editorial">
                        <h1>What are we exploring today?</h1>
                        <p>Ask, create, learn or simply talk.</p>
                        <div className="minimal-prompts">
                          {SUGGESTED_PROMPTS.map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => void handleCommandOrChat(q, false)}
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {hudMode === "immersive" && lastAssistantMsg && (
                      <div className="immersive-glass-reply">
                        <MarkdownView content={lastAssistantMsg.content} />
                      </div>
                    )}

                    {hudMode === "immersive" && (
                      <div className="immersive-controls">
                        <button
                          type="button"
                          className={`btn-pearl ${voice.voiceMode === "listening" ? "active-rec" : ""}`}
                          onClick={voice.toggleMic}
                        >
                          {voice.voiceMode === "listening" ? <MicOff size={15} /> : <Mic size={15} />}
                          <span>{voice.voiceMode === "listening" ? "Stop Mic" : "Push to Talk"}</span>
                        </button>
                        {voice.isSpeaking && (
                          <button type="button" className="btn-obsidian-outline" onClick={voice.stopSpeaking}>
                            <Square size={13} /> Stop Audio
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                )}

                {hudMode !== "immersive" && msgs.length > 0 && (
                  <>
                    {hudMode === "split" && (
                      <div className="compact-core-header">
                        <VyomOrb3D
                          state={coreState}
                          audioLevel={voice.audioLevel}
                          size="sm"
                          lowPower={Boolean(voiceSettings.reducedMotion)}
                          onPulseClick={voice.toggleMic}
                        />
                        <span className="core-mini-label">{stateLabel}</span>
                      </div>
                    )}

                    <div ref={logRef} className="chat-stream-scroll">
                      <div className="editorial-feed" aria-live="polite">
                        {msgs.map((m, idx) => (
                          <article key={m.id || idx} className={`ed-msg ed-${m.role}`}>
                            {m.role === "user" ? (
                              <div className="ed-user-wrap">
                                {m.attachmentNames && m.attachmentNames.length > 0 && (
                                  <div className="msg-att-row">
                                    {m.attachmentNames.map((n) => (
                                      <span key={n} className="att-chip">
                                        <FileText size={11} /> {n}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                <div className="ed-user-pill">{m.content}</div>
                              </div>
                            ) : (
                              <div className="ed-assistant-wrap">
                                {m.tools?.map((t) => (
                                  <ToolResultCard key={t.id} tool={t} />
                                ))}
                                <div className="ed-assistant-body">
                                  <MarkdownView content={m.content || (busy ? "…" : "")} />
                                </div>
                                <div className="ed-meta-bar">
                                  <span className="provider-tag">
                                    {m.provider || formatProviderAttribution(m.model || "vyom/core").providerName}
                                    {m.model ? ` · ${formatProviderAttribution(m.model).modelLabel}` : ""}
                                    {m.latencyMs !== undefined ? ` · ${(m.latencyMs / 1000).toFixed(1)}s` : ""}
                                  </span>
                                  <div className="ed-actions">
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      title="Copy response"
                                      aria-label="Copy response"
                                      onClick={async () => {
                                        await navigator.clipboard.writeText(m.content).catch(() => {});
                                        setCopiedIdx(idx);
                                        setTimeout(() => setCopiedIdx(null), 1500);
                                      }}
                                    >
                                      {copiedIdx === idx ? <Check size={13} /> : <Copy size={13} />}
                                    </button>

                                    <button
                                      type="button"
                                      className="icon-btn"
                                      title="Read aloud"
                                      aria-label="Read aloud"
                                      onClick={() => void voice.speak(m.content, true)}
                                    >
                                      <Volume2 size={13} />
                                    </button>

                                    {voice.isSpeaking && (
                                      <button
                                        type="button"
                                        className="icon-btn"
                                        title="Pause speech"
                                        aria-label="Pause speech"
                                        onClick={voice.pauseSpeaking}
                                      >
                                        <Pause size={13} />
                                      </button>
                                    )}
                                    {voice.playbackState === "paused" && (
                                      <button
                                        type="button"
                                        className="icon-btn"
                                        title="Resume speech"
                                        aria-label="Resume speech"
                                        onClick={voice.resumeSpeaking}
                                      >
                                        <Play size={13} />
                                      </button>
                                    )}
                                    {voice.playbackState !== "idle" && (
                                      <button
                                        type="button"
                                        className="icon-btn"
                                        title="Stop speech"
                                        aria-label="Stop speech"
                                        onClick={voice.stopSpeaking}
                                      >
                                        <VolumeX size={13} />
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      className={`icon-btn ${m.feedback === "up" ? "chrome-accent" : ""}`}
                                      title="Helpful response"
                                      aria-label="Helpful response"
                                      onClick={() => void handleFeedback(idx, "up")}
                                    >
                                      <ThumbsUp size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className={`icon-btn ${m.feedback === "down" ? "chrome-accent" : ""}`}
                                      title="Needs improvement"
                                      aria-label="Needs improvement"
                                      onClick={() => void handleFeedback(idx, "down")}
                                    >
                                      <ThumbsDown size={13} />
                                    </button>

                                    {idx > 0 && msgs[idx - 1]?.role === "user" && (
                                      <button
                                        type="button"
                                        className="icon-btn"
                                        title="Train VYOM on this reply"
                                        aria-label="Train VYOM on this reply"
                                        onClick={() => {
                                          setTrainingDraft({
                                            prompt: msgs[idx - 1].content,
                                            response: m.content,
                                          });
                                          setTrainingOpen(true);
                                        }}
                                      >
                                        <Sparkles size={13} />
                                      </button>
                                    )}

                                    {!busy && idx > 0 && msgs[idx - 1]?.role === "user" && (
                                      <button
                                        type="button"
                                        className="icon-btn"
                                        title="Regenerate response"
                                        aria-label="Regenerate response"
                                        onClick={() =>
                                          void sendPrompt(msgs[idx - 1].content, { trimToIndex: idx - 1 })
                                        }
                                      >
                                        <RefreshCw size={13} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {(error || voice.voiceError || (statusBanner && !isHeroEmpty)) && (
                  <div className="min-status">
                    {error || voice.voiceError ? (
                      <span className="status-err" role="alert">
                        {error || voice.voiceError}
                      </span>
                    ) : (
                      <span className="status-info">{statusBanner}</span>
                    )}
                  </div>
                )}

                {/* Obsidian Composer */}
                <div className="floating-composer-wrap gsap-ws-enter">
                  {attachedDocs.length > 0 && (
                    <div className="composer-docs-bar">
                      <label className="doc-toggle">
                        <input
                          type="checkbox"
                          checked={useDocsInChat}
                          onChange={(e) => setUseDocsInChat(e.target.checked)}
                        />
                        <span>Use Attached Docs</span>
                      </label>
                      {attachedDocs.map((doc) => (
                        <span key={doc.id} className="att-chip">
                          <FileText size={12} />
                          <span>
                            {doc.name} ({doc.extractor === "local-pdf" ? "PDF" : "Text"})
                          </span>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Remove ${doc.name}`}
                            onClick={() =>
                              setAttachedDocs((prev) => prev.filter((d) => d.id !== doc.id))
                            }
                          >
                            <X size={11} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {voice.recordingSarvam && (
                    <div className="recording-banner">
                      <span className="dot-state state-listening" />
                      <span>
                        Recording audio ({voice.recordingSeconds}s / {maxAudioSeconds}s) — Audio will be sent to STT when stopped
                      </span>
                      <button
                        type="button"
                        className="btn-obsidian-ghost small-btn"
                        onClick={voice.cancelSarvamRecord}
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  <div className="pill-composer-shell">
                    <div className="pill-composer">
                      <input
                        ref={fileInputRef}
                        type="file"
                        hidden
                        accept=".pdf,.txt,.md,.markdown,.csv,.tsv,.json,.ts,.tsx,.js,.jsx,.py,.html,.css,.sql,.yaml,.yml"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          void handleAttachFile(f);
                        }}
                      />

                      <button
                        type="button"
                        className="composer-icon"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingDoc}
                        title="Attach PDF, Markdown, CSV, or text document (local extraction)"
                        aria-label="Attach document"
                      >
                        <Paperclip size={16} />
                      </button>

                      <button
                        type="button"
                        className={`composer-mic ${
                          voice.voiceMode === "listening"
                            ? "listening"
                            : voice.voiceMode === "wake"
                            ? "wake"
                            : ""
                        }`}
                        onClick={voice.toggleMic}
                        title="Browser Voice Command (Ctrl+Space)"
                        aria-label="Toggle voice input"
                      >
                        {voice.voiceMode === "listening" ? <MicOff size={16} /> : <Mic size={16} />}
                      </button>

                      {voice.micSupported && (
                        <button
                          type="button"
                          className={`composer-mic ${voice.recordingSarvam ? "listening" : ""}`}
                          onClick={() => void voice.toggleSarvamRecord(sttMode)}
                          disabled={voice.processingAudio}
                          title={
                            sarvamEnabled
                              ? "Record speech for Sarvam Saaras STT"
                              : "Record speech for configured server STT"
                          }
                          aria-label="Record speech clip"
                        >
                          <AudioLines size={16} />
                        </button>
                      )}

                      <textarea
                        ref={textareaRef}
                        aria-label="Message VYOM"
                        placeholder="Ask anything, attach a document, or speak in English, Gujarati, or Hindi..."
                        rows={1}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void handleCommandOrChat(draft, false);
                          }
                        }}
                      />

                      {busy ? (
                        <button
                          type="button"
                          className="composer-send stop"
                          onClick={() => abortRef.current?.abort()}
                          aria-label="Stop generation"
                        >
                          <Square size={14} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="composer-send"
                          disabled={!draft.trim()}
                          onClick={() => void handleCommandOrChat(draft, false)}
                          aria-label="Send message"
                        >
                          <ArrowUp size={16} />
                        </button>
                      )}
                    </div>

                    <div className="composer-subbar">
                      <div className="composer-sub-group">
                        <select
                          aria-label="Intelligence Engine"
                          className="sub-select"
                          value={model}
                          onChange={(e) => setModel(e.target.value)}
                        >
                          {allModelOptions.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label="Language"
                          className="sub-select"
                          value={voiceSettings.preferredLanguage || "en-IN"}
                          onChange={(e) =>
                            void saveSettingsPatch({
                              voice: { preferredLanguage: e.target.value },
                            })
                          }
                        >
                          {SARVAM_LANGUAGES.map((l) => (
                            <option key={l.code} value={l.code}>
                              {l.label} ({l.nativeLabel})
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label="Speech Recognition Mode"
                          className="sub-select"
                          value={sttMode}
                          onChange={(e) =>
                            setSttMode(e.target.value as "transcribe" | "translate" | "codemix")
                          }
                        >
                          <option value="transcribe">STT: Native</option>
                          <option value="codemix">STT: Code-Mix</option>
                          <option value="translate">STT: → English</option>
                        </select>
                      </div>

                      <span className="budget-pill">
                        {voiceSettings.routingMode === "local-only"
                          ? "Local-Only (₹0)"
                          : sarvamEnabled
                          ? `Sarvam Ready · ${settings?.budget?.userDailyRequests ?? 0}/${settings?.budget?.dailyLimit ?? 20}`
                          : "₹0 Budget-Safe"}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          <CommandDrawer
            open={drawerOpen}
            tab={drawerTab}
            onTabChange={setDrawerTab}
            onClose={() => setDrawerOpen(false)}
            onRunPhrase={(phrase) => void handleCommandOrChat(phrase, false)}
            timers={timers}
            onAddTimer={addTimer}
            onToggleTimer={toggleTimer}
            onRemoveTimer={removeTimer}
            notes={notes}
            tasks={tasks}
            memories={memories}
            onRefreshWorkspace={() => refreshWorkspace()}
            dbInfo={dbInfo}
            usage={usage}
            activeModel={model}
          />
        </div>
      </main>

      {settings && user && (
        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          freeModels={allModelOptions}
          puterSignedIn={puterSignedIn}
          onConnectPuter={handleConnectPuter}
          onDeleteAllSpaces={handleDeleteAllSpaces}
          user={user}
          voices={voice.voices}
          onSave={saveSettingsPatch}
          onTestVoice={() =>
            void voice.speak(
              `VYOM voice systems calibrated for ${voiceSettings.preferredLanguage || "en-IN"}.`,
              true
            )
          }
        />
      )}

      {trainingOpen && (
        <TrainingModal
          open={trainingOpen}
          onClose={() => {
            setTrainingOpen(false);
            setTrainingDraft(null);
          }}
          items={trainingItems}
          initialDraft={trainingDraft}
          onAddQa={handleAddQa}
          onAddDoc={handleAddDoc}
          onDelete={handleDeleteTraining}
          onExportJsonl={handleExportJsonl}
        />
      )}
    </div>
  );
}
