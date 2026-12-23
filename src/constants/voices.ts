import type {
  AudioFxSettings,
  CustomVoiceTraits,
  LanguageOption,
  SpeakerProfile,
  StylePreset,
  VoiceOption,
} from "../types";

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: "Kore",
    labelKm: "កូរេ",
    labelEn: "Kore",
    toneKm: "ច្បាស់លាស់ និងស្ងប់ស្ងាត់",
    toneEn: "Clear & calm",
    genderKm: "ស្ត្រី",
    genderEn: "Female",
    recommendedForKm: "ព័ត៌មាន · មេរៀន · សេចក្ដីប្រកាស",
    accentHex: "#7C4A2D",
  },
  {
    id: "Puck",
    labelKm: "ប៉ាក់",
    labelEn: "Puck",
    toneKm: "រស់រវើក និងស្និទ្ធស្នាល",
    toneEn: "Lively & warm",
    genderKm: "បុរស",
    genderEn: "Male",
    recommendedForKm: "ផតខាស · ការផ្សាយពាណិជ្ជកម្ម",
    accentHex: "#9F643C",
  },
  {
    id: "Charon",
    labelKm: "ការ៉ុន",
    labelEn: "Charon",
    toneKm: "ធ្ងន់ ជ្រៅ និងមានអំណាច",
    toneEn: "Deep & authoritative",
    genderKm: "បុរស",
    genderEn: "Male",
    recommendedForKm: "ឯកសារ · និទានរឿង · របាយការណ៍",
    accentHex: "#4C2D1B",
  },
  {
    id: "Zephyr",
    labelKm: "ហ្សេហ្វៀរ",
    labelEn: "Zephyr",
    toneKm: "ស្រទន់ ភ្លឺស្វាង និងរីករាយ",
    toneEn: "Soft & bright",
    genderKm: "ស្ត្រី",
    genderEn: "Female",
    recommendedForKm: "ស្វាគមន៍ · សៀវភៅសំឡេង",
    accentHex: "#B4693E",
  },
  {
    id: "Fenrir",
    labelKm: "ហ្វេនរៀរ",
    labelEn: "Fenrir",
    toneKm: "ស្វាហាប់ និងម៉ឺងម៉ាត់",
    toneEn: "Energetic & firm",
    genderKm: "បុរស",
    genderEn: "Male",
    recommendedForKm: "សន្ទនា · កីឡា · បទបង្ហាញ",
    accentHex: "#633A22",
  },
];

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: "km-KH", labelKm: "ភាសាខ្មែរ", nativeLabel: "Khmer" },
  { code: "auto", labelKm: "ស្វែងរកស្វ័យប្រវត្តិ", nativeLabel: "Auto" },
  { code: "en-US", labelKm: "អង់គ្លេស (US)", nativeLabel: "English US" },
  { code: "en-GB", labelKm: "អង់គ្លេស (UK)", nativeLabel: "English UK" },
  { code: "th-TH", labelKm: "ថៃ", nativeLabel: "ไทย" },
  { code: "lo-LA", labelKm: "ឡាវ", nativeLabel: "ລາວ" },
  { code: "vi-VN", labelKm: "វៀតណាម", nativeLabel: "Tiếng Việt" },
  { code: "zh-CN", labelKm: "ចិន (កុកងឺ)", nativeLabel: "中文" },
  { code: "ja-JP", labelKm: "ជប៉ុន", nativeLabel: "日本語" },
  { code: "ko-KR", labelKm: "កូរ៉េ", nativeLabel: "한국어" },
  { code: "fr-FR", labelKm: "បារាំង", nativeLabel: "Français" },
  { code: "de-DE", labelKm: "អាល្លឺម៉ង់", nativeLabel: "Deutsch" },
  { code: "es-ES", labelKm: "អេស្ប៉ាញ", nativeLabel: "Español" },
  { code: "id-ID", labelKm: "ឥណ្ឌូនេស៊ី", nativeLabel: "Bahasa Indonesia" },
  { code: "ms-MY", labelKm: "ម៉ាឡេស៊ី", nativeLabel: "Bahasa Melayu" },
  { code: "hi-IN", labelKm: "ហិណ្ឌី", nativeLabel: "हिन्दी" },
  { code: "ar-XA", labelKm: "អារ៉ាប់", nativeLabel: "العربية" },
];

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: "natural",
    labelKm: "ធម្មជាតិ",
    labelEn: "Natural",
    prompt: "Speak naturally, clearly, and warmly at a comfortable pace.",
  },
  {
    id: "news",
    labelKm: "អ្នកអានព័ត៌មាន",
    labelEn: "News",
    prompt: "Clear, crisp, authoritative news anchor tone with balanced pacing.",
  },
  {
    id: "story",
    labelKm: "និទានរឿង",
    labelEn: "Storyteller",
    prompt: "Gentle, expressive storyteller voice with soft pauses and warmth.",
  },
  {
    id: "energetic",
    labelKm: "ស្វាហាប់",
    labelEn: "Energetic",
    prompt: "Upbeat, enthusiastic, engaging presenter tone full of energy.",
  },
  {
    id: "calm",
    labelKm: "ស្ងប់ស្ងាត់",
    labelEn: "Calm",
    prompt: "Calm, soothing, unhurried voice ideal for relaxation and meditation.",
  },
  {
    id: "dramatic",
    labelKm: "រន្ធត់/អារម្មណ៍",
    labelEn: "Dramatic",
    prompt: "Deeply expressive, cinematic voice with deliberate pauses and dramatic weight.",
  },
  {
    id: "teacher",
    labelKm: "គ្រូបង្រៀន",
    labelEn: "Teacher",
    prompt: "Patient, clear, encouraging educator tone articulating every syllable cleanly.",
  },
  {
    id: "sales",
    labelKm: "ផ្សាយពាណិជ្ជកម្ម",
    labelEn: "Commercial",
    prompt: "Bright, persuasive, friendly commercial narrator tone with lively rhythm.",
  },
];

