import { useRef, useState } from "react";
import {
  Check,
  Copy,
  FileUp,
  Loader2,
  Radio,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  Wand2,
} from "lucide-react";
import { EXPRESSIVE_TAGS, SINGLE_SAMPLES } from "../constants/voices";
import { getTranslations } from "../i18n/translations";
import type { AppLang, ScriptEnhanceAction, TtsModelId } from "../types";
import { CREDIT_COSTS } from "../utils/creditsStorage";
import { apiFetch, readJsonResponse } from "../utils/apiClient";

interface SingleSpeakerEditorProps {
  lang: AppLang;
  text: string;
  onTextChange: (value: string) => void;
  onLoadSample: (sample: (typeof SINGLE_SAMPLES)[number]) => void;
  onGenerate: () => void;
  onStreamToggle?: () => void;
  isStreaming?: boolean;
  isGenerating: boolean;
  maxChars: number;
  model: TtsModelId;
  canAfford: (cost: number) => boolean;
  onChargeCredits: (action: "script_enhance", label: string) => void;
  onOpenPricing: (reason?: string) => void;
}

export function SingleSpeakerEditor({
  lang,
  text,
  onTextChange,
  onLoadSample,
  onGenerate,
  onStreamToggle,
  isStreaming = false,
  isGenerating,
  maxChars,
  model,
  canAfford,
  onChargeCredits,
  onOpenPricing,
}: SingleSpeakerEditorProps) {
  const t = getTranslations(lang);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [previousText, setPreviousText] = useState<string | null>(null);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [enhanceError, setEnhanceError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showEnhanceMenu, setShowEnhanceMenu] = useState(false);

  const enhanceActions: Array<{ id: ScriptEnhanceAction; label: string }> = [
    { id: "polish", label: lang === "km" ? "កែអក្ខរាវិរុទ្ធ" : "Proofread & Polish" },
    { id: "news", label: lang === "km" ? "បែបព័ត៌មាន" : "News Anchor Style" },
    { id: "podcast", label: lang === "km" ? "បែបផតខាស" : "Podcast Conversational" },
    { id: "shorten", label: lang === "km" ? "សង្ខេបខ្លី" : "Shorten Script" },
    { id: "expand", label: lang === "km" ? "ពង្រីកអត្ថបទ" : "Expand Script" },
  ];

  const charCount = text.length;
  const trimmed = text.trim();
  const isOverLimit = charCount > maxChars;
  const estSeconds = trimmed ? Math.max(1, Math.round(trimmed.length / 11)) : 0;
  const ttsCost = model === "gemini-3.8-flash-tts" ? CREDIT_COSTS.single_studio : CREDIT_COSTS.single_lite;

  const handleUploadTxt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setPreviousText(text);
      onTextChange(content.slice(0, maxChars));
    } catch {
      setEnhanceError(lang === "km" ? "មិនអាចអានឯកសារអត្ថបទបានទេ។" : "Could not read text file.");
    }
    e.target.value = "";
  };

  const handleCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const insertTag = (tag: string) => {
    const el = textareaRef.current;
    if (!el) {
      onTextChange(`${text}${text.endsWith(" ") || !text ? "" : " "}${tag} `);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const prefix = text.slice(0, start);
    const suffix = text.slice(end);
    const spacerLeft = prefix && !prefix.endsWith(" ") ? " " : "";
    const spacerRight = suffix && !suffix.startsWith(" ") ? " " : " ";
    const next = `${prefix}${spacerLeft}${tag}${spacerRight}${suffix}`;
    onTextChange(next);
    setTimeout(() => {
      el.focus();
      const caret = (prefix + spacerLeft + tag + spacerRight).length;
      el.setSelectionRange(caret, caret);
    }, 0);
  };

  const handleEnhance = async (action: ScriptEnhanceAction) => {
    if (!trimmed || isEnhancing) return;
    setShowEnhanceMenu(false);

    if (!canAfford(CREDIT_COSTS.script_enhance)) {
      onOpenPricing(t.outOfCredits);
      return;
    }

    setEnhanceError(null);
    setIsEnhancing(true);

    try {
      const res = await apiFetch("/api/script/enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed, action }),
      });
      const data = await readJsonResponse<{ text?: string }>(res);
      if (!res.ok || !data.text) {
        throw new Error(data.error || "Could not polish script.");
      }
      onChargeCredits("script_enhance", lang === "km" ? "កែលម្អអត្ថបទ AI" : "AI Script Polish");
      setPreviousText(text);
      onTextChange(data.text);
    } catch (err) {
      setEnhanceError(err instanceof Error ? err.message : "Error enhancing script.");
    } finally {
      setIsEnhancing(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl flex flex-col">
      {/* Sample Templates + Utility Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-[#E5DDD5] dark:border-[#33251D]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[#6B5446] dark:text-[#BFA99A] mr-1">
            {t.samplesLabel}
          </span>
          {SINGLE_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                setPreviousText(text);
                onLoadSample(sample);
              }}
              className="px-2.5 py-1 rounded-md text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] bg-[#F2E9E1] dark:bg-[#2C2018] hover:bg-[#E5DDD5] dark:hover:bg-[#3B2B20] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === "km" ? sample.labelKm : sample.labelEn}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,text/plain"
            onChange={handleUploadTxt}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.loadTxt}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!text}
            aria-label={t.agentCopy}
            className="p-1.5 rounded-md text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] disabled:opacity-35 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          {previousText !== null && (
            <button
              type="button"
              onClick={() => {
                onTextChange(previousText);
                setPreviousText(null);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[#7C4A2D] dark:text-[#D0A480] hover:bg-[#FAF4EF] dark:hover:bg-[#2C2018] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.undo}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setPreviousText(text);
              onTextChange("");
            }}
            disabled={!text || isGenerating}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[#6B5446] dark:text-[#BFA99A] hover:text-[#DC2626] hover:bg-[#FEE2E2]/50 dark:hover:bg-[#3A1717] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.clear}</span>
          </button>
        </div>
      </div>

      {/* AI Script Helper + Expressive Tags Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 border-b border-[#EFE8E1] dark:border-[#2C2018] bg-[#FAF7F4] dark:bg-[#19110D]">
        <div className="flex flex-wrap items-center gap-1.5">
          {model === "gemini-3.8-flash-tts" ? (
            <>
              <span className="text-[11px] font-medium text-[#6B5446] dark:text-[#BFA99A] mr-0.5">
                {t.cuesLabel}
              </span>
              {EXPRESSIVE_TAGS.map((item) => (
                <button
                  key={item.tag}
                  type="button"
                  onClick={() => insertTag(item.tag)}
                  title={item.tag}
                  className="px-2 py-0.5 rounded bg-white dark:bg-[#261B14] border border-[#E5DDD5] dark:border-[#3A2B20] hover:bg-[#F2E9E1] dark:hover:bg-[#35261C] text-[11px] font-medium text-[#4C3A30] dark:text-[#D8C6B8] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {lang === "km" ? item.labelKm : item.labelEn}
                </button>
              ))}
            </>
          ) : (
            <span className="text-[11px] text-[#6B5446] dark:text-[#BFA99A]">{t.cueHint}</span>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowEnhanceMenu((prev) => !prev)}
            disabled={!trimmed || isEnhancing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#261B14] border border-[#D8CBBB] dark:border-[#423025] hover:border-[#7C4A2D] dark:hover:border-[#C28758] hover:text-[#7C4A2D] dark:hover:text-[#D0A480] text-xs font-medium text-[#261A14] dark:text-[#F4ECE4] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isEnhancing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t.enhancing}</span>
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                <span>{t.aiPolish}</span>
                <span className="font-mono text-[10px] text-[#6B5446] dark:text-[#BFA99A]">
                  -{CREDIT_COSTS.script_enhance}
                </span>
              </>
            )}
          </button>

          {showEnhanceMenu && (
            <div className="absolute right-0 mt-1.5 w-48 bg-white dark:bg-[#261B14] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-xl shadow-lg py-1 z-20">
              {enhanceActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => void handleEnhance(act.id)}
                  className="w-full text-left px-3.5 py-2 text-xs font-medium text-[#4C3A30] dark:text-[#E5DDD5] hover:bg-[#FAF4EF] dark:hover:bg-[#35261C] hover:text-[#7C4A2D] dark:hover:text-[#D0A480] transition-colors cursor-pointer"
                >
                  {act.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {enhanceError && (
        <div className="mx-5 mt-3 px-3 py-2 rounded-lg bg-[#FEF2F2] dark:bg-[#3A1717] border border-[#FECACA] dark:border-[#7F1D1D] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
          {enhanceError}
        </div>
      )}

      {/* Textarea */}
      <div className="p-5 flex-1 flex flex-col">
        <label htmlFor="tts-script-input" className="sr-only">
          {t.scriptPlaceholder}
        </label>
        <textarea
          ref={textareaRef}
          id="tts-script-input"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && trimmed && !isGenerating && !isOverLimit) {
              e.preventDefault();
              onGenerate();
            }
          }}
          placeholder={t.scriptPlaceholder}
          rows={9}
          className="w-full min-h-[210px] resize-y bg-transparent text-[16px] leading-[1.8] text-[#261A14] dark:text-[#F4ECE4] placeholder:text-[#9C8576] dark:placeholder:text-[#786153] focus:outline-none"
        />
      </div>

      {/* Bottom Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-t border-[#E5DDD5] dark:border-[#33251D] bg-[#FAF7F4] dark:bg-[#19110D] rounded-b-xl">
        <div className="flex items-center gap-2 text-xs text-[#6B5446] dark:text-[#BFA99A] tabular-nums">
          <span className={isOverLimit ? "text-[#DC2626] font-medium" : ""}>
            {charCount.toLocaleString()} / {maxChars.toLocaleString()} {t.chars}
          </span>
          {estSeconds > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{t.approxSec} {estSeconds} {t.secUnit}</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onStreamToggle && (
            <button
              type="button"
              onClick={onStreamToggle}
              disabled={!trimmed || isGenerating || isOverLimit}
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-lg border text-xs font-semibold disabled:opacity-45 disabled:pointer-events-none transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isStreaming
                  ? "bg-[#FEF2F2] dark:bg-[#3A1717] border-[#DC2626] text-[#DC2626] dark:text-[#FCA5A5]"
                  : "bg-white dark:bg-[#261B14] border-[#D8CBBB] dark:border-[#423025] text-[#4C3A30] dark:text-[#E5DDD5] hover:border-[#7C4A2D] hover:text-[#7C4A2D] dark:hover:text-[#D0A480]"
              }`}
            >
              {isStreaming ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{t.streaming}</span>
                </>
              ) : (
                <>
                  <Radio className="w-3.5 h-3.5" />
                  <span>{t.liveStream}</span>
                  <span className="font-mono text-[10px] opacity-70">-{CREDIT_COSTS.tts_stream}</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onGenerate}
            disabled={!trimmed || isGenerating || isOverLimit || isStreaming}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-lg bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-sm font-semibold disabled:opacity-45 disabled:pointer-events-none transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t.generating}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" />
                <span>{t.generate}</span>
                <span className="font-mono text-[11px] opacity-80">-{ttsCost}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
