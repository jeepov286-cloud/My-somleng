import type { CustomVoiceProfile } from "../types";

const CUSTOM_VOICES_KEY = "somleng_ai_custom_voices_v1";

export function loadCustomVoices(): CustomVoiceProfile[] {
  try {
    const raw = localStorage.getItem(CUSTOM_VOICES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomVoiceProfile[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomVoices(voices: CustomVoiceProfile[]): void {
  try {
    localStorage.setItem(CUSTOM_VOICES_KEY, JSON.stringify(voices));
  } catch {
    // ignore storage errors
  }
}