export const EMOTION_OPTIONS = [
  { id: "neutral", labelKm: "ធម្មជាតិ (Neutral)", prompt: "natural balanced emotion" },
  { id: "warm", labelKm: "កក់ក្ដៅ (Warm)", prompt: "warm, kind, welcoming emotion" },
  { id: "cheerful", labelKm: "រីករាយ (Cheerful)", prompt: "bright, smiling, cheerful tone" },
  { id: "confident", labelKm: "ជឿជាក់ (Confident)", prompt: "confident, decisive, trustworthy delivery" },
  { id: "calm", labelKm: "ស្ងប់ស្ងាត់ (Calm)", prompt: "calm, relaxed, soothing voice" },
  { id: "serious", labelKm: "ម៉ឺងម៉ាត់ (Serious)", prompt: "serious, composed, authoritative tone" },
  { id: "gentle", labelKm: "ស្រទន់ (Gentle)", prompt: "soft, tender, intimate speaking manner" },
  { id: "excited", labelKm: "រំភើប (Excited)", prompt: "energetic, excited, animated enthusiasm" },
];

export const EXPRESSIVE_TAGS = [
  { tag: "<breath>", labelKm: "ដកដង្ហើម", labelEn: "Breath" },
  { tag: "<laugh>", labelKm: "សើច", labelEn: "Laugh" },
  { tag: "<gasp>", labelKm: "ភ្ញាក់ផ្អើល", labelEn: "Gasp" },
  { tag: "|yeah|", labelKm: "មែនហើយ", labelEn: "Yeah" },
  { tag: "|mhm|", labelKm: "អឹម", labelEn: "Mhm" },
];

export const DEFAULT_VOICE_TRAITS: CustomVoiceTraits = {
  pitch: 0,
  pace: 0,
  warmth: 65,
  energy: 55,
  expressiveness: 60,
  clarity: 80,
  emotion: "warm",
  ageImpression: "adult",
  accentNote: "",
};

