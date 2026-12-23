import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Trash2, X } from "lucide-react";
import { getTranslations } from "../i18n/translations";
import type { AppLang } from "../types";
import {
  clearGeminiApiKey,
  getGeminiApiKeyStatus,
  saveAiMode,
  saveGeminiApiKey,
  type GeminiApiKeyStatus,
} from "../utils/apiClient";

interface ApiKeySettingsModalProps {
  isOpen: boolean;
  lang: AppLang;
  onClose: () => void;
  onSaved: () => void;
}

export function ApiKeySettingsModal({ isOpen, lang, onClose, onSaved }: ApiKeySettingsModalProps) {
  const t = getTranslations(lang);
  const [apiKey, setApiKey] = useState("");
  const [keyStatus, setKeyStatus] = useState<GeminiApiKeyStatus | null>(null);
  const [aiMode, setAiMode] = useState<"local" | "gemini">("local");
  const [isVisible, setIsVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let isCurrent = true;
    setIsLoading(true);
    setError(null);
    void getGeminiApiKeyStatus()
      .then((status) => {
        if (isCurrent) {
          setKeyStatus(status);
          setAiMode(status.aiMode);
        }
      })
      .catch((statusError: unknown) => {
        if (isCurrent) {
          setError(statusError instanceof Error ? statusError.message : t.apiKeyLoadError);
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [isOpen, t.apiKeyLoadError]);

  if (!isOpen) return null;

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      const status = await saveGeminiApiKey(apiKey);
      setApiKey("");
      setKeyStatus(status);
      onSaved();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t.apiKeySaveError);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemove = async () => {
    setError(null);
    setIsSaving(true);
    try {
      const status = await clearGeminiApiKey();
      setApiKey("");
      setKeyStatus(status);
      onSaved();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : t.apiKeyRemoveError);
    } finally {
      setIsSaving(false);
    }
  };

  const handleModeChange = async (nextMode: "local" | "gemini") => {
    setError(null);
    setIsSaving(true);
    try {
      await saveAiMode(nextMode);
      setAiMode(nextMode);
      onSaved();
    } catch (modeError) {
      setError(modeError instanceof Error ? modeError.message : t.aiModeSaveError);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.apiKeyTitle}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140E0B]/65 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-2xl shadow-2xl overflow-hidden my-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#E5DDD5] dark:border-[#33251D]">
          <div className="flex items-start gap-3">
            <KeyRound className="w-5 h-5 mt-1 text-[#7C4A2D] dark:text-[#D0A480]" />
            <div>
              <h2 className="text-xl font-bold text-[#261A14] dark:text-[#F4ECE4]">{t.apiKeyTitle}</h2>
              <p className="text-sm text-[#6B5446] dark:text-[#BFA99A] mt-1">{t.apiKeySubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-2 rounded-lg text-[#6B5446] dark:text-[#BFA99A] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t.aiModeTitle}</h3>
            <div className="grid grid-cols-2 gap-2">
              {(["local", "gemini"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={isLoading || isSaving || (mode === "gemini" && !keyStatus?.configured)}
                  onClick={() => void handleModeChange(mode)}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                    aiMode === mode
                      ? "border-[#7C4A2D] bg-[#FAF4EF] text-[#7C4A2D] dark:border-[#C28758] dark:bg-[#2C1F16] dark:text-[#E3C8B0]"
                      : "border-[#E5DDD5] dark:border-[#3A2B20]"
                  }`}
                >
                  {mode === "local" ? t.aiModeLocal : t.aiModeGemini}
                </button>
              ))}
            </div>
            <p className="text-xs text-[#6B5446] dark:text-[#BFA99A]">
              {aiMode === "local" ? t.aiModeLocalDescription : t.aiModeGeminiDescription}
            </p>
            {aiMode === "local" && keyStatus && (
              <div className="rounded-lg bg-[#F7F4F0] dark:bg-[#140E0B] px-3.5 py-2.5 text-xs leading-relaxed text-[#6B5446] dark:text-[#BFA99A]">
                <p>{t.localOllamaModel}: {keyStatus.localEngines.ollamaModel}</p>
                <p>{t.localPiper}: {keyStatus.localEngines.piperConfigured ? t.localConfigured : t.localNotConfigured}</p>
                <p>{t.localWhisper}: {keyStatus.localEngines.whisperConfigured ? t.localConfigured : t.localNotConfigured}</p>
              </div>
            )}
          </section>

          <div className="border-t border-[#E5DDD5] dark:border-[#33251D]" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">{t.geminiOptionalKey}</h3>
            <p className="text-xs text-[#6B5446] dark:text-[#BFA99A]">{t.geminiOptionalDescription}</p>
          </div>
          {keyStatus?.configured && (
            <p className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-sm text-[#166534] dark:border-[#14532D] dark:bg-[#14251A] dark:text-[#86EFAC]">
              {keyStatus.storedOnMachine ? t.apiKeyStored : t.apiKeyFromEnvironment}
            </p>
          )}

          <div>
            <label htmlFor="gemini-api-key" className="block text-sm font-semibold mb-2">
              {t.apiKeyLabel}
            </label>
            <div className="flex gap-2">
              <input
                id="gemini-api-key"
                type={isVisible ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                disabled={isLoading || isSaving}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={keyStatus?.configured ? t.apiKeyReplacePlaceholder : t.apiKeyPlaceholder}
                className="min-w-0 flex-1 rounded-lg border border-[#D8C6B8] dark:border-[#4A3629] bg-white dark:bg-[#140E0B] px-3 py-2.5 text-sm outline-none focus:border-[#7C4A2D] dark:focus:border-[#D0A480]"
              />
              <button
                type="button"
                onClick={() => setIsVisible((visible) => !visible)}
                aria-label={isVisible ? t.apiKeyHide : t.apiKeyShow}
                className="p-2.5 rounded-lg border border-[#E5DDD5] dark:border-[#3A2B20] hover:bg-[#F2E9E1] dark:hover:bg-[#2C2018] cursor-pointer"
              >
                {isVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2 rounded-xl bg-[#F7F4F0] dark:bg-[#140E0B] p-4 text-xs leading-relaxed text-[#6B5446] dark:text-[#BFA99A]">
            <p>{t.apiKeyPrivacy}</p>
            <p>{t.apiKeyRuntime}</p>
          </div>

          {error && (
            <p role="alert" className="text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap justify-between gap-3">
            {keyStatus?.storedOnMachine ? (
              <button
                type="button"
                onClick={() => void handleRemove()}
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-lg border border-[#FECACA] px-3.5 py-2 text-sm font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] dark:border-[#7F1D1D] dark:text-[#FCA5A5] dark:hover:bg-[#3A1717] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                {t.apiKeyRemove}
              </button>
            ) : <span />}
            <button
              type="submit"
              disabled={!apiKey.trim() || isLoading || isSaving}
              className="rounded-lg bg-[#7C4A2D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#633A22] disabled:opacity-50 disabled:cursor-not-allowed dark:bg-[#C28758] dark:text-[#1F1611] dark:hover:bg-[#D0A480] cursor-pointer"
            >
              {t.apiKeySave}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
