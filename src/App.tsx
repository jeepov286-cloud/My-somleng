import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import {
  AlertCircle,
  Ban,
  Bot,
  Coins,
  FileAudio,
  Globe,
  History,
  Loader2,
  LogOut,
  Megaphone,
  Mic2,
  Moon,
  ShieldCheck,
  Settings,
  Sun,
  Users,
  Volume2,
  Wrench,
  X,
} from "lucide-react";
import { auth } from "./firebase";
import { isAdminEmail } from "./constants/admin";
import {
  DEFAULT_SPEAKERS,
  SAMPLE_DIALOGUE_LINES,
  SINGLE_SAMPLES,
  STYLE_PRESETS,
  VOICE_OPTIONS,
} from "./constants/voices";
import { getTranslations } from "./i18n/translations";
import type {
  AppLang,
  AudioQualityPreset,
  CreditAction,
  CreditsState,
  CustomVoiceProfile,
  DialogueLine,
  PlanId,
  SiteSettings,
  SpeakerProfile,
  StoredAudioClip,
  StudioTab,
  ThemeMode,
  TtsApiResponse,
  TtsModelId,
  VoiceId,
} from "./types";
import { clearAllClips, deleteClip, listClips, saveClip } from "./utils/audioStorage";
import { loadCustomVoices, saveCustomVoices } from "./utils/customVoicesStorage";
import {
  applyDemoUpgrade,
  CREDIT_COSTS,
  deductCredits,
  loadCreditsState,
  saveCreditsState,
} from "./utils/creditsStorage";
import {
  deleteCustomVoiceFromFirestore,
  ensureAndLoadUserCredits,
  loadCachedSiteSettings,
  loadCustomVoicesFromFirestore,
  loadSiteSettingsFromFirestore,
  saveCustomVoiceToFirestore,
  syncCreditsToFirestore,
} from "./services/firestoreSync";
import { streamTtsPlayback } from "./utils/streamPcmPlayer";
import { BrandIcon } from "./components/BrandIcon";
import { SingleSpeakerEditor } from "./components/SingleSpeakerEditor";
import { DialogueEditor } from "./components/DialogueEditor";
import { VoiceInspector } from "./components/VoiceInspector";
import { VoiceCloneLab } from "./components/VoiceCloneLab";
import { AudioTranscribeView } from "./components/AudioTranscribeView";
import { AiAgentView } from "./components/AiAgentView";
import { WaveformPlayer } from "./components/WaveformPlayer";
import { HistoryView } from "./components/HistoryView";
import { PricingModal } from "./components/PricingModal";
import { AdminDashboardView } from "./components/AdminDashboardView";
import { ApiKeySettingsModal } from "./components/ApiKeySettingsModal";
import { apiFetch, getGeminiApiKeyStatus, readJsonResponse } from "./utils/apiClient";

const MAX_SINGLE_CHARS = 5000;
const PREFS_KEY = "my_somleng_prefs_v4";

interface SavedPrefs {
  voice: VoiceId;
  language: string;
  styleId: string;
  model: TtsModelId;
  qualityPreset: AudioQualityPreset;
  appLang: AppLang;
  theme: ThemeMode;
}

function loadPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return {
        voice: "Kore",
        language: "km-KH",
        styleId: "natural",
        model: "gemini-3.8-flash-tts",
        qualityPreset: "broadcast_hd",
        appLang: "km",
        theme: "light",
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
    const validPresets: AudioQualityPreset[] = ["broadcast_hd", "podcast_warm", "audiobook", "fast"];
    return {
      voice: VOICE_OPTIONS.some((v) => v.id === parsed.voice) ? (parsed.voice as VoiceId) : "Kore",
      language: typeof parsed.language === "string" ? parsed.language : "km-KH",
      styleId: typeof parsed.styleId === "string" ? parsed.styleId : "natural",
      model:
        parsed.model === "gemini-3.8-flash-lite-tts" || parsed.model === "gemini-3.8-flash-tts"
          ? parsed.model
          : "gemini-3.8-flash-tts",
      qualityPreset:
        parsed.qualityPreset && validPresets.includes(parsed.qualityPreset)
          ? parsed.qualityPreset
          : "broadcast_hd",
      appLang: parsed.appLang === "en" ? "en" : "km",
      theme: parsed.theme === "dark" ? "dark" : "light",
    };
  } catch {
    return {
      voice: "Kore",
      language: "km-KH",
      styleId: "natural",
      model: "gemini-3.8-flash-tts",
      qualityPreset: "broadcast_hd",
      appLang: "km",
      theme: "light",
    };
  }
}

