import type { CreditAction, CreditsState, PlanId } from "../types";

const CREDITS_KEY = "my_somleng_credits_v2";

export const FREE_STARTING_CREDITS = 1000;

export const CREDIT_COSTS: Record<CreditAction, number> = {
  single_lite: 5,
  single_studio: 10,
  dialogue: 15,
  voice_analyze: 15,
  script_enhance: 3,
  agent_chat: 4,
  transcribe: 6,
  tts_stream: 4,
  plan_topup: 0,
};

export interface PlanDefinition {
  id: PlanId;
  nameKm: string;
  nameEn: string;
  priceLabel: string;
  cadenceKm: string;
  cadenceEn: string;
  creditsGrant: number;
  summaryKm: string;
  summaryEn: string;
  featuresKm: string[];
  featuresEn: string[];
}

export const PLAN_DEFINITIONS: PlanDefinition[] = [
  {
    id: "free",
    nameKm: "ឥតគិតថ្លៃ (Free)",
    nameEn: "Free Starter",
    priceLabel: "$0",
    cadenceKm: "ចាប់ផ្ដើម",
    cadenceEn: "starter",
    creditsGrant: 1000,
    summaryKm: "ចាប់ផ្ដើមជាមួយ 1,000 ក្រេឌីតឥតគិតថ្លៃសម្រាប់សាកល្បងគ្រប់មុខងារ",
    summaryEn: "Start with 1,000 free credits to explore every voice studio feature",
    featuresKm: [
      "1,000 ក្រេឌីតឥតគិតថ្លៃ",
      "គាំទ្រភាសាខ្មែរ និង ១៦+ ភាសា",
      "Transcribe សំឡេងជាអក្សរ HD + Streaming TTS",
      "កែសំឡេង EQ, Reverb & Loudness Normalize",
    ],
    featuresEn: [
      "1,000 free starter credits",
      "Khmer & 16+ supported languages",
      "HD Audio Transcribe + Live Streaming TTS",
      "Studio EQ, Reverb & Loudness Normalize",
    ],
  },
  {
    id: "creator",
    nameKm: "Creator",
    nameEn: "Creator",
    priceLabel: "$9",
    cadenceKm: "ក្នុងមួយខែ (Demo)",
    cadenceEn: "per month (Demo)",
    creditsGrant: 2500,
    summaryKm: "សម្រាប់អ្នកបង្កើតមាតិកា YouTube, TikTok និងផតខាស",
    summaryEn: "For content creators, podcasters, and educators",
    featuresKm: [
      "បន្ថែម 2,500 ក្រេឌីតភ្លាមៗ",
      "Clone & រចនាសំឡេងផ្ទាល់ខ្លួនគ្មានដែនកំណត់",
      "AI Agent + Transcribe សំឡេងគុណភាពច្បាស់",
      "ទាញយក WAV 24 kHz Broadcast HD + FX",
    ],
    featuresEn: [
      "+2,500 credits added instantly",
      "Unlimited custom Voice Design profiles",
      "AI Agent + high-clarity audio transcription",
      "Export mastered 24 kHz Broadcast HD WAV",
    ],
  },
  {
    id: "pro",
    nameKm: "Pro Studio",
    nameEn: "Pro Studio",
    priceLabel: "$24",
    cadenceKm: "ក្នុងមួយខែ (Demo)",
    cadenceEn: "per month (Demo)",
    creditsGrant: 6000,
    summaryKm: "សម្រាប់ស្ទូឌីយោ ក្រុមហ៊ុន និងការងារសំឡេងកម្រិតខ្ពស់",
    summaryEn: "For production teams and high-volume studios",
    featuresKm: [
      "បន្ថែម 6,000 ក្រេឌីតភ្លាមៗ",
      "សន្ទនាពីរនាក់ ៤០ បន្ទាត់ + កាយវិការ",
      "ប្រើម៉ូដែល Studio Flash TTS កម្រិតខ្ពស់",
      "នាំចេញស្គ្រីប និងឯកសារសំឡេងពេញលេញ",
    ],
    featuresEn: [
      "+6,000 credits added instantly",
      "40-line dual-speaker dialogue with cues",
      "Priority Studio Flash TTS HD workflow",
      "Full script and audio export suite",
    ],
  },
];

function userStorageKey(uid?: string | null): string {
  return uid ? `${CREDITS_KEY}_${uid}` : CREDITS_KEY;
}

export function loadCreditsState(uid?: string | null): CreditsState {
  try {
    const raw = localStorage.getItem(userStorageKey(uid));
    if (!raw) {
      return {
        plan: "free",
        balance: FREE_STARTING_CREDITS,
        totalUsed: 0,
        history: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<CreditsState>;
    return {
      plan: parsed.plan === "creator" || parsed.plan === "pro" ? parsed.plan : "free",
      balance:
        typeof parsed.balance === "number" && Number.isFinite(parsed.balance)
          ? Math.max(0, parsed.balance)
          : FREE_STARTING_CREDITS,
      totalUsed:
        typeof parsed.totalUsed === "number" && Number.isFinite(parsed.totalUsed)
          ? Math.max(0, parsed.totalUsed)
          : 0,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 30) : [],
    };
  } catch {
    return {
      plan: "free",
      balance: FREE_STARTING_CREDITS,
      totalUsed: 0,
      history: [],
    };
  }
}

export function saveCreditsState(state: CreditsState, uid?: string | null): void {
  try {
    localStorage.setItem(userStorageKey(uid), JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function deductCredits(
  state: CreditsState,
  action: CreditAction,
  label: string
): CreditsState {
  const cost = CREDIT_COSTS[action];
  const nextBalance = Math.max(0, state.balance - cost);
  return {
    ...state,
    balance: nextBalance,
    totalUsed: state.totalUsed + cost,
    history: [
      {
        id: `cr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        action,
        delta: -cost,
        label,
        createdAt: Date.now(),
      },
      ...state.history,
    ].slice(0, 30),
  };
}

export function applyDemoUpgrade(state: CreditsState, planId: PlanId): CreditsState {
  const plan = PLAN_DEFINITIONS.find((p) => p.id === planId) || PLAN_DEFINITIONS[0];
  if (planId === "free") {
    return {
      plan: "free",
      balance: FREE_STARTING_CREDITS,
      totalUsed: 0,
      history: [
        {
          id: `cr-${Date.now()}`,
          action: "plan_topup" as const,
          delta: FREE_STARTING_CREDITS,
          label: "Reset Free Starter Credits (1,000)",
          createdAt: Date.now(),
        },
      ],
    };
  }

  return {
    plan: plan.id,
    balance: state.balance + plan.creditsGrant,
    totalUsed: state.totalUsed,
    history: [
      {
        id: `cr-${Date.now()}`,
        action: "plan_topup" as const,
        delta: plan.creditsGrant,
        label: `Demo Upgrade: ${plan.nameEn}`,
        createdAt: Date.now(),
      },
      ...state.history,
    ].slice(0, 30),
  };
}