export function buildVoiceStylePrompt(traits: CustomVoiceTraits, baseNote?: string): string {
  const parts: string[] = [];

  if (traits.pitch <= -45) parts.push("very deep, low-pitched resonant voice");
  else if (traits.pitch <= -15) parts.push("slightly lower, rich chest voice");
  else if (traits.pitch >= 45) parts.push("bright, high-pitched light voice");
  else if (traits.pitch >= 15) parts.push("slightly higher, crisp melodic pitch");
  else parts.push("balanced natural mid-range pitch");

  if (traits.pace <= -45) parts.push("slow, unhurried, deliberate pacing with gentle pauses");
  else if (traits.pace <= -15) parts.push("relaxed, measured tempo");
  else if (traits.pace >= 45) parts.push("brisk, fast, lively speaking pace");
  else if (traits.pace >= 15) parts.push("slightly upbeat conversational tempo");
  else parts.push("steady, natural speaking pace");

  if (traits.warmth >= 75) parts.push("very warm, friendly, smooth vocal texture");
  else if (traits.warmth <= 30) parts.push("crisp, clean, objective vocal texture");

  if (traits.energy >= 75) parts.push("high energy and dynamic presence");
  else if (traits.energy <= 30) parts.push("low-key, soft-spoken calm energy");

  if (traits.expressiveness >= 75) parts.push("richly expressive intonation and emotional nuance");
  else if (traits.expressiveness <= 30) parts.push("even, controlled, steady intonation");

  if (traits.clarity >= 80) parts.push("crystal-clear articulation and pronunciation");

  const emotionObj = EMOTION_OPTIONS.find((e) => e.id === traits.emotion);
  if (emotionObj) parts.push(emotionObj.prompt);

  if (traits.ageImpression === "young") parts.push("youthful speaker impression");
  else if (traits.ageImpression === "mature") parts.push("mature, experienced speaker impression");

  if (traits.accentNote.trim()) parts.push(traits.accentNote.trim());
  if (baseNote?.trim()) parts.push(baseNote.trim());

  return parts.join(", ");
}

export const DEFAULT_AUDIO_FX: AudioFxSettings = {
  presetId: "original",
  speed: 1,
  gainDb: 0,
  bassDb: 0,
  midDb: 0,
  trebleDb: 0,
  reverbWet: 0,
};

export const AUDIO_FX_PRESETS: Array<{ id: string; labelKm: string; labelEn: string; settings: AudioFxSettings }> = [
  {
    id: "original",
    labelKm: "ដើម",
    labelEn: "Original",
    settings: { presetId: "original", speed: 1, gainDb: 0, bassDb: 0, midDb: 0, trebleDb: 0, reverbWet: 0 },
  },
  {
    id: "podcast",
    labelKm: "ផតខាស",
    labelEn: "Podcast",
    settings: { presetId: "podcast", speed: 1, gainDb: 2, bassDb: 4, midDb: -1, trebleDb: 3, reverbWet: 0.04 },
  },
  {
    id: "radio",
    labelKm: "វិទ្យុ FM",
    labelEn: "FM Radio",
    settings: { presetId: "radio", speed: 1.05, gainDb: 3.5, bassDb: 3, midDb: 4, trebleDb: 2, reverbWet: 0 },
  },
  {
    id: "studio",
    labelKm: "ស្ទូឌីយោច្បាស់",
    labelEn: "Studio Crisp",
    settings: { presetId: "studio", speed: 1, gainDb: 1.5, bassDb: 1.5, midDb: 1, trebleDb: 4.5, reverbWet: 0.08 },
  },
  {
    id: "hall",
    labelKm: "បន្ទប់ធំ / Echo",
    labelEn: "Hall Reverb",
    settings: { presetId: "hall", speed: 0.95, gainDb: 1, bassDb: 2, midDb: -2, trebleDb: 1.5, reverbWet: 0.36 },
  },
];

export const AGENT_PERSONAS = [
  {
    id: "assistant",
    labelKm: "ជំនួយការទូទៅ",
    labelEn: "General Assistant",
    instruction:
      "You are a warm, helpful bilingual AI Voice Agent fluent in Khmer and English. Give clear, well-paced answers suited to being read aloud as natural speech. Keep formatting clean with no heavy markdown.",
  },
  {
    id: "scriptwriter",
    labelKm: "អ្នកនិពន្ធស្គ្រីប",
    labelEn: "Script Writer",
    instruction:
      "You are a broadcast voiceover script writer fluent in Khmer and English. When asked for content, produce ready-to-read narration scripts with smooth rhythm and clear punctuation. Avoid unnecessary meta commentary.",
  },
  {
    id: "storyteller",
    labelKm: "អ្នកនិទានរឿង",
    labelEn: "Storyteller",
    instruction:
      "You are a vivid, expressive storyteller fluent in Khmer and English. Craft atmospheric short stories and fables with gentle pacing suitable for spoken audio.",
  },
  {
    id: "translator",
    labelKm: "អ្នកបកប្រែ",
    labelEn: "Translator",
    instruction:
      "You are an expert Khmer-English translator. Translate naturally so the spoken result sounds like a native speaker. Return the clean translation first.",
  },
  {
    id: "tutor",
    labelKm: "គ្រូបង្រៀន",
    labelEn: "Tutor",
    instruction:
      "You are a patient, encouraging bilingual tutor. Explain ideas simply in natural spoken Khmer or English matching the user's message.",
  },
];

