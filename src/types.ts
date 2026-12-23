export type VoiceId = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export type TtsModelId = "gemini-3.8-flash-lite-tts" | "gemini-3.8-flash-tts";

export type AudioQualityPreset = "broadcast_hd" | "podcast_warm" | "audiobook" | "fast";

export type StudioTab = "single" | "dialogue" | "clone" | "transcribe" | "agent" | "history" | "admin";

export type AppLang = "km" | "en";

export type ThemeMode = "light" | "dark";

export type PlanId = "free" | "creator" | "pro";

export type CreditAction =
  | "single_lite"
  | "single_studio"
  | "dialogue"
  | "voice_analyze"
  | "script_enhance"
  | "agent_chat"
  | "transcribe"
  | "tts_stream"
  | "plan_topup";

export type ScriptEnhanceAction = "polish" | "news" | "podcast" | "shorten" | "expand";

export interface VoiceOption {
  id: VoiceId;
  labelKm: string;
  labelEn: string;
  toneKm: string;
  toneEn: string;
  genderKm: string;
  genderEn: string;
  recommendedForKm: string;
  accentHex: string;
}

export interface CustomVoiceTraits {
  pitch: number; // -100 to +100
  pace: number; // -100 to +100
  warmth: number; // 0 to 100
  energy: number; // 0 to 100
  expressiveness: number; // 0 to 100
  clarity: number; // 0 to 100
  emotion: string;
  ageImpression: string;
  accentNote: string;
}

export interface CustomVoiceProfile {
  id: string;
  name: string;
  baseVoice: VoiceId;
  language: string;
  stylePrompt: string;
  descriptionKm: string;
  source: "recorded" | "uploaded" | "designed";
  sourceFileName?: string;
  sampleTranscript?: string;
  traits: CustomVoiceTraits;
  createdAt: number;
}

export interface LanguageOption {
  code: string;
  labelKm: string;
  nativeLabel: string;
}

export interface StylePreset {
  id: string;
  labelKm: string;
  labelEn: string;
  prompt: string;
}

export interface SpeakerProfile {
  id: "A" | "B";
  name: string;
  voice: VoiceId;
  customVoiceId?: string;
  style: string;
}

export interface DialogueLine {
  id: string;
  speakerId: "A" | "B";
  text: string;
}

export interface AudioFxSettings {
  presetId: string;
  speed: number;
  gainDb: number;
  bassDb: number;
  midDb: number;
  trebleDb: number;
  reverbWet: number;
}

export interface AudioClipMetadata {
  id: string;
  title: string;
  mode: "single" | "dialogue";
  textPreview: string;
  fullText?: string;
  dialogueLines?: DialogueLine[];
  speakers?: SpeakerProfile[];
  voiceLabel: string;
  customVoiceName?: string;
  modelUsed?: TtsModelId | "piper-local";
  qualityPreset?: AudioQualityPreset;
  language: string;
  style: string;
  durationSec: number;
  sampleRate: number;
  byteSize: number;
  createdAt: number;
  mimeType: string;
}

export interface StoredAudioClip extends AudioClipMetadata {
  audioBase64: string;
}

export interface TtsApiResponse {
  audioBase64: string;
  mimeType: string;
  model: string;
  voice?: string;
  durationSec: number;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  byteSize: number;
  normalized?: boolean;
  qualityPreset?: AudioQualityPreset;
}

export interface TranscribeApiResponse {
  text: string;
  model: string;
}

export interface VoiceAnalysisResponse {
  baseVoice: VoiceId;
  suggestedName: string;
  language: string;
  genderImpressionKm: string;
  ageImpressionKm: string;
  descriptionKm: string;
  stylePrompt: string;
  sampleTranscript: string;
  traits: CustomVoiceTraits;
}

export interface AgentMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
}

export interface CreditUsageItem {
  id: string;
  action: CreditAction;
  delta: number; // negative for usage, positive for top-up
  label: string;
  createdAt: number;
}

export interface CreditsState {
  plan: PlanId;
  balance: number;
  totalUsed: number;
  history: CreditUsageItem[];
}

export interface UserAccountRecord {
  uid: string;
  email: string;
  displayName: string;
  plan: PlanId;
  creditsBalance: number;
  totalCreditsUsed: number;
  disabled?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SiteSettings {
  defaultCredits: number;
  announcementKm: string;
  announcementEn: string;
  announcementEnabled: boolean;
  maintenanceMode: boolean;
  allowClone: boolean;
  allowTranscribe: boolean;
  allowAgent: boolean;
  updatedAt?: number;
}

