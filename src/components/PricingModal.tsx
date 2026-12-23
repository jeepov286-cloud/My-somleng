import { Check, Coins, RotateCcw, X } from "lucide-react";
import { getTranslations } from "../i18n/translations";
import type { AppLang, CreditsState, PlanId } from "../types";
import { CREDIT_COSTS, PLAN_DEFINITIONS } from "../utils/creditsStorage";

interface PricingModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: AppLang;
  credits: CreditsState;
  onSelectPlan: (planId: PlanId) => void;
  reasonMessage?: string | null;
}

export function PricingModal({
  isOpen,
  onClose,
  lang,
  credits,
  onSelectPlan,
  reasonMessage,
}: PricingModalProps) {
  if (!isOpen) return null;
  const t = getTranslations(lang);

  const costRows = [
    { label: lang === "km" ? "អានទោល (ស្តង់ដារ)" : "Single TTS (Standard)", cost: CREDIT_COSTS.single_lite },
    { label: lang === "km" ? "អានទោល (ស្ទូឌីយោ HD / Clone)" : "Single TTS (Studio HD / Clone)", cost: CREDIT_COSTS.single_studio },
    { label: lang === "km" ? "ស្តាប់ផ្ទាល់ (Live Stream PCM)" : "Live Stream TTS Preview", cost: CREDIT_COSTS.tts_stream },
    { label: lang === "km" ? "សន្ទនាពីរនាក់" : "Dual-Speaker Dialogue", cost: CREDIT_COSTS.dialogue },
    { label: lang === "km" ? "បំប្លែងសំឡេងជាអក្សរ (Transcribe)" : "HD Audio Transcribe", cost: CREDIT_COSTS.transcribe },
    { label: lang === "km" ? "វិភាគ Clone សំឡេង" : "Voice Sample Analysis", cost: CREDIT_COSTS.voice_analyze },
    { label: lang === "km" ? "កែលម្អអត្ថបទ AI" : "AI Script Polish", cost: CREDIT_COSTS.script_enhance },
    { label: lang === "km" ? "សន្ទនា AI Agent" : "AI Agent Reply", cost: CREDIT_COSTS.agent_chat },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.pricingTitle}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140E0B]/65 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white dark:bg-[#1F1611] border border-[#E5DDD5] dark:border-[#33251D] rounded-2xl shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#E5DDD5] dark:border-[#33251D]">
          <div>
            <h2 className="text-xl font-bold text-[#261A14] dark:text-[#F4ECE4]">
              {t.pricingTitle}
            </h2>
            <p className="text-sm text-[#6B5446] dark:text-[#BFA99A] mt-1">
              {t.pricingSubtitle}
            </p>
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

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {reasonMessage && (
            <div className="px-4 py-3 rounded-xl bg-[#FAF4EF] dark:bg-[#2C1F16] border border-[#E3C8B0] dark:border-[#5C3A23] text-sm text-[#7C4A2D] dark:text-[#E3C8B0] font-medium">
              {reasonMessage}
            </div>
          )}

          {/* Current Stats Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-xl bg-[#F7F4F0] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#33251D]">
              <p className="text-xs text-[#6B5446] dark:text-[#BFA99A]">{t.currentBalance}</p>
              <p className="mt-1 flex items-center gap-2 text-2xl font-bold font-mono text-[#7C4A2D] dark:text-[#D0A480] tabular-nums">
                <Coins className="w-5 h-5" />
                <span>{credits.balance.toLocaleString()}</span>
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#F7F4F0] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#33251D]">
              <p className="text-xs text-[#6B5446] dark:text-[#BFA99A]">{t.totalUsed}</p>
              <p className="mt-1 text-2xl font-bold font-mono text-[#261A14] dark:text-[#F4ECE4] tabular-nums">
                {credits.totalUsed.toLocaleString()}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#F7F4F0] dark:bg-[#140E0B] border border-[#E5DDD5] dark:border-[#33251D]">
              <p className="text-xs text-[#6B5446] dark:text-[#BFA99A]">{t.currentPlan}</p>
              <p className="mt-1 text-lg font-bold text-[#261A14] dark:text-[#F4ECE4] capitalize">
                {PLAN_DEFINITIONS.find((p) => p.id === credits.plan)?.[lang === "km" ? "nameKm" : "nameEn"] || credits.plan}
              </p>
            </div>
          </div>

          {/* Transparent Demo Notice */}
          <p className="text-xs text-[#6B5446] dark:text-[#BFA99A] bg-[#FAF4EF] dark:bg-[#261B14] border border-[#E5DDD5] dark:border-[#3A2B22] rounded-lg px-3.5 py-2.5">
            {t.demoNotice}
          </p>

          {/* Plans Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PLAN_DEFINITIONS.map((plan) => {
              const isCurrent = credits.plan === plan.id && plan.id === "free";
              const isFeatured = plan.id === "creator";
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between p-5 rounded-xl border ${
                    isFeatured
                      ? "border-[#7C4A2D] dark:border-[#C28758] bg-[#FAF4EF]/70 dark:bg-[#281C14]"
                      : "border-[#E5DDD5] dark:border-[#33251D] bg-white dark:bg-[#19110D]"
                  }`}
                >
                  <div>
                    <h3 className="text-base font-bold text-[#261A14] dark:text-[#F4ECE4]">
                      {lang === "km" ? plan.nameKm : plan.nameEn}
                    </h3>
                    <p className="text-xs text-[#6B5446] dark:text-[#BFA99A] mt-1">
                      {lang === "km" ? plan.summaryKm : plan.summaryEn}
                    </p>

                    <div className="mt-4 flex items-baseline gap-1.5">
                      <span className="text-3xl font-bold font-mono text-[#261A14] dark:text-[#F4ECE4] tabular-nums">
                        {plan.priceLabel}
                      </span>
                      <span className="text-xs text-[#6B5446] dark:text-[#BFA99A]">
                        / {lang === "km" ? plan.cadenceKm : plan.cadenceEn}
                      </span>
                    </div>

                    <ul className="mt-4 space-y-2 text-xs text-[#4C3A30] dark:text-[#D8C6B8]">
                      {(lang === "km" ? plan.featuresKm : plan.featuresEn).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#7C4A2D] dark:text-[#D0A480] mt-0.5 shrink-0" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectPlan(plan.id)}
                    className={`mt-5 w-full py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
                      plan.id === "free"
                        ? "bg-[#EFE8E1] dark:bg-[#2C2018] hover:bg-[#E5DDD5] dark:hover:bg-[#3A2B20] text-[#261A14] dark:text-[#F4ECE4]"
                        : isFeatured
                          ? "bg-[#7C4A2D] hover:bg-[#633A22] dark:bg-[#C28758] dark:hover:bg-[#D0A480] text-white dark:text-[#1F1611]"
                          : "bg-[#261A14] hover:bg-[#3D2A20] dark:bg-[#F4ECE4] dark:hover:bg-white text-white dark:text-[#1F1611]"
                    }`}
                  >
                    {plan.id === "free" ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isCurrent ? t.resetCreditsDemo : t.resetCreditsDemo}</span>
                      </>
                    ) : (
                      <span>{t.choosePlan} (+{plan.creditsGrant.toLocaleString()})</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Credit Costs & Recent Activity */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-[#E5DDD5] dark:border-[#33251D] p-4 space-y-2.5">
              <h4 className="text-xs font-semibold text-[#261A14] dark:text-[#F4ECE4]">
                {t.costsTitle}
              </h4>
              <div className="divide-y divide-[#EFE8E1] dark:divide-[#2C2018]">
                {costRows.map((row) => (
                  <div key={row.label} className="flex items-center justify-between py-1.5 text-xs">
                    <span className="text-[#4C3A30] dark:text-[#C7B2A3]">{row.label}</span>
                    <span className="font-mono font-medium text-[#7C4A2D] dark:text-[#D0A480] tabular-nums">
                      -{row.cost} {t.credits}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#E5DDD5] dark:border-[#33251D] p-4 space-y-2.5">
              <h4 className="text-xs font-semibold text-[#261A14] dark:text-[#F4ECE4]">
                {t.usageHistory}
              </h4>
              {credits.history.length === 0 ? (
                <p className="text-xs text-[#6B5446] dark:text-[#BFA99A] py-4">{t.noUsageYet}</p>
              ) : (
                <div className="divide-y divide-[#EFE8E1] dark:divide-[#2C2018] max-h-40 overflow-y-auto">
                  {credits.history.slice(0, 8).map((item) => (
                    <div key={item.id} className="flex items-center justify-between py-1.5 text-xs gap-2">
                      <span className="text-[#4C3A30] dark:text-[#C7B2A3] truncate">{item.label}</span>
                      <span
                        className={`font-mono font-medium tabular-nums whitespace-nowrap ${
                          item.delta > 0
                            ? "text-[#15803D] dark:text-[#4ADE80]"
                            : "text-[#7C4A2D] dark:text-[#D0A480]"
                        }`}
                      >
                        {item.delta > 0 ? `+${item.delta}` : item.delta}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