export const SINGLE_SAMPLES = [
  {
    id: "km-welcome",
    labelKm: "សារស្វាគមន៍",
    labelEn: "Welcome",
    language: "km-KH",
    styleId: "natural",
    text: "សួស្តី! សូមស្វាគមន៍មកកាន់ សំឡេង AI។ អ្នកអាចវាយបញ្ចូលអត្ថបទជាភាសាខ្មែរ ឬភាសាផ្សេងៗ រួចបម្លែងទៅជាសំឡេងដែលស្តាប់ទៅច្បាស់ និងដូចមនុស្សពិតៗបានយ៉ាងងាយស្រួល។",
  },
  {
    id: "km-news",
    labelKm: "ព័ត៌មានខ្លី",
    labelEn: "News",
    language: "km-KH",
    styleId: "news",
    text: "សូមជម្រាបសួរទស្សនិកជនជាទីមេត្រី។ ថ្ងៃនេះបច្ចេកវិទ្យាបញ្ញាសិប្បនិម្មិតបានជួយឱ្យការបង្កើតមាតិកាសំឡេង ការអានសៀវភៅ និងការអប់រំ កាន់តែមានភាពងាយស្រួល និងរហ័សជាងមុន។",
  },
  {
    id: "km-story",
    labelKm: "និទានរឿង",
    labelEn: "Story",
    language: "km-KH",
    styleId: "story",
    text: "កាលពីព្រេងនាយ នៅក្នុងភូមិតូចមួយក្បែរដងទន្លេមេគង្គ មានដើមត្នោតធំៗជាច្រើនដុះជាជួរ។ រាល់ល្ងាច អ្នកភូមិតែងមកជួបជុំគ្នាស្តាប់រឿងនិទានក្រោមខ្យល់ត្រជាក់ និងពន្លឺព្រះច័ន្ទ។",
  },
  {
    id: "km-promo",
    labelKm: "ផ្សាយពាណិជ្ជកម្ម",
    labelEn: "Promo",
    language: "km-KH",
    styleId: "sales",
    text: "ឱកាសពិសេសមកដល់ហើយ! ទទួលបានបទពិសោធន៍ថ្មីជាមួយផលិតផលគុណភាពខ្ពស់ បញ្ចុះតម្លៃពិសេសសម្រាប់អតិថិជនដំបូង ១០០ នាក់។ កុំឱ្យឱកាសនេះកន្លងផុតទៅឱ្យសោះ!",
  },
  {
    id: "en-intro",
    labelKm: "English",
    labelEn: "English",
    language: "en-US",
    styleId: "energetic",
    text: "Welcome to our audio studio. Write any script, design your own custom voice style, dial in studio EQ and reverb, and export broadcast-ready speech in seconds.",
  },
];

export const DEFAULT_SPEAKERS: SpeakerProfile[] = [
  {
    id: "A",
    name: "Sokha",
    voice: "Puck",
    style: "Warm, enthusiastic podcast host",
  },
  {
    id: "B",
    name: "Dara",
    voice: "Kore",
    style: "Thoughtful, articulate co-host",
  },
];

export const SAMPLE_DIALOGUE_LINES = [
  {
    id: "line-1",
    speakerId: "A" as const,
    text: "សួស្តីដារ៉ា! ថ្ងៃនេះយើងមកនិយាយអំពីរបៀបបង្កើតស្ទីលសំឡេងផ្ទាល់ខ្លួន និងបម្លែងអក្សរខ្មែរទៅជាសំឡេងដោយប្រើ AI។",
  },
  {
    id: "line-2",
    speakerId: "B" as const,
    text: "សួស្តីសុខា! <breath> ពិតជាអស្ចារ្យណាស់ ឥឡូវនេះយើងអាចថតសំឡេងគំរូ រួចកែ EQ និង Reverb ឱ្យដូចស្ទូឌីយោពិតៗ។",
  },
  {
    id: "line-3",
    speakerId: "A" as const,
    text: "មែនហើយ! |yeah| អ្នកបង្កើតមាតិកា និងផតខាសអាចសន្សំពេលវេលាបានច្រើនណាស់។ <laugh>",
  },
];
