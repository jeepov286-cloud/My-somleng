import { useState } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Copy,
  FileDown,
  Loader2,
  Plus,
  Trash2,
  Users,
  Volume2,
} from "lucide-react";
import { EXPRESSIVE_TAGS, VOICE_OPTIONS } from "../constants/voices";
import { getTranslations } from "../i18n/translations";
import type { AppLang, CustomVoiceProfile, DialogueLine, SpeakerProfile, VoiceId } from "../types";
import { downloadBlob } from "../utils/audioDsp";
import { CREDIT_COSTS } from "../utils/creditsStorage";

interface DialogueEditorProps {
  lang: AppLang;
  speakers: SpeakerProfile[];
  onSpeakersChange: (speakers: SpeakerProfile[]) => void;
  lines: DialogueLine[];
  onLinesChange: (lines: DialogueLine[]) => void;
  customVoices: CustomVoiceProfile[];
  onLoadSample: () => void;
  onGenerate: () => void;
  isGenerating: boolean;
}

export function DialogueEditor({
  lang,
  speakers,
  onSpeakersChange,
  lines,
  onLinesChange,
  customVoices,
  onLoadSample,
  onGenerate,
  isGenerating,
}: DialogueEditorProps) {
  const t = getTranslations(lang);
  const [focusedLineId, setFocusedLineId] = useState<string | null>(lines[0]?.id ?? null);

  const updateSpeaker = (id: "A" | "B", patch: Partial<SpeakerProfile>) => {
    onSpeakersChange(speakers.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleVoiceSelectChange = (speakerId: "A" | "B", value: string) => {
    if (value.startsWith("custom:")) {
      const cvId = value.slice(7);
      const found = customVoices.find((c) => c.id === cvId);
      if (found) {
        updateSpeaker(speakerId, {
          voice: found.baseVoice,
          customVoiceId: found.id,
          style: found.stylePrompt,
        });
      }
      return;
    }
    updateSpeaker(speakerId, {
      voice: value as VoiceId,
      customVoiceId: undefined,
    });
  };

  const updateLine = (id: string, patch: Partial<DialogueLine>) => {
    onLinesChange(lines.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  };

  const addLine = (speakerId?: "A" | "B") => {
    if (lines.length >= 40) return;
    const last = lines[lines.length - 1];
    const nextSpeaker = speakerId ?? (last?.speakerId === "A" ? "B" : "A");
    const newId = `line-${Date.now()}`;
    onLinesChange([...lines, { id: newId, speakerId: nextSpeaker, text: "" }]);
    setFocusedLineId(newId);
  };

  const duplicateLine = (index: number) => {
    if (lines.length >= 40) return;
    const source = lines[index];
    const copy: DialogueLine = {
      id: `line-${Date.now()}`,
      speakerId: source.speakerId,
      text: source.text,
    };
    const next = [...lines];
    next.splice(index + 1, 0, copy);
    onLinesChange(next);
  };

  const moveLine = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= lines.length) return;
    const next = [...lines];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onLinesChange(next);
  };

  const swapAllSpeakers = () => {
    onLinesChange(
      lines.map((line) => ({
        ...line,
        speakerId: line.speakerId === "A" ? "B" : "A",
      }))
    );
  };

  const removeLine = (id: string) => {
    if (lines.length <= 1) return;
    onLinesChange(lines.filter((line) => line.id !== id));
  };

  const insertTag = (tag: string) => {
    const targetId =
      focusedLineId && lines.some((l) => l.id === focusedLineId)
        ? focusedLineId
        : lines[lines.length - 1]?.id;
    if (!targetId) return;
    onLinesChange(
      lines.map((line) =>
        line.id === targetId
          ? {
              ...line,
              text: `${line.text}${line.text.endsWith(" ") || !line.text ? "" : " "}${tag} `,
            }
          : line
      )
    );
  };

  const handleExportScript = () => {
    const speakerMap = new Map(speakers.map((s) => [s.id, s.name || s.id]));
    const body = lines
      .map((l) => `${speakerMap.get(l.speakerId) || l.speakerId}: ${l.text.trim()}`)
      .join("\n\n");
    const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
    downloadBlob(blob, "dialogue-script.txt");
  };

  const totalChars = lines.reduce((sum, l) => sum + l.text.trim().length, 0);
  const hasContent = lines.some((l) => l.text.trim().length > 0);

  return (
    <div className="space-y-5">
      {/* Speaker Profiles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {speakers.map((speaker, idx) => {
          const selectValue = speaker.customVoiceId
            ? `custom:${speaker.customVoiceId}`
            : speaker.voice;
          return (
            <div
              key={speaker.id}
              className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#261A14] dark:text-[#F4ECE4]">
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-mono font-medium ${
                      idx === 0
                        ? "bg-[#7C4A2D]/15 dark:bg-[#C28758]/20 text-[#7C4A2D] dark:text-[#E3C8B0]"
                        : "bg-[#4C2D1B]/15 dark:bg-[#9F643C]/25 text-[#4C2D1B] dark:text-[#D0A480]"
                    }`}
                  >
                    {speaker.id}
                  </span>
                  <span>{t.speaker} {idx + 1}</span>
                </div>

                <select
                  aria-label={`${t.speaker} ${idx + 1}`}
                  value={selectValue}
                  onChange={(e) => handleVoiceSelectChange(speaker.id, e.target.value)}
                  className="text-xs font-medium text-[#261A14] dark:text-[#F4ECE4] bg-[#F2E9E1] dark:bg-[#140E0B] border border-transparent hover:border-[#D8CBBB] dark:hover:border-[#4A3629] rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#7C4A2D]/30 cursor-pointer max-w-[220px]"
                >
                  <optgroup label={t.studioVoices}>
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {lang === "km" ? `${v.labelKm} (${v.labelEn} · ${v.genderKm})` : `${v.labelEn} · ${v.genderEn}`}
                      </option>
                    ))}
                  </optgroup>
                  {customVoices.length > 0 && (
                    <optgroup label={t.customVoicesTitle}>
                      {customVoices.map((cv) => (
                        <option key={cv.id} value={`custom:${cv.id}`}>
                          {cv.name} ({cv.baseVoice})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#6B5446] dark:text-[#BFA99A] mb-1">
                    {t.nameLatin}
                  </label>
                  <input
                    type="text"
                    value={speaker.name}
                    onChange={(e) => updateSpeaker(speaker.id, { name: e.target.value })}
                    maxLength={32}
                    className="w-full px-3 py-1.5 text-sm bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#261A14] dark:text-[#F4ECE4] focus:outline-none focus:ring-2 focus:ring-[#7C4A2D]/30 focus:border-[#7C4A2D]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#6B5446] dark:text-[#BFA99A] mb-1">
                    {t.speakingStyle}
                  </label>
                  <input
                    type="text"
                    value={speaker.style}
                    onChange={(e) => updateSpeaker(speaker.id, { style: e.target.value })}
                    placeholder="Warm podcast host"
                    maxLength={300}
                    className="w-full px-3 py-1.5 text-sm bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#261A14] dark:text-[#F4ECE4] placeholder:text-[#9C8576] dark:placeholder:text-[#786153] focus:outline-none focus:ring-2 focus:ring-[#7C4A2D]/30 focus:border-[#7C4A2D]"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Script Lines Card */}
      <div className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-[#E5DDD5] dark:border-[#33251D] bg-[#FAF7F4] dark:bg-[#19110D]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-[#6B5446] dark:text-[#BFA99A] mr-1">
              {t.cuesLabel}
            </span>
            {EXPRESSIVE_TAGS.map((item) => (
              <button
                key={item.tag}
                type="button"
                onClick={() => insertTag(item.tag)}
                title={item.tag}
                className="px-2 py-1 rounded-md text-xs font-medium text-[#4C3A30] dark:text-[#D8C6B8] bg-white dark:bg-[#261B14] border border-[#E5DDD5] dark:border-[#3A2B20] hover:bg-[#F2E9E1] dark:hover:bg-[#35261C] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {lang === "km" ? item.labelKm : item.labelEn}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={swapAllSpeakers}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4] transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{t.swapAB}</span>
            </button>
            <button
              type="button"
              onClick={handleExportScript}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4] transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{t.scriptTxt}</span>
            </button>
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#7C4A2D] dark:text-[#D0A480] hover:underline transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{t.dialogueSample}</span>
            </button>
          </div>
        </div>

        {/* Lines List */}
        <div className="divide-y divide-[#EFE8E1] dark:divide-[#2C2018]">
          {lines.map((line, index) => {
            const isA = line.speakerId === "A";
            const speaker = speakers.find((s) => s.id === line.speakerId) || speakers[0];
            return (
              <div
                key={line.id}
                className="flex items-start gap-3 px-5 py-3.5 hover:bg-[#FAF7F4] dark:hover:bg-[#241A13] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => updateLine(line.id, { speakerId: isA ? "B" : "A" })}
                  className={`mt-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isA
                      ? "bg-[#7C4A2D]/15 dark:bg-[#C28758]/20 text-[#7C4A2D] dark:text-[#E3C8B0]"
                      : "bg-[#4C2D1B]/15 dark:bg-[#9F643C]/25 text-[#4C2D1B] dark:text-[#D0A480]"
                  }`}
                >
                  {speaker.name || line.speakerId}
                </button>

                <textarea
                  value={line.text}
                  onFocus={() => setFocusedLineId(line.id)}
                  onChange={(e) => updateLine(line.id, { text: e.target.value })}
                  rows={2}
                  placeholder={`#${index + 1} (${speaker.name})...`}
                  className="flex-1 min-h-[52px] resize-y bg-transparent text-[15px] leading-[1.65] text-[#261A14] dark:text-[#F4ECE4] placeholder:text-[#9C8576] dark:placeholder:text-[#786153] focus:outline-none py-1"
                />

                <div className="mt-1 flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveLine(index, -1)}
                    disabled={index === 0}
                    aria-label="Move up"
                    className="p-1.5 rounded-md text-[#9C8576] hover:text-[#261A14] dark:hover:text-[#F4ECE4] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveLine(index, 1)}
                    disabled={index === lines.length - 1}
                    aria-label="Move down"
                    className="p-1.5 rounded-md text-[#9C8576] hover:text-[#261A14] dark:hover:text-[#F4ECE4] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateLine(index)}
                    disabled={lines.length >= 40}
                    aria-label="Duplicate line"
                    className="p-1.5 rounded-md text-[#9C8576] hover:text-[#261A14] dark:hover:text-[#F4ECE4] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] disabled:opacity-25 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeLine(line.id)}
                    disabled={lines.length <= 1}
                    aria-label="Delete line"
                    className="p-1.5 rounded-md text-[#9C8576] hover:text-[#DC2626] hover:bg-[#FEE2E2]/50 dark:hover:bg-[#3A1717] disabled:opacity-25 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Line + Generate Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-t border-[#E5DDD5] dark:border-[#33251D] bg-[#FAF7F4] dark:bg-[#19110D]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => addLine()}
              disabled={lines.length >= 40}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#261B14] border border-[#D8CBBB] dark:border-[#423025] hover:bg-[#F2E9E1] dark:hover:bg-[#35261C] text-xs font-medium text-[#261A14] dark:text-[#F4ECE4] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.addLine}</span>
            </button>
            <span className="text-xs text-[#6B5446] dark:text-[#BFA99A] tabular-nums">
              {lines.length} / 40 {t.linesUnit} · {totalChars.toLocaleString()} {t.chars}
            </span>
          </div>

          <button
            type="button"
            onClick={onGenerate}
            disabled={!hasContent || isGenerating}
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
                <span>{t.generateDialogue}</span>
                <span className="font-mono text-[11px] opacity-80">-{CREDIT_COSTS.dialogue}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
