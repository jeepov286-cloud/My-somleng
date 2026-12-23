import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  Copy,
  FileDown,
  FileText,
  Loader2,
  Mic,
  Send,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { LANGUAGE_OPTIONS } from "../constants/voices";
import { getTranslations } from "../i18n/translations";
import type { AppLang, CreditAction, TranscribeApiResponse } from "../types";
import { blobToBase64, downloadBlob } from "../utils/audioDsp";
import { CREDIT_COSTS } from "../utils/creditsStorage";
import { apiFetch, readJsonResponse } from "../utils/apiClient";

interface AudioTranscribeViewProps {
  lang: AppLang;
  canAfford: (cost: number) => boolean;
  onChargeCredits: (action: CreditAction, label: string) => void;
  onOpenPricing: (reason?: string) => void;
  onSendToTts: (text: string) => void;
}

const MAX_BYTES = 8 * 1024 * 1024;

export function AudioTranscribeView({
  lang,
  canAfford,
  onChargeCredits,
  onOpenPricing,
  onSendToTts,
}: AudioTranscribeViewProps) {
  const t = getTranslations(lang);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [languageHint, setLanguageHint] = useState("auto");
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const setSelectedAudio = (blob: Blob, name: string) => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(blob);
    setAudioUrl(URL.createObjectURL(blob));
    setFileName(name);
    setErrorMsg(null);
  };

  const startRecording = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType.split(";")[0] });
        setSelectedAudio(blob, `recording-${Date.now()}.webm`);
        stream.getTracks().forEach((tr) => tr.stop());
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecordSeconds(0);
      setIsRecording(true);
    } catch {
      setErrorMsg(
        lang === "km"
          ? "មិនអាចបើកមីក្រូហ្វូនបានទេ។ សូមអនុញ្ញាត Microphone ក្នុងកម្មវិធីរុករក ឬបង្ហោះឯកសារសំឡេងជំនួស។"
          : "Could not access microphone. Please allow mic permission or upload an audio file."
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setErrorMsg(
        lang === "km"
          ? "ឯកសារធំពេក (អតិបរមា 8 MB)។ សូមជ្រើសរើសឃ្លីបខ្លីជាងនេះ។"
          : "File is too large (max 8 MB)."
      );
      e.target.value = "";
      return;
    }
    setSelectedAudio(file, file.name);
    e.target.value = "";
  };

  const handleTranscribe = async () => {
    if (!audioBlob || isTranscribing) return;
    if (!canAfford(CREDIT_COSTS.transcribe)) {
      onOpenPricing(t.outOfCredits);
      return;
    }

    setErrorMsg(null);
    setIsTranscribing(true);

    try {
      const base64 = await blobToBase64(audioBlob);
      const res = await apiFetch("/api/audio/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: audioBlob.type || "audio/wav",
          languageHint,
        }),
      });
      const data = await readJsonResponse<Partial<TranscribeApiResponse>>(res);
      if (!res.ok || !data.text) {
        throw new Error(data.error || "Transcription failed.");
      }

      onChargeCredits("transcribe", "HD Audio Transcribe");
      setTranscript(data.text);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not transcribe audio.");
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleCopy = async () => {
    if (!transcript) return;
    try {
      await navigator.clipboard.writeText(transcript);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleDownloadTxt = () => {
    if (!transcript) return;
    const blob = new Blob([transcript], { type: "text/plain;charset=utf-8" });
    downloadBlob(blob, "my-somleng-transcript.txt");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
      {/* Left: Record / Upload Card */}
      <div className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#FAF4EF] dark:bg-[#2C1F16] text-[#7C4A2D] dark:text-[#D0A480]">
            <AudioLines className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[#261A14] dark:text-[#F4ECE4]">
              {lang === "km" ? "បញ្ចូលសំឡេង (Audio Input)" : "Audio Input"}
            </h2>
            <p className="text-[11px] text-[#6B5446] dark:text-[#BFA99A]">
              Gemini 3.5 Transcribe HD · Max 8 MB
            </p>
          </div>
        </div>

        {/* Language Hint */}
        <div>
          <label htmlFor="transcribe-lang" className="block text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] mb-1.5">
            {lang === "km" ? "ភាសាសំឡេង (ជាជម្រើស)" : "Spoken Language Hint"}
          </label>
          <select
            id="transcribe-lang"
            value={languageHint}
            onChange={(e) => setLanguageHint(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#261A14] dark:text-[#F4ECE4] focus:outline-none focus:ring-2 focus:ring-[#7C4A2D]/30 cursor-pointer"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {lang === "km" ? `${opt.labelKm} — ${opt.nativeLabel}` : `${opt.nativeLabel} — ${opt.labelKm}`}
              </option>
            ))}
          </select>
        </div>

        {/* Record / Upload Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          {isRecording ? (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              <span className="tabular-nums">{recordSeconds}s · {lang === "km" ? "ឈប់ថត" : "Stop"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startRecording()}
              className="inline-flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>{lang === "km" ? "ថតសំឡេង" : "Record Mic"}</span>
            </button>
          )}

          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            onChange={handleUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-[#F2E9E1] dark:bg-[#2C2018] hover:bg-[#E5DDD5] dark:hover:bg-[#3A2B20] text-[#261A14] dark:text-[#F4ECE4] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{lang === "km" ? "បង្ហោះឯកសារ" : "Upload Audio"}</span>
          </button>
        </div>

        {/* Selected Audio Preview */}
        {audioUrl && (
          <div className="p-3 rounded-xl bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#33251D] space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium text-[#261A14] dark:text-[#F4ECE4]">{fileName}</span>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(audioUrl);
                  setAudioUrl(null);
                  setAudioBlob(null);
                  setFileName("");
                }}
                aria-label="Remove audio"
                className="p-1 rounded text-[#9C8576] hover:text-[#DC2626] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <audio src={audioUrl} controls className="w-full h-9" />
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleTranscribe()}
          disabled={!audioBlob || isTranscribing}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#261A14] hover:bg-[#3D2A20] dark:bg-[#F4ECE4] dark:hover:bg-white text-white dark:text-[#1F1611] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
        >
          {isTranscribing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{lang === "km" ? "កំពុងបំប្លែងជាអក្សរ..." : "Transcribing..."}</span>
            </>
          ) : (
            <>
              <FileText className="w-4 h-4" />
              <span>{lang === "km" ? "បំប្លែងសំឡេងជាអក្សរ" : "Transcribe to Text"}</span>
              <span className="font-mono text-[11px] opacity-75">-{CREDIT_COSTS.transcribe}</span>
            </>
          )}
        </button>

        {errorMsg && (
          <p className="text-xs text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#3A1717] border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg px-3 py-2">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Right: Transcript Editor */}
      <div className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-[#E5DDD5] dark:border-[#33251D] bg-[#FAF7F4] dark:bg-[#19110D] rounded-t-xl">
          <h2 className="text-sm font-semibold text-[#261A14] dark:text-[#F4ECE4] flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
            <span>{lang === "km" ? "លទ្ធផលអត្ថបទ (Transcript)" : "Transcript Output"}</span>
          </h2>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!transcript}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#3A2B20] text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] disabled:opacity-40 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{t.agentCopy}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              disabled={!transcript}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5DDD5] dark:border-[#3A2B20] text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] disabled:opacity-40 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>.txt</span>
            </button>
          </div>
        </div>

        <div className="p-5 flex-1">
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            rows={10}
            placeholder={
              lang === "km"
                ? "អត្ថបទដែល AI បំប្លែងពីសំឡេងនឹងបង្ហាញនៅទីនេះ... អ្នកអាចកែសម្រួល រួចចុច «ផ្ញើទៅអានទោល» ដើម្បីបង្កើតសំឡេង HD ឡើងវិញ។"
                : "Transcribed text will appear here. You can edit it or send it straight to the Single TTS Editor to re-voice in HD."
            }
            className="w-full min-h-[220px] resize-y bg-transparent text-[16px] leading-[1.8] text-[#261A14] dark:text-[#F4ECE4] placeholder:text-[#9C8576] dark:placeholder:text-[#786153] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-[#E5DDD5] dark:border-[#33251D] bg-[#FAF7F4] dark:bg-[#19110D] rounded-b-xl">
          <span className="text-xs text-[#6B5446] dark:text-[#BFA99A] tabular-nums">
            {transcript.length.toLocaleString()} {t.chars}
          </span>
          <button
            type="button"
            onClick={() => onSendToTts(transcript)}
            disabled={!transcript.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{t.agentSendToTts}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
