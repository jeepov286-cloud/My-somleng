import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  Loader2,
  Mic,
  Play,
  Plus,
  Square,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import {
  buildVoiceStylePrompt,
  DEFAULT_VOICE_TRAITS,
  EMOTION_OPTIONS,
  LANGUAGE_OPTIONS,
  VOICE_OPTIONS,
} from "../constants/voices";
import type {
  AppLang,
  CustomVoiceProfile,
  CustomVoiceTraits,
  TtsApiResponse,
  VoiceAnalysisResponse,
  VoiceId,
} from "../types";
import { blobToBase64 } from "../utils/audioDsp";
import { base64ToBlob, formatDuration } from "../utils/audioStorage";
import { CREDIT_COSTS } from "../utils/creditsStorage";
import { apiFetch } from "../utils/apiClient";

interface VoiceCloneLabProps {
  lang: AppLang;
  customVoices: CustomVoiceProfile[];
  onSaveVoice: (profile: CustomVoiceProfile) => void;
  onDeleteVoice: (id: string) => void;
  onUseVoiceInStudio: (profile: CustomVoiceProfile) => void;
  canAfford: (cost: number) => boolean;
  onChargeCredits: (action: "voice_analyze" | "single_studio", label: string) => void;
  onOpenPricing: (reason?: string) => void;
}

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export function VoiceCloneLab({
  lang,
  customVoices,
  onSaveVoice,
  onDeleteVoice,
  onUseVoiceInStudio,
  canAfford,
  onChargeCredits,
  onOpenPricing,
}: VoiceCloneLabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const [sampleBlob, setSampleBlob] = useState<Blob | null>(null);
  const [sampleUrl, setSampleUrl] = useState<string | null>(null);
  const [sampleName, setSampleName] = useState<string>("");
  const [sampleSource, setSampleSource] = useState<"recorded" | "uploaded" | "designed">("designed");
  const [consentChecked, setConsentChecked] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micLevels, setMicLevels] = useState<number[]>(Array(20).fill(0.12));

  const [profileName, setProfileName] = useState("");
  const [baseVoice, setBaseVoice] = useState<VoiceId>("Kore");
  const [language, setLanguage] = useState("km-KH");
  const [descriptionKm, setDescriptionKm] = useState("");
  const [sampleTranscript, setSampleTranscript] = useState("");
  const [traits, setTraits] = useState<CustomVoiceTraits>(DEFAULT_VOICE_TRAITS);
  const [customStyleOverride, setCustomStyleOverride] = useState("");
  const [testText, setTestText] = useState(
    lang === "km"
      ? "សួស្តី! នេះគឺជាសំឡេងគំរូដែលបានរចនាឡើងផ្ទាល់ខ្លួននៅក្នុង សំឡេង AI។"
      : "Hello! This is a preview of your custom designed voice profile."
  );

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const generatedStylePrompt = customStyleOverride.trim() || buildVoiceStylePrompt(traits);

  useEffect(() => {
    return () => {
      if (sampleUrl) URL.revokeObjectURL(sampleUrl);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setNewSample = (blob: Blob, name: string, source: "recorded" | "uploaded") => {
    if (sampleUrl) URL.revokeObjectURL(sampleUrl);
    setSampleBlob(blob);
    setSampleUrl(URL.createObjectURL(blob));
    setSampleName(name);
    setSampleSource(source);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordedChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(recordedChunksRef.current, { type: finalMime });
        setNewSample(blob, "recorded-sample.webm", "recorded");
        stream.getTracks().forEach((t) => t.stop());
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        if (timerRef.current) window.clearInterval(timerRef.current);
        setMicLevels(Array(20).fill(0.12));
      };

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      const sourceNode = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      sourceNode.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(dataArray);
        const bars = Array.from({ length: 20 }, (_, i) => {
          const val = dataArray[i % dataArray.length] ?? 0;
          return Math.max(0.12, Math.min(1, val / 220));
        });
        setMicLevels(bars);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);

      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev >= 45) {
            recorder.stop();
            setIsRecording(false);
            return prev;
          }
          return prev + 1;
        });
      }, 1000);

      recorder.start();
      setIsRecording(true);
    } catch {
      setErrorMsg(
        lang === "km"
          ? "មិនអាចបើកមីក្រូហ្វូនបានទេ។ សូមអនុញ្ញាតសិទ្ធិ ឬបង្ហោះឯកសារសំឡេងជំនួស។"
          : "Microphone access denied. Please grant permission or upload an audio file."
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg(
        lang === "km"
          ? "ឯកសារសំឡេងធំពេក (អតិបរមា 8 MB)។"
          : "Audio file too large (max 8 MB)."
      );
      e.target.value = "";
      return;
    }
    setNewSample(file, file.name, "uploaded");
    e.target.value = "";
  };

  const handleAnalyzeSample = async () => {
    if (!sampleBlob) return;
    if (!consentChecked) {
      setErrorMsg(
        lang === "km"
          ? "សូមគូសធីកបញ្ជាក់សិទ្ធិប្រើប្រាស់សំឡេងគំរូ។"
          : "Please confirm you have permission to use this voice sample."
      );
      return;
    }
    if (!canAfford(CREDIT_COSTS.voice_analyze)) {
      onOpenPricing(
        lang === "km"
          ? "ក្រេឌីតមិនគ្រប់គ្រាន់សម្រាប់វិភាគសំឡេងទេ។"
          : "Not enough credits to analyze voice sample."
      );
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsAnalyzing(true);

    try {
      const audioBase64 = await blobToBase64(sampleBlob);
      const mimeType = sampleBlob.type.split(";")[0] || "audio/wav";

      const res = await apiFetch("/api/voice/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64, mimeType }),
      });

      const data = (await res.json()) as Partial<VoiceAnalysisResponse> & { error?: string };
      if (!res.ok || !data.baseVoice) {
        throw new Error(data.error || "Could not analyze voice sample.");
      }

      onChargeCredits("voice_analyze", lang === "km" ? "វិភាគ Clone សំឡេង" : "Voice Clone Analysis");

      setBaseVoice(data.baseVoice);
      if (data.suggestedName) setProfileName(data.suggestedName);
      if (data.language) {
        const matched = LANGUAGE_OPTIONS.some((l) => l.code === data.language);
        setLanguage(matched ? data.language : "km-KH");
      }
      setDescriptionKm(
        `${data.genderImpressionKm ?? ""} · ${data.ageImpressionKm ?? ""} — ${data.descriptionKm ?? ""}`.replace(/^ · /, "")
      );
      setSampleTranscript(data.sampleTranscript || "");
      if (data.traits) {
        setTraits({
          pitch: data.traits.pitch ?? 0,
          pace: data.traits.pace ?? 0,
          warmth: data.traits.warmth ?? 60,
          energy: data.traits.energy ?? 55,
          expressiveness: data.traits.expressiveness ?? 60,
          clarity: data.traits.clarity ?? 80,
          emotion: data.traits.emotion || "warm",
          ageImpression: data.traits.ageImpression || "adult",
          accentNote: "",
        });
      }
      setCustomStyleOverride(data.stylePrompt || "");
      setSuccessMsg(
        lang === "km"
          ? "វិភាគស្ទីលសំឡេងជោគជ័យ! អ្នកអាចសាកល្បងសំឡេង ឬរក្សាទុកបាន។"
          : "Voice style analyzed successfully! You can preview or save it now."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error analyzing sample.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleTestVoice = async () => {
    const trimmed = testText.trim();
    if (!trimmed || isPreviewing) return;
    if (!canAfford(CREDIT_COSTS.single_studio)) {
      onOpenPricing(
        lang === "km"
          ? "ក្រេឌីតមិនគ្រប់គ្រាន់សម្រាប់សាកល្បងសំឡេងទេ។"
          : "Not enough credits to preview this voice."
      );
      return;
    }

    setErrorMsg(null);
    setIsPreviewing(true);

    try {
      const res = await apiFetch("/api/tts/single", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          voice: baseVoice,
          language,
          style: generatedStylePrompt,
          model: "gemini-3.8-flash-tts",
        }),
      });
      const data = (await res.json()) as Partial<TtsApiResponse> & { error?: string };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || "Failed to generate preview.");
      }

      onChargeCredits("single_studio", lang === "km" ? "សាកល្បងសំឡេង Clone" : "Custom Voice Preview");

      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const blob = base64ToBlob(data.audioBase64, data.mimeType || "audio/wav");
      const nextUrl = URL.createObjectURL(blob);
      setPreviewUrl(nextUrl);
      setTimeout(() => {
        void previewAudioRef.current?.play().catch(() => {});
      }, 60);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error generating preview.");
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleSaveProfile = () => {
    const finalName = profileName.trim() || `Custom Voice ${customVoices.length + 1}`;
    const profile: CustomVoiceProfile = {
      id: `cv-${Date.now()}`,
      name: finalName,
      baseVoice,
      language,
      stylePrompt: generatedStylePrompt,
      descriptionKm:
        descriptionKm.trim() ||
        `${VOICE_OPTIONS.find((v) => v.id === baseVoice)?.labelEn || baseVoice} Voice Design`,
      source: sampleBlob ? sampleSource : "designed",
      sourceFileName: sampleName || undefined,
      sampleTranscript: sampleTranscript || undefined,
      traits: { ...traits },
      createdAt: Date.now(),
    };
    onSaveVoice(profile);
    setSuccessMsg(
      lang === "km"
        ? `បានរក្សាទុក «${finalName}» រួចរាល់!`
        : `Saved "${finalName}" to your custom voices library!`
    );
  };

  const loadExistingProfile = (profile: CustomVoiceProfile) => {
    setProfileName(profile.name);
    setBaseVoice(profile.baseVoice);
    setLanguage(profile.language);
    setDescriptionKm(profile.descriptionKm);
    setSampleTranscript(profile.sampleTranscript || "");
    setTraits(profile.traits);
    setCustomStyleOverride(profile.stylePrompt);
    setSampleSource(profile.source);
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const updateTrait = <K extends keyof CustomVoiceTraits>(key: K, value: CustomVoiceTraits[K]) => {
    setTraits((prev) => ({ ...prev, [key]: value }));
    setCustomStyleOverride("");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
      <div className="space-y-5 min-w-0">
        {/* Step 1: Sample Input */}
        <section className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#261A14] dark:text-[#F4ECE4]">
              {lang === "km"
                ? "១. ថត ឬបង្ហោះសំឡេងគំរូ (AI Voice Style Clone)"
                : "1. Record or Upload a Voice Sample"}
            </h2>
            <p className="text-xs text-[#6B5446] dark:text-[#BFA99A] mt-1 leading-relaxed">
              {lang === "km"
                ? "AI នឹងវិភាគសម្លេង ល្បឿន កម្ពស់សំឡេង និងអារម្មណ៍ពីសំឡេងគំរូ (៥–៣០ វិនាទី) ដើម្បីរចនាស្ទីលសំឡេង AI ស្រដៀងគ្នា (Voice Design & Style Match មិនមែនការចម្លងជីវមាត្រ 1:1 ទេ)។"
                : "AI analyzes pitch, pace, warmth, and delivery from a 5–30s clip to build a closely matched custom persona (Voice Design & Style Match, not biometric 1:1 voiceprint cloning)."}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Record */}
            <div className="border border-[#E5DDD5] dark:border-[#33251D] rounded-xl p-4 bg-[#FAF7F4] dark:bg-[#140E0B] flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#261A14] dark:text-[#F4ECE4]">
                  {lang === "km" ? "ថតតាមមីក្រូហ្វូន" : "Record Microphone"}
                </span>
                <span className="font-mono text-xs text-[#6B5446] dark:text-[#BFA99A] tabular-nums">
                  {formatDuration(recordSeconds)}
                </span>
              </div>

              <div className="h-10 flex items-center gap-1 px-1">
                {micLevels.map((lv, i) => (
                  <div
                    key={i}
                    style={{ height: `${Math.round(lv * 100)}%` }}
                    className={`flex-1 rounded-full transition-all duration-75 ${
                      isRecording ? "bg-[#DC2626]" : "bg-[#D8CBBB] dark:bg-[#4A3629]"
                    }`}
                  />
                ))}
              </div>

              {isRecording ? (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{lang === "km" ? "បញ្ឈប់ការថត" : "Stop Recording"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#261A14] dark:bg-[#C28758] hover:bg-[#3D2A20] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-xs font-semibold cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>{lang === "km" ? "ចាប់ផ្ដើមថតសំឡេង" : "Start Recording"}</span>
                </button>
              )}
            </div>

            {/* Upload */}
            <div className="border border-dashed border-[#D8CBBB] dark:border-[#4A3629] rounded-xl p-4 bg-[#FAF7F4] dark:bg-[#140E0B] flex flex-col justify-between gap-3">
              <div>
                <span className="text-sm font-medium text-[#261A14] dark:text-[#F4ECE4]">
                  {lang === "km" ? "បង្ហោះឯកសារសំឡេង" : "Upload Audio File"}
                </span>
                <p className="text-xs text-[#6B5446] dark:text-[#BFA99A] mt-1">
                  MP3, WAV, M4A, OGG, WebM (max 8 MB)
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white dark:bg-[#261B14] border border-[#D8CBBB] dark:border-[#423025] hover:bg-[#F2E9E1] dark:hover:bg-[#35261C] text-[#261A14] dark:text-[#F4ECE4] text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{lang === "km" ? "ជ្រើសរើសឯកសារសំឡេង" : "Choose Audio File"}</span>
              </button>
            </div>
          </div>

          {sampleUrl && (
            <div className="p-4 rounded-xl bg-[#FAF4EF] dark:bg-[#261B14] border border-[#E5DDD5] dark:border-[#3A2B20] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[#261A14] dark:text-[#F4ECE4] min-w-0">
                  <AudioLines className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480] shrink-0" />
                  <span className="truncate">{sampleName || "sample"}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (sampleUrl) URL.revokeObjectURL(sampleUrl);
                    setSampleUrl(null);
                    setSampleBlob(null);
                    setSampleName("");
                  }}
                  className="text-xs text-[#6B5446] dark:text-[#BFA99A] hover:text-[#DC2626] cursor-pointer"
                >
                  {lang === "km" ? "លុបចេញ" : "Remove"}
                </button>
              </div>

              <audio controls src={sampleUrl} className="w-full h-9" />

              <label className="flex items-start gap-2.5 text-xs text-[#4C3A30] dark:text-[#D8C6B8] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 rounded accent-[#7C4A2D] dark:accent-[#C28758]"
                />
                <span>
                  {lang === "km"
                    ? "ខ្ញុំបញ្ជាក់ថាសំឡេងគំរូនេះជាសំឡេងរបស់ខ្ញុំផ្ទាល់ ឬខ្ញុំមានការអនុញ្ញាតពីម្ចាស់សំឡេង។"
                    : "I confirm this voice sample is my own or I have permission from the speaker."}
                </span>
              </label>

              <button
                type="button"
                onClick={() => void handleAnalyzeSample()}
                disabled={isAnalyzing || !consentChecked}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-sm font-semibold disabled:opacity-45 cursor-pointer"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{lang === "km" ? "កំពុងវិភាគ..." : "Analyzing..."}</span>
                  </>
                ) : (
                  <>
                    <AudioLines className="w-4 h-4" />
                    <span>{lang === "km" ? "វិភាគស្ទីលសំឡេង" : "Analyze Voice Style"}</span>
                    <span className="font-mono text-[11px] opacity-80">-{CREDIT_COSTS.voice_analyze}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {sampleTranscript && (
            <div className="px-4 py-3 rounded-lg bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#33251D] text-xs text-[#4C3A30] dark:text-[#D8C6B8]">
              <span className="font-semibold text-[#261A14] dark:text-[#F4ECE4]">
                {lang === "km" ? "អត្ថបទដែល AI ស្តាប់បាន៖ " : "Detected transcript: "}
              </span>
              {sampleTranscript}
            </div>
          )}
        </section>

        {/* Step 2: Voice Design */}
        <section className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#261A14] dark:text-[#F4ECE4]">
              {lang === "km"
                ? "២. កែតម្រូវបុគ្គលិកលក្ខណៈសំឡេង (Voice Design)"
                : "2. Fine-Tune Voice Persona"}
            </h2>
            <button
              type="button"
              onClick={() => {
                setTraits(DEFAULT_VOICE_TRAITS);
                setCustomStyleOverride("");
              }}
              className="text-xs font-medium text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4] cursor-pointer"
            >
              {lang === "km" ? "កំណត់ដើមវិញ" : "Reset"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] mb-1">
                {lang === "km" ? "ឈ្មោះសំឡេង" : "Profile Name"}
              </label>
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder={lang === "km" ? "ឧ. សំឡេងខ្ញុំ" : "e.g. My Voice"}
                maxLength={40}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#261A14] dark:text-[#F4ECE4] focus:outline-none focus:ring-2 focus:ring-[#7C4A2D]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] mb-1">
                {lang === "km" ? "សំឡេងមូលដ្ឋាន" : "Base Voice"}
              </label>
              <select
                value={baseVoice}
                onChange={(e) => setBaseVoice(e.target.value as VoiceId)}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#261A14] dark:text-[#F4ECE4] focus:outline-none cursor-pointer"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {lang === "km" ? `${v.labelKm} (${v.labelEn} · ${v.genderKm})` : `${v.labelEn} · ${v.genderEn}`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] mb-1">
                {lang === "km" ? "ភាសាគោល" : "Language"}
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#261A14] dark:text-[#F4ECE4] focus:outline-none cursor-pointer"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {lang === "km" ? l.labelKm : l.nativeLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
            <TraitSlider label="Pitch" leftLabel={lang === "km" ? "ធ្ងន់" : "Deep"} rightLabel={lang === "km" ? "ខ្ពស់" : "High"} value={traits.pitch} min={-100} max={100} onChange={(v) => updateTrait("pitch", v)} />
            <TraitSlider label="Pace" leftLabel={lang === "km" ? "យឺត" : "Slow"} rightLabel={lang === "km" ? "លឿន" : "Fast"} value={traits.pace} min={-100} max={100} onChange={(v) => updateTrait("pace", v)} />
            <TraitSlider label="Warmth" leftLabel={lang === "km" ? "មុត" : "Crisp"} rightLabel={lang === "km" ? "កក់ក្ដៅ" : "Warm"} value={traits.warmth} min={0} max={100} onChange={(v) => updateTrait("warmth", v)} />
            <TraitSlider label="Energy" leftLabel={lang === "km" ? "ស្ងប់" : "Calm"} rightLabel={lang === "km" ? "ស្វាហាប់" : "Vibrant"} value={traits.energy} min={0} max={100} onChange={(v) => updateTrait("energy", v)} />
            <TraitSlider label="Expressiveness" leftLabel={lang === "km" ? "រាបស្មើ" : "Even"} rightLabel={lang === "km" ? "រស់រវើក" : "Rich"} value={traits.expressiveness} min={0} max={100} onChange={(v) => updateTrait("expressiveness", v)} />
            <TraitSlider label="Clarity" leftLabel={lang === "km" ? "ធម្មជាតិ" : "Natural"} rightLabel={lang === "km" ? "ច្បាស់ខ្លាំង" : "Crisp"} value={traits.clarity} min={0} max={100} onChange={(v) => updateTrait("clarity", v)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] mb-1.5">
                {lang === "km" ? "អារម្មណ៍ចម្បង" : "Emotion"}
              </label>
              <select
                value={traits.emotion}
                onChange={(e) => updateTrait("emotion", e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#261A14] dark:text-[#F4ECE4] cursor-pointer"
              >
                {EMOTION_OPTIONS.map((em) => (
                  <option key={em.id} value={em.id}>
                    {em.labelKm}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] mb-1.5">
                {lang === "km" ? "អាយុសំឡេង" : "Age Impression"}
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2E9E1] dark:bg-[#140E0B] rounded-lg">
                {(
                  [
                    { id: "young", km: "វ័យក្មេង", en: "Young" },
                    { id: "adult", km: "មជ្ឈិម", en: "Adult" },
                    { id: "mature", km: "ចាស់ទុំ", en: "Mature" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateTrait("ageImpression", item.id)}
                    className={`py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      traits.ageImpression === item.id
                        ? "bg-white dark:bg-[#2C2018] text-[#261A14] dark:text-[#F4ECE4] shadow-xs"
                        : "text-[#6B5446] dark:text-[#BFA99A]"
                    }`}
                  >
                    {lang === "km" ? item.km : item.en}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="voice-design-prompt" className="block text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] mb-1.5">
              Voice Design Prompt
            </label>
            <textarea
              id="voice-design-prompt"
              rows={2}
              value={customStyleOverride || generatedStylePrompt}
              onChange={(e) => setCustomStyleOverride(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono leading-relaxed bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#4C3A30] dark:text-[#D8C6B8] focus:outline-none focus:ring-2 focus:ring-[#7C4A2D]/30"
            />
          </div>

          <div className="pt-4 border-t border-[#E5DDD5] dark:border-[#33251D] space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={testText}
                onChange={(e) => setTestText(e.target.value)}
                className="flex-1 px-3 py-2 text-sm bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#261A14] dark:text-[#F4ECE4] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleTestVoice()}
                disabled={isPreviewing || !testText.trim()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#261A14] dark:bg-[#C28758] hover:bg-[#3D2A20] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-xs font-semibold disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isPreviewing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                <span>{lang === "km" ? "សាកល្បងសំឡេង" : "Preview Voice"}</span>
                <span className="font-mono text-[10px] opacity-80">-{CREDIT_COSTS.single_studio}</span>
              </button>
            </div>
            {previewUrl && <audio ref={previewAudioRef} controls src={previewUrl} className="w-full h-10" />}
          </div>

          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] dark:bg-[#3A1717] border border-[#FECACA] dark:border-[#7F1D1D] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#FAF4EF] dark:bg-[#2B1F16] border border-[#E3C8B0] dark:border-[#5C3E2A] text-xs text-[#7C4A2D] dark:text-[#E3C8B0]">
              <Check className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={handleSaveProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === "km" ? "រក្សាទុកសំឡេងផ្ទាល់ខ្លួន" : "Save Custom Voice"}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Right Column: Library */}
      <aside className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl divide-y divide-[#E5DDD5] dark:divide-[#33251D]">
        <div className="p-5 flex items-baseline justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#261A14] dark:text-[#F4ECE4]">
              {lang === "km" ? "បណ្ណាល័យសំឡេងផ្ទាល់ខ្លួន" : "Saved Custom Voices"}
            </h2>
            <p className="text-xs text-[#6B5446] dark:text-[#BFA99A] mt-0.5">
              {lang === "km" ? "រក្សាទុកលើឧបករណ៍" : "Stored locally"}
            </p>
          </div>
          <span className="text-xs text-[#6B5446] dark:text-[#BFA99A] tabular-nums">{customVoices.length}</span>
        </div>

        {customVoices.length === 0 ? (
          <div className="p-8 text-center">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#F2E9E1] dark:bg-[#2C2018] text-[#7C4A2D] dark:text-[#D0A480] mb-3">
              <Volume2 className="w-5 h-5" />
            </div>
            <p className="text-xs text-[#6B5446] dark:text-[#BFA99A] leading-relaxed">
              {lang === "km"
                ? "មិនទាន់មានសំឡេងផ្ទាល់ខ្លួនទេ។ ថត ឬរចនាសំឡេង រួចចុចរក្សាទុក។"
                : "No custom voices yet. Record a sample or adjust sliders and click Save."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EFE8E1] dark:divide-[#2C2018]">
            {customVoices.map((profile) => (
              <div key={profile.id} className="p-4 space-y-2.5 hover:bg-[#FAF7F4] dark:hover:bg-[#241A13] transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => loadExistingProfile(profile)}
                    className="text-left min-w-0 cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-[#261A14] dark:text-[#F4ECE4] truncate hover:text-[#7C4A2D] dark:hover:text-[#D0A480]">
                      {profile.name}
                    </p>
                    <p className="text-xs text-[#6B5446] dark:text-[#BFA99A] mt-0.5">
                      {profile.baseVoice} · {profile.source}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteVoice(profile.id)}
                    aria-label="Delete voice"
                    className="p-1.5 rounded-lg text-[#9C8576] hover:text-[#DC2626] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-[#6B5446] dark:text-[#C7B2A3] line-clamp-2">{profile.descriptionKm}</p>
                <button
                  type="button"
                  onClick={() => onUseVoiceInStudio(profile)}
                  className="w-full py-1.5 px-3 rounded-lg bg-[#7C4A2D]/10 dark:bg-[#C28758]/15 hover:bg-[#7C4A2D]/15 dark:hover:bg-[#C28758]/25 text-[#7C4A2D] dark:text-[#E3C8B0] text-xs font-semibold cursor-pointer"
                >
                  {lang === "km" ? "ប្រើសំឡេងនេះក្នុងស្ទូឌីយោ" : "Use in Studio"}
                </button>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}

interface TraitSliderProps {
  label: string;
  leftLabel: string;
  rightLabel: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

function TraitSlider({ label, leftLabel, rightLabel, value, min, max, onChange }: TraitSliderProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#4C3A30] dark:text-[#D8C6B8]">{label}</span>
        <span className="font-mono text-[#7C4A2D] dark:text-[#D0A480] tabular-nums">{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#7C4A2D] dark:accent-[#C28758] cursor-pointer"
      />
      <div className="flex items-center justify-between text-[11px] text-[#9C8576] dark:text-[#8E7565]">
        <span>{leftLabel}</span>
        <span>{rightLabel}</span>
      </div>
    </div>
  );
}