export default function App() {
  const initialPrefs = loadPrefs();
  const streamAbortRef = useRef<AbortController | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [accountDisabled, setAccountDisabled] = useState(false);

  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => loadCachedSiteSettings());
  const [appLang, setAppLang] = useState<AppLang>(initialPrefs.appLang);
  const [theme, setTheme] = useState<ThemeMode>(initialPrefs.theme);
  const [activeTab, setActiveTab] = useState<StudioTab>("single");
  const [text, setText] = useState<string>(SINGLE_SAMPLES[0].text);
  const [model, setModel] = useState<TtsModelId>(initialPrefs.model);
  const [qualityPreset, setQualityPreset] = useState<AudioQualityPreset>(initialPrefs.qualityPreset);
  const [selectedVoice, setSelectedVoice] = useState<VoiceId>(initialPrefs.voice);
  const [selectedCustomVoiceId, setSelectedCustomVoiceId] = useState<string | null>(null);
  const [language, setLanguage] = useState<string>(initialPrefs.language);
  const [selectedStyleId, setSelectedStyleId] = useState<string>(initialPrefs.styleId);
  const [customStyle, setCustomStyle] = useState<string>("");

  const [customVoices, setCustomVoices] = useState<CustomVoiceProfile[]>(() => loadCustomVoices());
  const [speakers, setSpeakers] = useState<SpeakerProfile[]>(DEFAULT_SPEAKERS);
  const [dialogueLines, setDialogueLines] = useState<DialogueLine[]>(SAMPLE_DIALOGUE_LINES);

  const [credits, setCredits] = useState<CreditsState>(() => loadCreditsState(null));
  const [showPricing, setShowPricing] = useState(false);
  const [showApiKeySettings, setShowApiKeySettings] = useState(false);
  const [pricingReason, setPricingReason] = useState<string | null>(null);
  const [aiMode, setAiMode] = useState<"local" | "gemini">("local");

  const [clips, setClips] = useState<StoredAudioClip[]>([]);
  const [activeClip, setActiveClip] = useState<StoredAudioClip | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const t = getTranslations(appLang);
  const isAdmin = isAdminEmail(user?.email, user?.emailVerified);

  // Sync Tailwind v4 class dark mode on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = appLang;
  }, [appLang]);

  useEffect(() => {
    let isCurrent = true;
    void getGeminiApiKeyStatus()
      .then((status) => {
        if (isCurrent) setAiMode(status.aiMode);
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setErrorMessage(error instanceof Error ? error.message : "Could not load AI settings.");
        }
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setAccountDisabled(false);
        setActiveTab("single");
      }
    });
    return unsubscribe;
  }, []);

  // Load site settings, user-scoped credits & custom voices from Firestore once verified
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const cachedCredits = loadCreditsState(user.uid);
    setCredits(cachedCredits);

    void loadSiteSettingsFromFirestore().then((remoteSettings) => {
      if (remoteSettings) {
        setSiteSettings(remoteSettings);
      }
      const starterCredits = remoteSettings?.defaultCredits ?? siteSettings.defaultCredits;
      void ensureAndLoadUserCredits(user, starterCredits)
        .then((res) => {
          if (res) {
            setCredits(res.credits);
            setAccountDisabled(res.disabled);
            saveCreditsState(res.credits, user.uid);
          }
        })
        .catch(() => {});
    });

    void loadCustomVoicesFromFirestore(user)
      .then((cloudVoices) => {
        if (cloudVoices && cloudVoices.length > 0) {
          setCustomVoices(cloudVoices);
        }
      })
      .catch(() => {});
  }, [authReady, user]);

  useEffect(() => {
    void listClips().then((items) => {
      setClips(items);
      if (items.length > 0) setActiveClip(items[0]);
    });
  }, []);

  useEffect(() => {
    try {
      const prefs: SavedPrefs = {
        voice: selectedVoice,
        language,
        styleId: selectedStyleId,
        model,
        qualityPreset,
        appLang,
        theme,
      };
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [selectedVoice, language, selectedStyleId, model, qualityPreset, appLang, theme]);

  useEffect(() => {
    saveCustomVoices(customVoices);
  }, [customVoices]);

  useEffect(() => {
    saveCreditsState(credits, user?.uid);
  }, [credits, user?.uid]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const activeCustomVoice = customVoices.find((c) => c.id === selectedCustomVoiceId) || null;

  const canAfford = (cost: number) => aiMode === "local" || credits.balance >= cost;

  const handleChargeCredits = (action: CreditAction, label: string) => {
    if (aiMode === "local") return;
    const cost = CREDIT_COSTS[action];
    setCredits((prev) => {
      const next = deductCredits(prev, action, label);
      if (user?.emailVerified) {
        void syncCreditsToFirestore(user, next, { action, delta: -cost, label }).catch(() => {});
      }
      return next;
    });
  };

  const handleOpenPricing = (reason?: string) => {
    setPricingReason(reason || null);
    setShowPricing(true);
  };

  const handleSelectPlan = (planId: PlanId) => {
    setCredits((prev) => {
      const next = applyDemoUpgrade(prev, planId);
      const delta = next.balance - prev.balance;
      if (user?.emailVerified) {
        void syncCreditsToFirestore(user, next, {
          action: "plan_topup",
          delta: Math.max(-500, Math.min(100000, delta)),
          label: planId === "free" ? "Reset Free Credits (1,000)" : `Demo Upgrade: ${planId}`,
        }).catch(() => {});
      }
      return next;
    });
    setPricingReason(null);
  };

  const makeTitle = (sourceText: string, fallback: string) => {
    const clean = sourceText.replace(/<[^>]+>|\|[^|]+\|/g, "").trim();
    if (!clean) return fallback;
    return clean.length > 42 ? `${clean.slice(0, 42)}…` : clean;
  };

  const buildEffectiveVoiceAndStyle = (forceStudio = false) => {
    const stylePreset = STYLE_PRESETS.find((p) => p.id === selectedStyleId);
    const effectiveVoice: VoiceId = activeCustomVoice ? activeCustomVoice.baseVoice : selectedVoice;
    const effectiveModel: TtsModelId =
      forceStudio || activeCustomVoice ? "gemini-3.8-flash-tts" : model;
    const effectiveStyle = customStyle.trim()
      ? activeCustomVoice
        ? `${activeCustomVoice.stylePrompt}, ${customStyle.trim()}`
        : customStyle.trim()
      : activeCustomVoice
        ? activeCustomVoice.stylePrompt
        : stylePreset?.prompt || "";
    return { effectiveVoice, effectiveModel, effectiveStyle };
  };

  const synthesizeAndSaveClip = async (inputText: string, forceStudio = false) => {
    const trimmed = inputText.trim();
    if (!trimmed) return;

    const { effectiveVoice, effectiveModel, effectiveStyle } = buildEffectiveVoiceAndStyle(forceStudio);
    const costKey: CreditAction =
      effectiveModel === "gemini-3.8-flash-tts" ? "single_studio" : "single_lite";

    if (!canAfford(CREDIT_COSTS[costKey])) {
      handleOpenPricing(t.outOfCredits);
      throw new Error(t.outOfCredits);
    }

    const voiceMeta = VOICE_OPTIONS.find((v) => v.id === effectiveVoice);

    const response = await apiFetch("/api/tts/single", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: trimmed,
        voice: effectiveVoice,
        language,
        style: effectiveStyle,
        model: effectiveModel,
        qualityPreset,
        normalize: true,
      }),
    });

    const payload = await readJsonResponse<Partial<TtsApiResponse>>(response);
    if (!response.ok || !payload.audioBase64) {
      throw new Error(payload.error || "Could not generate audio.");
    }

    handleChargeCredits(
      costKey,
      effectiveModel === "gemini-3.8-flash-tts" ? "Studio HD TTS" : "Standard TTS"
    );

    const newClip: StoredAudioClip = {
      id: `clip-${Date.now()}`,
      title: makeTitle(trimmed, "Audio Clip"),
      mode: "single",
      textPreview: trimmed.slice(0, 140),
      fullText: trimmed,
      voiceLabel: payload.voice || (voiceMeta ? `${voiceMeta.labelKm} (${voiceMeta.labelEn})` : effectiveVoice),
      customVoiceName: activeCustomVoice?.name,
      modelUsed: payload.model === "piper-local" ? "piper-local" : effectiveModel,
      qualityPreset,
      language,
      style: effectiveStyle,
      durationSec: payload.durationSec ?? 0,
      sampleRate: payload.sampleRate ?? 24000,
      byteSize: payload.byteSize ?? 0,
      createdAt: Date.now(),
      mimeType: payload.mimeType || "audio/wav",
      audioBase64: payload.audioBase64,
    };

    setActiveClip(newClip);
    setClips((prev) => [newClip, ...prev]);
    await saveClip(newClip);
  };

  const handleGenerateSingle = async () => {
    if (!text.trim() || isGenerating) return;
    setErrorMessage(null);
    setIsGenerating(true);
    try {
      await synthesizeAndSaveClip(text);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Error generating audio.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStreamToggle = async () => {
    if (isStreaming) {
      streamAbortRef.current?.abort();
      streamAbortRef.current = null;
      setIsStreaming(false);
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) return;
    if (!canAfford(CREDIT_COSTS.tts_stream)) {
      handleOpenPricing(t.outOfCredits);
      return;
    }

    setErrorMessage(null);
    const controller = new AbortController();
    streamAbortRef.current = controller;
    setIsStreaming(true);

    try {
      const { effectiveVoice, effectiveStyle } = buildEffectiveVoiceAndStyle(false);
      handleChargeCredits("tts_stream", "Live Stream TTS");
      await streamTtsPlayback({
        text: trimmed,
        voice: effectiveVoice,
        language,
        style: effectiveStyle,
        signal: controller.signal,
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setErrorMessage(err instanceof Error ? err.message : "Streaming playback failed.");
      }
    } finally {
      streamAbortRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleGenerateDialogue = async () => {
    const validLines = dialogueLines.filter((l) => l.text.trim().length > 0);
    if (validLines.length === 0 || isGenerating) return;

    if (!canAfford(CREDIT_COSTS.dialogue)) {
      handleOpenPricing(t.outOfCredits);
      return;
    }

    setErrorMessage(null);
    setIsGenerating(true);

    try {
      const response = await apiFetch("/api/tts/dialogue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          speakers: speakers.map((s) => ({
            name: s.name.trim() || `Speaker${s.id}`,
            voice: s.voice,
            style: s.style.trim(),
          })),
          lines: validLines.map((line) => {
            const sp = speakers.find((s) => s.id === line.speakerId) || speakers[0];
            return {
              speaker: sp.name.trim() || `Speaker${sp.id}`,
              text: line.text.trim(),
              style: sp.style.trim(),
            };
          }),
        }),
      });

      const payload = await readJsonResponse<Partial<TtsApiResponse>>(response);
      if (!response.ok || !payload.audioBase64) {
        throw new Error(payload.error || "Could not generate dialogue.");
      }

      handleChargeCredits("dialogue", "Dual-Speaker Dialogue");

      const firstText = validLines[0].text;
      const preview = validLines.map((l) => l.text.trim()).join(" — ").slice(0, 140);
      const voicePair = speakers.map((s) => s.voice).join(" & ");
      const hasCustom = speakers.some((s) => Boolean(s.customVoiceId));

      const newClip: StoredAudioClip = {
        id: `clip-${Date.now()}`,
        title: makeTitle(firstText, "Dialogue"),
        mode: "dialogue",
        textPreview: preview,
        dialogueLines: validLines,
        speakers,
        voiceLabel: voicePair,
        customVoiceName: hasCustom ? "Clone Dialogue" : undefined,
        modelUsed: "gemini-3.8-flash-tts",
        language: "auto",
        style: "dialogue",
        durationSec: payload.durationSec ?? 0,
        sampleRate: payload.sampleRate ?? 24000,
        byteSize: payload.byteSize ?? 0,
        createdAt: Date.now(),
        mimeType: payload.mimeType || "audio/wav",
        audioBase64: payload.audioBase64,
      };

      setActiveClip(newClip);
      setClips((prev) => [newClip, ...prev]);
      await saveClip(newClip);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Error generating dialogue.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLoadSample = (sample: (typeof SINGLE_SAMPLES)[number]) => {
    setText(sample.text);
    setLanguage(sample.language);
    setSelectedStyleId(sample.styleId);
    setCustomStyle("");
    setErrorMessage(null);
  };

  const handleSelectCustomVoice = (profile: CustomVoiceProfile | null) => {
    if (!profile) {
      setSelectedCustomVoiceId(null);
      return;
    }
    setSelectedCustomVoiceId(profile.id);
    setSelectedVoice(profile.baseVoice);
    setLanguage(profile.language);
    setModel("gemini-3.8-flash-tts");
  };

  const handleSaveCustomVoice = (profile: CustomVoiceProfile) => {
    setCustomVoices((prev) => [profile, ...prev]);
    if (user?.emailVerified) {
      void saveCustomVoiceToFirestore(user, profile).catch(() => {});
    }
  };

  const handleDeleteCustomVoice = (id: string) => {
    setCustomVoices((prev) => prev.filter((c) => c.id !== id));
    if (selectedCustomVoiceId === id) setSelectedCustomVoiceId(null);
    if (user?.emailVerified) {
      void deleteCustomVoiceFromFirestore(user, id).catch(() => {});
    }
  };

  const handleRenameClip = async (id: string, newTitle: string) => {
    let updatedClip: StoredAudioClip | null = null;
    setClips((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        updatedClip = { ...c, title: newTitle };
        return updatedClip;
      })
    );
    if (activeClip?.id === id) {
      setActiveClip((prev) => (prev ? { ...prev, title: newTitle } : prev));
    }
    if (updatedClip) await saveClip(updatedClip);
  };

  const handleDeleteClip = async (id: string) => {
    setClips((prev) => prev.filter((c) => c.id !== id));
    if (activeClip?.id === id) setActiveClip(null);
    await deleteClip(id);
  };

  const handleClearAll = async () => {
    setClips([]);
    setActiveClip(null);
    await clearAllClips();
  };

  // Loading state while checking auth session
  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F7F4F0] dark:bg-[#140E0B] text-[#7C4A2D] dark:text-[#D0A480]">
        <BrandIcon className="w-12 h-12 rounded-xl" />
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }

  // Suspended account screen (non-admin)
  if (accountDisabled && !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-5 bg-[#F7F4F0] dark:bg-[#140E0B] text-[#261A14] dark:text-[#F4ECE4]">
        <div className="max-w-md w-full bg-white dark:bg-[#1F1611] border border-[#FECACA] dark:border-[#7F1D1D] rounded-2xl p-7 text-center space-y-4">
          <Ban className="w-10 h-10 text-[#DC2626] mx-auto" />
          <h1 className="text-xl font-bold">
            {appLang === "km" ? "គណនីត្រូវបានផ្អាកបណ្ដោះអាសន្ន" : "Account Suspended"}
          </h1>
          <p className="text-sm text-[#6B5446] dark:text-[#BFA99A]">
            {appLang === "km"
              ? "សូមទាក់ទង Admin ដើម្បីបើកដំណើរការគណនីរបស់អ្នកឡើងវិញ។"
              : "Please contact the site administrator to reactivate your account."}
          </p>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#7C4A2D] text-white text-sm font-semibold cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </div>
    );
  }

  // Maintenance mode screen (non-admin)
  if (siteSettings.maintenanceMode && !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-5 bg-[#F7F4F0] dark:bg-[#140E0B] text-[#261A14] dark:text-[#F4ECE4]">
        <div className="max-w-md w-full bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-2xl p-7 text-center space-y-4">
          <Wrench className="w-10 h-10 text-[#7C4A2D] dark:text-[#D0A480] mx-auto" />
          <h1 className="text-xl font-bold">
            {appLang === "km" ? "គេហទំព័រកំពុងថែទាំ" : "Under Maintenance"}
          </h1>
          <p className="text-sm text-[#6B5446] dark:text-[#BFA99A]">
            {appLang === "km"
              ? "My-Somleng កំពុងធ្វើបច្ចុប្បន្នភាពប្រព័ន្ធសំឡេង។ សូមត្រឡប់មកវិញបន្តិចទៀត។"
              : "My-Somleng is currently undergoing scheduled maintenance. Please check back shortly."}
          </p>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#E5DDD5] dark:border-[#3A2B20] text-sm font-medium cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: StudioTab;
    label: string;
    shortLabel: string;
    icon: typeof Volume2;
    badge?: number;
  }> = [
    { id: "single", label: t.navSingle, shortLabel: t.navSingle, icon: Volume2 },
    { id: "dialogue", label: t.navDialogue, shortLabel: t.navDialogue, icon: Users },
    ...(siteSettings.allowClone || isAdmin
      ? [
          {
            id: "clone" as StudioTab,
            label: t.navClone,
            shortLabel: t.navClone,
            icon: Mic2,
            badge: customVoices.length || undefined,
          },
        ]
      : []),
    ...(siteSettings.allowTranscribe || isAdmin
      ? [
          {
            id: "transcribe" as StudioTab,
            label: t.navTranscribe,
            shortLabel: appLang === "km" ? "អក្សរ" : "STT",
            icon: FileAudio,
          },
        ]
      : []),
    ...(siteSettings.allowAgent || isAdmin
      ? [
          {
            id: "agent" as StudioTab,
            label: t.navAgent,
            shortLabel: "Agent",
            icon: Bot,
          },
        ]
      : []),
    {
      id: "history",
      label: t.navHistory,
      shortLabel: t.navHistory,
      icon: History,
      badge: clips.length || undefined,
    },
    ...(isAdmin
      ? [
          {
            id: "admin" as StudioTab,
            label: t.navAdmin,
            shortLabel: t.navAdmin,
            icon: ShieldCheck,
          },
        ]
      : []),
  ];

  const userInitial = (user?.displayName || user?.email || "U").slice(0, 1).toUpperCase();
  const announcementText =
    appLang === "km" ? siteSettings.announcementKm : siteSettings.announcementEn;

  const gridColsClass =
    navItems.length === 7
      ? "grid-cols-7"
      : navItems.length === 6
        ? "grid-cols-6"
        : navItems.length === 5
          ? "grid-cols-5"
          : navItems.length === 4
            ? "grid-cols-4"
            : "grid-cols-3";

  return (
    <div className="min-h-screen w-full overflow-x-hidden flex flex-col bg-[#F7F4F0] dark:bg-[#140E0B] text-[#261A14] dark:text-[#F4ECE4] transition-colors">
      {/* Clean Minimal Top Bar (no overflowing nav links!) */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#1B120D]/95 backdrop-blur-sm border-b border-[#E5DDD5] dark:border-[#33251D]">
        <div className="max-w-[1400px] mx-auto px-3.5 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
          {/* Brand Icon + Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("single")}
            className="flex items-center gap-2 text-base sm:text-lg font-bold tracking-tight text-[#7C4A2D] dark:text-[#D0A480] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandIcon className="w-8 h-8 rounded-lg shadow-xs" />
            <span>{t.brand}</span>
          </button>

          {/* Compact Utility Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAppLang((prev) => (prev === "km" ? "en" : "km"))}
              className="inline-flex items-center gap-1 px-2 py-1.5 sm:px-2.5 rounded-lg border border-[#E5DDD5] dark:border-[#3A2B20] text-[11px] sm:text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{appLang === "km" ? "EN" : "ខ្មែរ"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowApiKeySettings(true)}
              aria-label={t.settings}
              title={t.settings}
              className="p-1.5 sm:p-2 rounded-lg border border-[#E5DDD5] dark:border-[#3A2B20] text-[#4C3A30] dark:text-[#D8C6B8] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] transition-colors shrink-0 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === "light" ? "dark" : "light"))}
              aria-label={theme === "light" ? "Dark mode" : "Light mode"}
              className="p-1.5 sm:p-2 rounded-lg border border-[#E5DDD5] dark:border-[#3A2B20] text-[#4C3A30] dark:text-[#D8C6B8] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] transition-colors shrink-0 cursor-pointer"
            >
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => handleOpenPricing()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <Coins className="w-3.5 h-3.5" />
              <span>{credits.balance.toLocaleString()}</span>
              <span className="hidden sm:inline opacity-80">· {t.upgrade}</span>
            </button>

            {user && (
              <button
                type="button"
                onClick={() => void signOut(auth)}
                title={`${user.email || ""} — ${t.signOut}`}
                aria-label={t.signOut}
                className="inline-flex items-center gap-1 pl-1 pr-1.5 py-1 rounded-lg border border-[#E5DDD5] dark:border-[#3A2B20] hover:bg-[#FEF2F2] dark:hover:bg-[#3A1717] hover:border-[#FECACA] text-xs text-[#4C3A30] dark:text-[#D8C6B8] hover:text-[#DC2626] transition-colors cursor-pointer shrink-0"
              >
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#F2E9E1] dark:bg-[#2C2018] text-[11px] font-bold text-[#7C4A2D] dark:text-[#E3C8B0]">
                  {userInitial}
                </span>
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Admin Announcement Banner */}
      {siteSettings.announcementEnabled && announcementText.trim() && (
        <div className="bg-[#7C4A2D] dark:bg-[#2C1F16] text-white dark:text-[#F4ECE4] border-b border-[#633A22] dark:border-[#4A3629]">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-2 flex items-center justify-center gap-2 text-xs font-medium text-center">
            <Megaphone className="w-3.5 h-3.5 shrink-0" />
            <span>{announcementText}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-8 py-5 sm:py-7 pb-28 sm:pb-32 space-y-5 sm:space-y-6">
        {/* Heading */}
        <div>
          <h1 className="text-xl sm:text-[28px] font-bold tracking-tight text-[#261A14] dark:text-[#F4ECE4] text-balance">
            {activeTab === "single" && t.pageTitleSingle}
            {activeTab === "dialogue" && t.pageTitleDialogue}
            {activeTab === "clone" && t.pageTitleClone}
            {activeTab === "transcribe" && t.pageTitleTranscribe}
            {activeTab === "agent" && t.pageTitleAgent}
            {activeTab === "history" && t.pageTitleHistory}
            {activeTab === "admin" && t.pageTitleAdmin}
          </h1>
          <p className="text-xs sm:text-sm text-[#6B5446] dark:text-[#BFA99A] mt-1 max-w-2xl">
            {activeTab === "single" && t.pageDescSingle}
            {activeTab === "dialogue" && t.pageDescDialogue}
            {activeTab === "clone" && t.pageDescClone}
            {activeTab === "transcribe" && t.pageDescTranscribe}
            {activeTab === "agent" && t.pageDescAgent}
            {activeTab === "history" && t.pageDescHistory}
            {activeTab === "admin" && t.pageDescAdmin}
          </p>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 px-4 py-3 rounded-xl bg-[#FEF2F2] dark:bg-[#3A1717] border border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5]"
          >
            <div className="flex items-start gap-2.5 text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Close alert"
              className="p-0.5 rounded hover:bg-[#FEE2E2] dark:hover:bg-[#521F1F] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Active Views */}
        {activeTab === "single" && (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-5 sm:gap-6 items-start">
            <div className="space-y-5 min-w-0">
              <SingleSpeakerEditor
                lang={appLang}
                text={text}
                onTextChange={setText}
                onLoadSample={handleLoadSample}
                onGenerate={() => void handleGenerateSingle()}
                onStreamToggle={aiMode === "gemini" ? () => void handleStreamToggle() : undefined}
                isStreaming={isStreaming}
                isGenerating={isGenerating}
                maxChars={MAX_SINGLE_CHARS}
                model={activeCustomVoice ? "gemini-3.8-flash-tts" : model}
                canAfford={canAfford}
                onChargeCredits={handleChargeCredits}
                onOpenPricing={handleOpenPricing}
              />
              <WaveformPlayer lang={appLang} clip={activeClip} isGenerating={isGenerating} />
            </div>

            <VoiceInspector
              lang={appLang}
              model={model}
              onModelChange={setModel}
              qualityPreset={qualityPreset}
              onQualityPresetChange={setQualityPreset}
              selectedVoice={selectedVoice}
              onSelectVoice={setSelectedVoice}
              selectedCustomVoiceId={selectedCustomVoiceId}
              onSelectCustomVoice={handleSelectCustomVoice}
              customVoices={customVoices}
              onOpenCloneLab={() => setActiveTab("clone")}
              language={language}
              onLanguageChange={setLanguage}
              selectedStyleId={selectedStyleId}
              onSelectStyleId={setSelectedStyleId}
              customStyle={customStyle}
              onCustomStyleChange={setCustomStyle}
            />
          </div>
        )}

        {activeTab === "dialogue" && (
          <div className="space-y-5">
            <DialogueEditor
              lang={appLang}
              speakers={speakers}
              onSpeakersChange={setSpeakers}
              lines={dialogueLines}
              onLinesChange={setDialogueLines}
              customVoices={customVoices}
              onLoadSample={() => setDialogueLines(SAMPLE_DIALOGUE_LINES)}
              onGenerate={() => void handleGenerateDialogue()}
              isGenerating={isGenerating}
            />
            <WaveformPlayer lang={appLang} clip={activeClip} isGenerating={isGenerating} />
          </div>
        )}

        {activeTab === "clone" && (
          <VoiceCloneLab
            lang={appLang}
            customVoices={customVoices}
            onSaveVoice={handleSaveCustomVoice}
            onDeleteVoice={handleDeleteCustomVoice}
            onUseVoiceInStudio={(profile) => {
              handleSelectCustomVoice(profile);
              setActiveTab("single");
            }}
            canAfford={canAfford}
            onChargeCredits={handleChargeCredits}
            onOpenPricing={handleOpenPricing}
          />
        )}

        {activeTab === "transcribe" && (
          <AudioTranscribeView
            lang={appLang}
            canAfford={canAfford}
            onChargeCredits={handleChargeCredits}
            onOpenPricing={handleOpenPricing}
            onSendToTts={(content) => {
              setText(content);
              setActiveTab("single");
            }}
          />
        )}

        {activeTab === "agent" && (
          <div className="space-y-5">
            <AiAgentView
              lang={appLang}
              selectedVoice={selectedVoice}
              activeCustomVoice={activeCustomVoice}
              onSendToSingleEditor={(content) => {
                setText(content);
                setActiveTab("single");
              }}
              onSpeakText={async (content) => {
                setIsGenerating(true);
                try {
                  await synthesizeAndSaveClip(content, true);
                } finally {
                  setIsGenerating(false);
                }
              }}
              canAfford={canAfford}
              onChargeCredits={handleChargeCredits}
              onOpenPricing={handleOpenPricing}
            />
            {activeClip && (
              <WaveformPlayer lang={appLang} clip={activeClip} isGenerating={isGenerating} />
            )}
          </div>
        )}

        {activeTab === "history" && (
          <div className="space-y-5">
            {activeClip && (
              <WaveformPlayer lang={appLang} clip={activeClip} isGenerating={isGenerating} />
            )}
            <HistoryView
              lang={appLang}
              clips={clips}
              activeClipId={activeClip?.id ?? null}
              onPlayClip={(clip) => setActiveClip(clip)}
              onLoadIntoEditor={(clip) => {
                if (clip.mode === "dialogue" && clip.dialogueLines && clip.speakers) {
                  setSpeakers(clip.speakers);
                  setDialogueLines(clip.dialogueLines);
                  setActiveTab("dialogue");
                } else if (clip.fullText) {
                  setText(clip.fullText);
                  if (clip.language) setLanguage(clip.language);
                  setActiveTab("single");
                }
                setActiveClip(clip);
              }}
              onRenameClip={(id, title) => void handleRenameClip(id, title)}
              onDeleteClip={(id) => void handleDeleteClip(id)}
              onClearAll={() => void handleClearAll()}
              onGoCreate={() => setActiveTab("single")}
            />
          </div>
        )}

        {activeTab === "admin" && isAdmin && user?.email && (
          <AdminDashboardView
            lang={appLang}
            adminEmail={user.email}
            siteSettings={siteSettings}
            onSiteSettingsChange={setSiteSettings}
            onAdminCreditsChanged={(newBalance, newPlan) => {
              setCredits((prev) => ({ ...prev, balance: newBalance, plan: newPlan }));
            }}
          />
        )}
      </main>

      {/* Unified Zero-Scrollbar Bottom Navigation Dock (Desktop & Mobile Responsive!) */}
      <nav
        aria-label="Primary bottom navigation"
        className="fixed bottom-0 left-0 right-0 z-40 sm:bottom-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[calc(100%-2rem)] sm:max-w-[780px] bg-white/95 dark:bg-[#1B120D]/95 backdrop-blur-md border-t border-[#E5DDD5] dark:border-[#33251D] sm:border sm:rounded-2xl sm:shadow-xl sm:shadow-[#261A14]/15 px-1 sm:px-2 py-1.5"
      >
        <div className={`grid ${gridColsClass} gap-0.5 sm:gap-1`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setErrorMessage(null);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 sm:gap-1 py-1.5 sm:py-2 px-0.5 sm:px-2 rounded-xl transition-colors cursor-pointer min-w-0 ${
                  isActive
                    ? "text-[#7C4A2D] dark:text-[#E3C8B0] bg-[#FAF4EF] dark:bg-[#2C1F16]"
                    : "text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4] hover:bg-[#F7F4F0]/70 dark:hover:bg-[#241A13]"
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon className="w-[18px] h-[18px] sm:w-5 sm:h-5 shrink-0" />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#7C4A2D] dark:bg-[#C28758] text-white dark:text-[#1F1611] text-[9px] font-bold font-mono flex items-center justify-center leading-none">
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  )}
                </span>
                <span className="text-[10px] sm:text-[11px] font-medium truncate max-w-full leading-tight">
                  <span className="sm:hidden">{item.shortLabel}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Credits & Upgrade Pricing Modal */}
      <PricingModal
        isOpen={showPricing}
        onClose={() => {
          setShowPricing(false);
          setPricingReason(null);
        }}
        lang={appLang}
        credits={credits}
        onSelectPlan={handleSelectPlan}
        reasonMessage={pricingReason}
      />
      <ApiKeySettingsModal
        isOpen={showApiKeySettings}
        lang={appLang}
        onClose={() => setShowApiKeySettings(false)}
        onSaved={() => {
          setShowApiKeySettings(false);
          void getGeminiApiKeyStatus()
            .then((status) => setAiMode(status.aiMode))
            .catch((error: unknown) => {
              setErrorMessage(error instanceof Error ? error.message : "Could not load AI settings.");
            });
        }}
      />
    </div>
  );
}
