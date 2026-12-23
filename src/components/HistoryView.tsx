import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Download,
  Pencil,
  Play,
  Search,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { getTranslations } from "../i18n/translations";
import type { AppLang, StoredAudioClip } from "../types";
import {
  downloadWav,
  formatBytes,
  formatDuration,
  formatRelativeDate,
} from "../utils/audioStorage";

interface HistoryViewProps {
  lang: AppLang;
  clips: StoredAudioClip[];
  activeClipId: string | null;
  onPlayClip: (clip: StoredAudioClip) => void;
  onLoadIntoEditor: (clip: StoredAudioClip) => void;
  onRenameClip: (id: string, newTitle: string) => void;
  onDeleteClip: (id: string) => void;
  onClearAll: () => void;
  onGoCreate: () => void;
}

export function HistoryView({
  lang,
  clips,
  activeClipId,
  onPlayClip,
  onLoadIntoEditor,
  onRenameClip,
  onDeleteClip,
  onClearAll,
  onGoCreate,
}: HistoryViewProps) {
  const t = getTranslations(lang);
  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | "single" | "dialogue" | "clone">("all");
  const [confirmClear, setConfirmClear] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clips.filter((clip) => {
      if (modeFilter === "single" && clip.mode !== "single") return false;
      if (modeFilter === "dialogue" && clip.mode !== "dialogue") return false;
      if (modeFilter === "clone" && !clip.customVoiceName) return false;
      if (!q) return true;
      return (
        clip.title.toLowerCase().includes(q) ||
        clip.textPreview.toLowerCase().includes(q) ||
        clip.voiceLabel.toLowerCase().includes(q) ||
        (clip.customVoiceName || "").toLowerCase().includes(q)
      );
    });
  }, [clips, search, modeFilter]);

  const startRename = (clip: StoredAudioClip) => {
    setEditingId(clip.id);
    setDraftTitle(clip.title);
  };

  const commitRename = (id: string) => {
    const cleaned = draftTitle.trim();
    if (cleaned) onRenameClip(id, cleaned);
    setEditingId(null);
  };

  if (clips.length === 0) {
    return (
      <div className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl px-6 py-16 text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#F2E9E1] dark:bg-[#2C2018] text-[#7C4A2D] dark:text-[#D0A480] mb-4">
          <Volume2 className="w-6 h-6" />
        </div>
        <h2 className="text-base font-semibold text-[#261A14] dark:text-[#F4ECE4]">
          {t.historyEmptyTitle}
        </h2>
        <p className="text-sm text-[#6B5446] dark:text-[#BFA99A] mt-1 max-w-md mx-auto">
          {t.historyEmptyDesc}
        </p>
        <button
          type="button"
          onClick={onGoCreate}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611] text-sm font-semibold cursor-pointer"
        >
          <span>{t.historyCreateFirst}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#E5DDD5] dark:border-[#33251D]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#9C8576] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="pl-9 pr-3 py-2 text-sm bg-[#FAF7F4] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#3A2B20] rounded-lg text-[#261A14] dark:text-[#F4ECE4] placeholder:text-[#9C8576] focus:outline-none focus:ring-2 focus:ring-[#7C4A2D]/30 w-56"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#F2E9E1] dark:bg-[#140E0B] rounded-lg overflow-x-auto">
            {(
              [
                { id: "all", label: t.filterAll },
                { id: "single", label: t.filterSingle },
                { id: "dialogue", label: t.filterDialogue },
                { id: "clone", label: t.filterClone },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setModeFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  modeFilter === tab.id
                    ? "bg-white dark:bg-[#2C2018] text-[#261A14] dark:text-[#F4ECE4] shadow-xs"
                    : "text-[#6B5446] dark:text-[#BFA99A]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-[#6B5446] dark:text-[#BFA99A] tabular-nums">
            {filtered.length} {t.filesUnit}
          </span>
          {confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="px-2.5 py-1 rounded-md bg-[#DC2626] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                {t.confirmDelete}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2.5 py-1 rounded-md bg-[#F2E9E1] dark:bg-[#2C2018] text-[#4C3A30] dark:text-[#D8C6B8] text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                {t.cancel}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="text-xs font-medium text-[#6B5446] dark:text-[#BFA99A] hover:text-[#DC2626] cursor-pointer whitespace-nowrap"
            >
              {t.deleteAll}
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="px-5 py-12 text-center text-sm text-[#6B5446] dark:text-[#BFA99A]">
          {t.noSearchMatch}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5DDD5] dark:border-[#33251D] text-xs font-medium text-[#6B5446] dark:text-[#BFA99A] bg-[#FAF7F4] dark:bg-[#19110D]">
                <th className="py-3 pl-5 pr-3">{t.colTitle}</th>
                <th className="py-3 px-3 whitespace-nowrap">{t.colVoice}</th>
                <th className="py-3 px-3 whitespace-nowrap text-right">{t.colDuration}</th>
                <th className="py-3 px-3 whitespace-nowrap text-right">{t.colSize}</th>
                <th className="py-3 px-3 whitespace-nowrap">{t.colTime}</th>
                <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">{t.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE8E1] dark:divide-[#2C2018]">
              {filtered.map((clip) => {
                const isActive = activeClipId === clip.id;
                const isEditing = editingId === clip.id;
                return (
                  <tr
                    key={clip.id}
                    className={`transition-colors ${
                      isActive ? "bg-[#FAF4EF] dark:bg-[#281C14]" : "hover:bg-[#FAF7F4] dark:hover:bg-[#241A13]"
                    }`}
                  >
                    <td className="py-3.5 pl-5 pr-3 max-w-md">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            autoFocus
                            value={draftTitle}
                            onChange={(e) => setDraftTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitRename(clip.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            className="flex-1 px-2.5 py-1 text-sm bg-white dark:bg-[#140E0B] border border-[#7C4A2D] dark:border-[#C28758] rounded-md text-[#261A14] dark:text-[#F4ECE4] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(clip.id)}
                            aria-label="Save"
                            className="p-1.5 rounded text-[#7C4A2D] dark:text-[#D0A480] cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel"
                            className="p-1.5 rounded text-[#6B5446] cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPlayClip(clip)}
                          className="text-left group cursor-pointer block w-full"
                        >
                          <p className="text-sm font-medium text-[#261A14] dark:text-[#F4ECE4] group-hover:text-[#7C4A2D] dark:group-hover:text-[#D0A480] truncate transition-colors">
                            {clip.title}
                          </p>
                          <p className="text-xs text-[#6B5446] dark:text-[#BFA99A] truncate mt-0.5">
                            {clip.textPreview}
                          </p>
                        </button>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#4C3A30] dark:text-[#D8C6B8] whitespace-nowrap">
                      {clip.customVoiceName || clip.voiceLabel}
                      <span aria-hidden="true" className="mx-1.5 text-[#C7B2A3] dark:text-[#5C4435]">·</span>
                      {clip.mode === "dialogue" ? t.filterDialogue : clip.customVoiceName ? t.filterClone : t.filterSingle}
                    </td>
                    <td className="py-3.5 px-3 text-xs font-mono text-[#261A14] dark:text-[#F4ECE4] text-right tabular-nums whitespace-nowrap">
                      {formatDuration(clip.durationSec)}
                    </td>
                    <td className="py-3.5 px-3 text-xs font-mono text-[#6B5446] dark:text-[#BFA99A] text-right tabular-nums whitespace-nowrap">
                      {formatBytes(clip.byteSize)}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#6B5446] dark:text-[#BFA99A] whitespace-nowrap">
                      {formatRelativeDate(clip.createdAt)}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onPlayClip(clip)}
                          aria-label="Play"
                          className="p-2 rounded-lg text-[#7C4A2D] dark:text-[#D0A480] hover:bg-[#FAF4EF] dark:hover:bg-[#35261C] cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startRename(clip)}
                          aria-label="Rename"
                          className="p-2 rounded-lg text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onLoadIntoEditor(clip)}
                          aria-label="Load into editor"
                          className="p-2 rounded-lg text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] cursor-pointer"
                        >
                          <ArrowUpRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadWav(clip.audioBase64, clip.title, clip.mimeType)}
                          aria-label="Download WAV"
                          className="p-2 rounded-lg text-[#6B5446] dark:text-[#BFA99A] hover:text-[#261A14] dark:hover:text-[#F4ECE4] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteClip(clip.id)}
                          aria-label="Delete"
                          className="p-2 rounded-lg text-[#9C8576] hover:text-[#DC2626] hover:bg-[#FEE2E2]/50 dark:hover:bg-[#3A1717] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
