import { Check, Cpu, Globe, Headphones, Mic2, Plus, Radio, Sparkles, Zap } from "lucide-react";
import { LANGUAGE_OPTIONS, STYLE_PRESETS, VOICE_OPTIONS } from "../constants/voices";
import { getTranslations } from "../i18n/translations";
import type { AppLang, AudioQualityPreset, CustomVoiceProfile, TtsModelId, VoiceId } from "../types";

interface VoiceInspectorProps {
  lang: AppLang;
  model: TtsModelId;
  onModelChange: (model: TtsModelId) => void;
  qualityPreset: AudioQualityPreset;
  onQualityPresetChange: (preset: AudioQualityPreset) => void;
  selectedVoice: VoiceId;
  onSelectVoice: (voice: VoiceId) => void;
  selectedCustomVoiceId: string | null;
  onSelectCustomVoice: (profile: CustomVoiceProfile | null) => void;
  customVoices: CustomVoiceProfile[];
  onOpenCloneLab: () => void;
  language: string;
  onLanguageChange: (lang: string) => void;
  selectedStyleId: string;
  onSelectStyleId: (id: string) => void;
  customStyle: string;
  onCustomStyleChange: (val: string) => void;
}

export function VoiceInspector({
  lang,
  model,
  onModelChange,
  qualityPreset,
  onQualityPresetChange,
  selectedVoice,
  onSelectVoice,
  selectedCustomVoiceId,
  onSelectCustomVoice,
  customVoices,
  onOpenCloneLab,
  language,
  onLanguageChange,
  selectedStyleId,
  onSelectStyleId,
  customStyle,
  onCustomStyleChange,
}: VoiceInspectorProps) {
  const t = getTranslations(lang);

  const presetOptions: Array<{ id: AudioQualityPreset; labelKm: string; labelEn: string }> = [
    { id: "broadcast_hd", labelKm: "Broadcast HD", labelEn: "Broadcast HD" },
    { id: "podcast_warm", labelKm: "Podcast កក់ក្ដៅ", labelEn: "Podcast Warm" },
    { id: "audiobook", labelKm: "សៀវភៅសំឡេង", labelEn: "Audiobook" },
    { id: "fast", labelKm: "រហ័ស", labelEn: "Fast" },
  ];

  return (
    <aside className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl divide-y divide-[#E5DDD5] dark:divide-[#33251D]">
      {/* Model Quality Switcher */}
      <div className="p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#261A14] dark:text-[#F4ECE4] flex items-center gap-1.5">
          <Cpu className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
          <span>{t.modelQuality}</span>
        </h2>
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2E9E1] dark:bg-[#140E0B] rounded-lg">
          <button
            type="button"
            onClick={() => onModelChange("gemini-3.8-flash-lite-tts")}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              model === "gemini-3.8-flash-lite-tts"
                ? "bg-white dark:bg-[#2C2018] text-[#261A14] dark:text-[#F4ECE4] shadow-xs"
                : "text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4]"
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{t.modelStandard}</span>
          </button>
          <button
            type="button"
            onClick={() => onModelChange("gemini-3.8-flash-tts")}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              model === "gemini-3.8-flash-tts"
                ? "bg-white dark:bg-[#2C2018] text-[#261A14] dark:text-[#F4ECE4] shadow-xs"
                : "text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.modelStudio}</span>
          </button>
        </div>

        {/* Clarity Preset */}
        <div className="space-y-1.5 pt-1">
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B5446] dark:text-[#BFA99A]">
            <Radio className="w-3 h-3" />
            <span>{t.qualityPreset}</span>
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {presetOptions.map((opt) => {
              const active = qualityPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onQualityPresetChange(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? "bg-[#7C4A2D] dark:bg-[#C28758] border-[#7C4A2D] dark:border-[#C28758] text-white dark:text-[#1F1611]"
                      : "bg-[#FAF7F4] dark:bg-[#140E0B] border-[#E5DDD5] dark:border-[#3A2B20] text-[#4C3A30] dark:text-[#D8C6B8] hover:border-[#7C4A2D]"
                  }`}
                >
                  {lang === "km" ? opt.labelKm : opt.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-[11px] text-[#6B5446] dark:text-[#BFA99A]">
          {model === "gemini-3.8-flash-tts" ? t.modelStudioDesc : t.modelStandardDesc}
        </p>
      </div>

      {/* Language */}
      <div className="p-5 space-y-2.5">
        <label htmlFor="tts-language" className="flex items-center gap-1.5 text-sm font-semibold text-[#261A14] dark:text-[#F4ECE4]">
          <Globe className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
          <span>{t.textLanguage}</span>
        </label>
        <select
          id="tts-language"
          value={language}
          onChange={(e) => onLanguageChange(e.target.value)}
          className="w-full px-3.5 py-2.5 text-sm bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#261A14] dark:text-[#F4ECE4] focus:outline-none focus:ring-2 focus:ring-[#7C4A2D]/30 dark:focus:ring-[#C28758]/30 focus:border-[#7C4A2D] dark:focus:border-[#C28758] cursor-pointer"
        >
          {LANGUAGE_OPTIONS.map((opt) => (
            <option key={opt.code} value={opt.code}>
              {lang === "km" ? `${opt.labelKm} — ${opt.nativeLabel}` : `${opt.nativeLabel} — ${opt.labelKm}`}
            </option>
          ))}
        </select>
      </div>

      {/* Custom Cloned/Designed Voices */}
      <div className="p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#261A14] dark:text-[#F4ECE4] flex items-center gap-1.5">
            <Mic2 className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
            <span>{t.customVoicesTitle}</span>
          </h2>
          <button
            type="button"
            onClick={onOpenCloneLab}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#7C4A2D] dark:text-[#D0A480] hover:underline cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.createNew}</span>
          </button>
        </div>

        {customVoices.length === 0 ? (
          <button
            type="button"
            onClick={onOpenCloneLab}
            className="w-full py-3 px-3 rounded-lg border border-dashed border-[#D8CBBB] dark:border-[#4A3629] hover:border-[#7C4A2D] dark:hover:border-[#C28758] hover:bg-[#FAF4EF] dark:hover:bg-[#281C14] text-xs text-[#6B5446] dark:text-[#BFA99A] transition-colors cursor-pointer text-center"
          >
            {t.customVoicesEmpty}
          </button>
        ) : (
          <div className="space-y-1.5">
            {customVoices.map((profile) => {
              const isSelected = selectedCustomVoiceId === profile.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => onSelectCustomVoice(isSelected ? null : profile)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected
                      ? "border-[#7C4A2D] dark:border-[#C28758] bg-[#FAF4EF] dark:bg-[#2C1F16]"
                      : "border-[#E5DDD5] dark:border-[#33251D] bg-white dark:bg-[#19110D] hover:bg-[#FAF7F4] dark:hover:bg-[#241A13]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#261A14] dark:text-[#F4ECE4] truncate">{profile.name}</p>
                    <p className="text-[11px] text-[#6B5446] dark:text-[#BFA99A] truncate">{profile.baseVoice} · Clone</p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`inline-flex items-center justify-center w-4 h-4 rounded-full shrink-0 ${
                      isSelected ? "bg-[#7C4A2D] dark:bg-[#C28758] text-white dark:text-[#1F1611]" : "border border-[#D8CBBB] dark:border-[#4A3629]"
                    }`}
                  >
                    {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Standard Voices */}
      <div className="p-5 space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-[#261A14] dark:text-[#F4ECE4] flex items-center gap-1.5">
            <Headphones className="w-4 h-4 text-[#7C4A2D] dark:text-[#D0A480]" />
            <span>{t.studioVoices}</span>
          </h2>
          <span className="text-xs text-[#6B5446] dark:text-[#BFA99A] tabular-nums">
            {VOICE_OPTIONS.length} {t.voicesCount}
          </span>
        </div>

        <div className="space-y-2">
          {VOICE_OPTIONS.map((voice) => {
            const isSelected = !selectedCustomVoiceId && selectedVoice === voice.id;
            return (
              <button
                key={voice.id}
                type="button"
                onClick={() => {
                  onSelectCustomVoice(null);
                  onSelectVoice(voice.id);
                }}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                  isSelected
                    ? "border-[#7C4A2D] dark:border-[#C28758] bg-[#FAF4EF] dark:bg-[#2C1F16]"
                    : "border-[#E5DDD5] dark:border-[#33251D] bg-white dark:bg-[#19110D] hover:bg-[#FAF7F4] dark:hover:bg-[#241A13]"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#261A14] dark:text-[#F4ECE4]">
                      {lang === "km" ? voice.labelKm : voice.labelEn}
                    </span>
                    {lang === "km" && (
                      <span className="text-xs text-[#6B5446] dark:text-[#BFA99A]">{voice.labelEn}</span>
                    )}
                    <span aria-hidden="true" className="text-[#C7B2A3] dark:text-[#5C4435]">·</span>
                    <span className="text-xs text-[#6B5446] dark:text-[#BFA99A]">
                      {lang === "km" ? voice.genderKm : voice.genderEn}
                    </span>
                  </div>
                  <p className="text-xs text-[#6B5446] dark:text-[#C7B2A3] mt-0.5">
                    {lang === "km" ? voice.toneKm : voice.toneEn}
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className={`mt-1 inline-flex items-center justify-center w-5 h-5 rounded-full shrink-0 transition-colors ${
                    isSelected
                      ? "bg-[#7C4A2D] dark:bg-[#C28758] text-white dark:text-[#1F1611]"
                      : "border border-[#D8CBBB] dark:border-[#4A3629] bg-white dark:bg-[#140E0B]"
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Reading Style */}
      <div className="p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#261A14] dark:text-[#F4ECE4]">{t.readingStyle}</h2>

        <div className="flex flex-wrap gap-1.5">
          {STYLE_PRESETS.map((preset) => {
            const active = !selectedCustomVoiceId && selectedStyleId === preset.id && !customStyle.trim();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onSelectStyleId(preset.id);
                  onCustomStyleChange("");
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-[#261A14] dark:bg-[#C28758] text-white dark:text-[#1F1611]"
                    : "bg-[#F2E9E1] dark:bg-[#2C2018] text-[#4C3A30] dark:text-[#D8C6B8] hover:bg-[#E5DDD5] dark:hover:bg-[#3A2B20]"
                }`}
              >
                {lang === "km" ? preset.labelKm : preset.labelEn}
              </button>
            );
          })}
        </div>

        <div className="pt-1">
          <label htmlFor="custom-style" className="block text-xs text-[#6B5446] dark:text-[#BFA99A] mb-1.5">
            {t.extraStyleNote}
          </label>
          <input
            id="custom-style"
            type="text"
            value={customStyle}
            onChange={(e) => onCustomStyleChange(e.target.value)}
            placeholder={t.extraStylePlaceholder}
            maxLength={350}
            className="w-full px-3 py-2 text-xs bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#261A14] dark:text-[#F4ECE4] placeholder:text-[#9C8576] dark:placeholder:text-[#786153] focus:outline-none focus:ring-2 focus:ring-[#7C4A2D]/30 dark:focus:ring-[#C28758]/30 focus:border-[#7C4A2D] dark:focus:border-[#C28758]"
          />
        </div>
      </div>
    </aside>
  );
}
