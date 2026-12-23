import "dotenv/config";
import express, { type Request, type RequestHandler } from "express";
import path from "path";
import fs from "fs";
import os from "os";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);
const ALLOWED_MODELS = new Set(["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"]);
const ALLOWED_AUDIO_MIMES = new Set([
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/mp3",
  "audio/mpeg",
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
  "audio/flac",
]);
const MAX_SINGLE_TEXT_LENGTH = 5000;
const MAX_DIALOGUE_LINES = 40;
const MAX_LINE_TEXT_LENGTH = 1000;
const MAX_SAMPLE_AUDIO_BYTES = 8 * 1024 * 1024; // 8MB decoded
const MACHINE_SETTINGS_DIR = path.join(os.homedir(), ".my-somleng");
const MACHINE_SETTINGS_FILE = path.join(MACHINE_SETTINGS_DIR, "settings.json");

function loadMachineGeminiApiKey(): string {
  try {
    const settings = JSON.parse(fs.readFileSync(MACHINE_SETTINGS_FILE, "utf8")) as { geminiApiKey?: unknown };
    if (typeof settings.geminiApiKey !== "string") {
      throw new Error(`Invalid Gemini API key setting in ${MACHINE_SETTINGS_FILE}`);
    }
    return settings.geminiApiKey.trim();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return "";
    }
    throw error;
  }
}

let machineGeminiApiKey = loadMachineGeminiApiKey();

function getGeminiApiKey(): string {
  return machineGeminiApiKey || process.env.GEMINI_API_KEY?.trim() || "";
}

function createAudioAi(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getGeminiApiKey(),
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function createTextAi(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getGeminiApiKey(),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const requireGeminiApiKey: RequestHandler = (req, res, next) => {
  if (!getGeminiApiKey()) {
    res.status(401).json({
      error: "សូមបញ្ចូល Gemini API key នៅ Settings ឬកំណត់ GEMINI_API_KEY ក្នុងឯកសារ .env។",
    });
    return;
  }
  next();
};

function isLoopbackRequest(req: Request): boolean {
  const address = req.socket.remoteAddress;
  return address === "127.0.0.1" || address === "::1" || Boolean(address?.match(/^::ffff:127(?:\.\d{1,3}){3}$/));
}

const requireLoopbackRequest: RequestHandler = (req, res, next) => {
  if (!isLoopbackRequest(req)) {
    res.status(403).json({ error: "Machine API key settings can only be changed from this computer." });
    return;
  }
  next();
};

function saveMachineGeminiApiKey(apiKey: string): void {
  fs.mkdirSync(MACHINE_SETTINGS_DIR, { recursive: true, mode: 0o700 });
  const tempFile = `${MACHINE_SETTINGS_FILE}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tempFile, JSON.stringify({ geminiApiKey: apiKey }), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tempFile, MACHINE_SETTINGS_FILE);
  } catch (error) {
    fs.rmSync(tempFile, { force: true });
    throw error;
  }
}

function removeMachineGeminiApiKey(): void {
  try {
    fs.unlinkSync(MACHINE_SETTINGS_FILE);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
}

interface WavInfo {
  durationSec: number;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
}

function parseWavInfo(buffer: Buffer): WavInfo {
  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;
  let dataSize = Math.max(0, buffer.length - 44);

  if (buffer.length >= 44 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WAVE") {
    let offset = 12;
    while (offset + 8 <= buffer.length) {
      const chunkId = buffer.toString("ascii", offset, offset + 4);
      const chunkSize = buffer.readUInt32LE(offset + 4);
      if (chunkId === "fmt " && offset + 24 <= buffer.length) {
        channels = buffer.readUInt16LE(offset + 10) || 1;
        sampleRate = buffer.readUInt32LE(offset + 12) || 24000;
        bitsPerSample = buffer.readUInt16LE(offset + 22) || 16;
      } else if (chunkId === "data") {
        dataSize = Math.min(chunkSize, Math.max(0, buffer.length - (offset + 8)));
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
  }

  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const durationSec = byteRate > 0 ? dataSize / byteRate : 0;

  return {
    durationSec: Number(durationSec.toFixed(2)),
    sampleRate,
    channels,
    bitsPerSample,
  };
}

const QUALITY_PRESET_PROMPTS: Record<string, string> = {
  broadcast_hd:
    "crystal-clear broadcast studio condenser microphone quality, crisp articulation, balanced warmth, clean pacing",
  podcast_warm:
    "warm intimate podcast studio microphone presence, natural breathing, rich clarity",
  audiobook:
    "clean balanced audiobook studio narration, clear pronunciation, steady expressive cadence",
  fast: "",
};

function appendQualityPrompt(style: string, preset?: unknown): string {
  const key = typeof preset === "string" ? preset : "broadcast_hd";
  const cue = QUALITY_PRESET_PROMPTS[key] || "";
  if (!cue) return style;
  return style ? `${style}, ${cue}` : cue;
}

/**
 * Gently peak-normalizes 16-bit PCM WAV data to ~ -1.2 dBFS (capped at 2.5x gain)
 * so synthesized Khmer and English speech sounds crisp, clear, and broadcast-balanced.
 */
function normalizeWavPcm(input: Buffer): { buffer: Buffer; normalized: boolean } {
  if (
    input.length < 44 ||
    input.toString("ascii", 0, 4) !== "RIFF" ||
    input.toString("ascii", 8, 12) !== "WAVE"
  ) {
    return { buffer: input, normalized: false };
  }

  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;
  let offset = 12;

  while (offset + 8 <= input.length) {
    const chunkId = input.toString("ascii", offset, offset + 4);
    const chunkSize = input.readUInt32LE(offset + 4);
    if (chunkId === "fmt " && offset + 24 <= input.length) {
      bitsPerSample = input.readUInt16LE(offset + 22) || 16;
    } else if (chunkId === "data") {
      dataStart = offset + 8;
      dataSize = Math.min(chunkSize, Math.max(0, input.length - dataStart));
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (bitsPerSample !== 16 || dataStart < 0 || dataSize < 4) {
    return { buffer: input, normalized: false };
  }

  const out = Buffer.from(input);
  let peak = 0;
  for (let i = dataStart; i + 1 < dataStart + dataSize; i += 2) {
    const sample = Math.abs(out.readInt16LE(i));
    if (sample > peak) peak = sample;
  }

  const targetPeak = 28500; // ~ -1.2 dBFS
  if (peak < 500 || peak >= targetPeak * 0.96) {
    return { buffer: out, normalized: false };
  }

  const gain = Math.min(2.5, targetPeak / peak);
  for (let i = dataStart; i + 1 < dataStart + dataSize; i += 2) {
    const sample = out.readInt16LE(i);
    const scaled = Math.max(-32768, Math.min(32767, Math.round(sample * gain)));
    out.writeInt16LE(scaled, i);
  }
  return { buffer: out, normalized: true };
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const errObj = error as { status?: number; message?: string; code?: string };
  const rawMessage = errObj?.message || "Unknown server error";
  const statusCode = typeof errObj?.status === "number" ? errObj.status : 500;

  if (statusCode === 403 || rawMessage.includes("PERMISSION_DENIED") || rawMessage.includes("API_KEY_INVALID")) {
    return {
      status: statusCode === 403 ? 403 : 400,
      message: "API key មិនត្រឹមត្រូវ ឬគ្មានសិទ្ធិប្រើប្រាស់។ សូមពិនិត្យ key នៅ Settings។",
    };
  }

  if (statusCode === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "ឈានដល់ដែនកំណត់សំណើ (Quota) ហើយ។ សូមរង់ចាំបន្តិចរួចសាកល្បងម្ដងទៀត ឬពិនិត្យគម្រោង Gemini API របស់អ្នក។",
    };
  }

  if (statusCode === 404 || rawMessage.includes("NOT_FOUND")) {
    return {
      status: 404,
      message: "រកមិនឃើញម៉ូដែល AI ទេ។ សូមសាកល្បងម្ដងទៀតពេលក្រោយ។",
    };
  }

  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: `មានបញ្ហាក្នុងការដំណើរការ AI៖ ${rawMessage}`,
  };
}

function clamp(num: unknown, min: number, max: number, fallback: number): number {
  const n = typeof num === "number" && Number.isFinite(num) ? num : fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/settings/api-key", requireLoopbackRequest, (_req, res) => {
    res.json({
      configured: Boolean(getGeminiApiKey()),
      storedOnMachine: Boolean(machineGeminiApiKey),
      source: machineGeminiApiKey ? "machine" : process.env.GEMINI_API_KEY?.trim() ? "environment" : "none",
    });
  });

  app.put("/api/settings/api-key", requireLoopbackRequest, (req, res) => {
    const body = req.body as { apiKey?: unknown };
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    if (!apiKey || apiKey.length > 512) {
      res.status(400).json({ error: "សូមបញ្ចូល Gemini API key ត្រឹមត្រូវ។" });
      return;
    }

    try {
      saveMachineGeminiApiKey(apiKey);
      machineGeminiApiKey = apiKey;
      res.json({ configured: true, storedOnMachine: true, source: "machine" });
    } catch (error) {
      console.error("Could not save machine Gemini API key:", error);
      res.status(500).json({ error: "មិនអាចរក្សាទុក API key លើម៉ាស៊ីននេះបានទេ។" });
    }
  });

  app.delete("/api/settings/api-key", requireLoopbackRequest, (_req, res) => {
    try {
      removeMachineGeminiApiKey();
      machineGeminiApiKey = "";
      res.json({
        configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        storedOnMachine: false,
        source: process.env.GEMINI_API_KEY?.trim() ? "environment" : "none",
      });
    } catch (error) {
      console.error("Could not remove machine Gemini API key:", error);
      res.status(500).json({ error: "មិនអាចលុប API key ចេញពីម៉ាស៊ីននេះបានទេ។" });
    }
  });

  app.get("/api/audio/engines", (_req, res) => {
    res.json({
      engines: [
        { id: "tts-studio", model: "gemini-3.8-flash-tts", label: "Studio HD TTS", sampleRate: 24000 },
        { id: "tts-lite", model: "gemini-3.8-flash-lite-tts", label: "Standard Fast TTS", sampleRate: 24000 },
        { id: "tts-stream", model: "gemini-3.8-flash-lite-tts", label: "Live Stream PCM", sampleRate: 24000 },
        { id: "transcribe", model: "gemini-3.5-transcribe", label: "HD Audio Transcribe", sampleRate: 24000 },
        { id: "voice-design", model: "gemini-helium", label: "Voice Style Analyzer", sampleRate: 24000 },
      ],
    });
  });

  app.post("/api/tts/single", requireGeminiApiKey, async (req, res) => {
    try {
      const body = req.body as {
        text?: unknown;
        voice?: unknown;
        language?: unknown;
        style?: unknown;
        model?: unknown;
        qualityPreset?: unknown;
        normalize?: unknown;
      };

      const text = typeof body.text === "string" ? body.text.trim() : "";
      const voice = typeof body.voice === "string" && ALLOWED_VOICES.has(body.voice) ? body.voice : "Kore";
      const language = typeof body.language === "string" ? body.language.trim() : "";
      const rawStyle = typeof body.style === "string" ? body.style.trim().slice(0, 500) : "";
      const qualityPreset =
        typeof body.qualityPreset === "string" && body.qualityPreset in QUALITY_PRESET_PROMPTS
          ? body.qualityPreset
          : "broadcast_hd";
      const style = appendQualityPrompt(rawStyle, qualityPreset);
      const shouldNormalize = body.normalize !== false;
      const model =
        typeof body.model === "string" && ALLOWED_MODELS.has(body.model)
          ? body.model
          : "gemini-3.8-flash-tts";

      if (!text) {
        res.status(400).json({ error: "សូមបញ្ចូលអត្ថបទមុនពេលបង្កើតសំឡេង។" });
        return;
      }

      if (text.length > MAX_SINGLE_TEXT_LENGTH) {
        res.status(400).json({
          error: `អត្ថបទវែងពេក (អតិបរមា ${MAX_SINGLE_TEXT_LENGTH} តួអក្សរ)។`,
        });
        return;
      }

      const speechConfigItem: { voice: string; language?: string } = { voice };
      if (language && language !== "auto") {
        speechConfigItem.language = language;
      }

      const inputBlock: {
        type: "text";
        text: string;
        annotations?: Array<{ type: "speech_metadata"; style: string }>;
      } = {
        type: "text",
        text,
      };

      if (style) {
        inputBlock.annotations = [{ type: "speech_metadata", style }];
      }

      const interaction = await createAudioAi().interactions.create({
        model,
        input: [inputBlock],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [speechConfigItem],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: "ម៉ូដែល AI មិនបានផ្ដល់ទិន្នន័យសំឡេងត្រឡប់មកវិញទេ។ សូមសាកល្បងម្ដងទៀត។" });
        return;
      }

      const rawWavBuffer = Buffer.from(audio.data, "base64");
      const normResult = shouldNormalize
        ? normalizeWavPcm(rawWavBuffer)
        : { buffer: rawWavBuffer, normalized: false };
      const wavBuffer = normResult.buffer;
      const wavInfo = parseWavInfo(wavBuffer);

      res.json({
        audioBase64: wavBuffer.toString("base64"),
        mimeType: audio.mime_type || "audio/wav",
        model,
        ...wavInfo,
        byteSize: wavBuffer.length,
        normalized: normResult.normalized,
        qualityPreset,
      });
    } catch (error) {
      console.error("Single TTS error:", error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post("/api/tts/dialogue", requireGeminiApiKey, async (req, res) => {
    try {
      const body = req.body as {
        speakers?: unknown;
        lines?: unknown;
      };

      if (!Array.isArray(body.speakers) || body.speakers.length < 2) {
        res.status(400).json({ error: "សូមកំណត់អ្នកនិយាយយ៉ាងតិច ២ នាក់។" });
        return;
      }

      if (!Array.isArray(body.lines) || body.lines.length === 0) {
        res.status(400).json({ error: "សូមបញ្ចូលបន្ទាត់សន្ទនាយ៉ាងតិច ១។" });
        return;
      }

      if (body.lines.length > MAX_DIALOGUE_LINES) {
        res.status(400).json({ error: `ចំនួនបន្ទាត់សន្ទនាអតិបរមា ${MAX_DIALOGUE_LINES} បន្ទាត់។` });
        return;
      }

      const normalizedSpeakers = body.speakers
        .slice(0, 2)
        .map((speakerItem: unknown, index: number) => {
          const item = speakerItem as { name?: unknown; voice?: unknown; style?: unknown };
          const name = typeof item?.name === "string" && item.name.trim() ? item.name.trim().slice(0, 40) : `Speaker${index + 1}`;
          const voice = typeof item?.voice === "string" && ALLOWED_VOICES.has(item.voice) ? item.voice : index === 0 ? "Puck" : "Kore";
          const style = typeof item?.style === "string" ? item.style.trim().slice(0, 400) : "";
          return { name, voice, style };
        });

      const speakerMap = new Map(normalizedSpeakers.map((s) => [s.name, s]));

      const inputBlocks = body.lines
        .map((lineItem: unknown) => {
          const item = lineItem as { speaker?: unknown; text?: unknown; style?: unknown };
          const rawSpeaker = typeof item?.speaker === "string" ? item.speaker.trim() : normalizedSpeakers[0].name;
          const speakerObj = speakerMap.get(rawSpeaker) || normalizedSpeakers[0];
          const text = typeof item?.text === "string" ? item.text.trim().slice(0, MAX_LINE_TEXT_LENGTH) : "";
          const style = typeof item?.style === "string" && item.style.trim() ? item.style.trim().slice(0, 400) : speakerObj.style;

          if (!text) return null;

          const annotation: { type: "speech_metadata"; speaker: string; style?: string } = {
            type: "speech_metadata",
            speaker: speakerObj.name,
          };
          if (style) {
            annotation.style = style;
          }

          return {
            type: "text" as const,
            text: `${speakerObj.name}: ${text}`,
            annotations: [annotation],
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      if (inputBlocks.length === 0) {
        res.status(400).json({ error: "សូមបញ្ចូលអត្ថបទនៅក្នុងបន្ទាត់សន្ទនាយ៉ាងតិច ១។" });
        return;
      }

      const interaction = await createAudioAi().interactions.create({
        model: "gemini-3.8-flash-tts",
        input: inputBlocks,
        response_format: { type: "audio" },
        generation_config: {
          speech_config: {
            speakers: normalizedSpeakers.map((s) => ({
              speaker: s.name,
              voice: s.voice,
            })),
          },
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: "ម៉ូដែល AI មិនបានផ្ដល់ទិន្នន័យសំឡេងសន្ទនាត្រឡប់មកវិញទេ។ សូមសាកល្បងម្ដងទៀត។" });
        return;
      }

      const rawWavBuffer = Buffer.from(audio.data, "base64");
      const normResult = normalizeWavPcm(rawWavBuffer);
      const wavBuffer = normResult.buffer;
      const wavInfo = parseWavInfo(wavBuffer);

      res.json({
        audioBase64: wavBuffer.toString("base64"),
        mimeType: audio.mime_type || "audio/wav",
        model: "gemini-3.8-flash-tts",
        ...wavInfo,
        byteSize: wavBuffer.length,
        normalized: normResult.normalized,
      });
    } catch (error) {
      console.error("Dialogue TTS error:", error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post("/api/voice/analyze", requireGeminiApiKey, async (req, res) => {
    try {
      const body = req.body as {
        audioBase64?: unknown;
        mimeType?: unknown;
      };

      const rawBase64 = typeof body.audioBase64 === "string" ? body.audioBase64.trim() : "";
      const rawMime = typeof body.mimeType === "string" ? body.mimeType.split(";")[0].trim().toLowerCase() : "audio/wav";
      const mimeType = ALLOWED_AUDIO_MIMES.has(rawMime) ? rawMime : "audio/wav";

      if (!rawBase64) {
        res.status(400).json({ error: "សូមថត ឬបង្ហោះឯកសារសំឡេងគំរូជាមុនសិន។" });
        return;
      }

      const byteLength = Buffer.byteLength(rawBase64, "base64");
      if (byteLength > MAX_SAMPLE_AUDIO_BYTES) {
        res.status(400).json({ error: "ឯកសារសំឡេងធំពេក (អតិបរមា 8 MB)។ សូមប្រើឃ្លីបខ្លីប្រហែល ៥ ទៅ ៣០ វិនាទី។" });
        return;
      }

      const interaction = await createTextAi().interactions.create({
        model: "gemini-helium",
        input: [
          {
            type: "audio",
            mime_type: mimeType,
            data: rawBase64,
          },
          {
            type: "text",
            text: [
              "Analyze the speaker's vocal style and delivery characteristics in this audio sample so we can design a matching AI text-to-speech voice persona.",
              "Pick the closest base voice from exactly: Kore (female, clear calm), Zephyr (female, bright warm), Puck (male, lively warm), Charon (male, deep authoritative), Fenrir (male, energetic decisive).",
              "Transcribe briefly what was said (in the original spoken language) if clear.",
              "Write descriptionKm, suggestedName, genderImpressionKm, and ageImpressionKm in natural Khmer.",
              "Write stylePrompt in concise English optimized for a TTS voice director (describing pitch, resonance, pace, warmth, breathing, clarity, emotion, cadence, and texture — do NOT name real people).",
            ].join(" "),
          },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              baseVoice: {
                type: "string",
                enum: ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"],
              },
              suggestedName: { type: "string" },
              language: { type: "string" },
              genderImpressionKm: { type: "string" },
              ageImpressionKm: { type: "string" },
              descriptionKm: { type: "string" },
              stylePrompt: { type: "string" },
              sampleTranscript: { type: "string" },
              pitch: { type: "number" },
              pace: { type: "number" },
              warmth: { type: "number" },
              energy: { type: "number" },
              expressiveness: { type: "number" },
              clarity: { type: "number" },
              emotion: {
                type: "string",
                enum: ["neutral", "warm", "cheerful", "confident", "calm", "serious", "gentle", "excited"],
              },
              ageImpression: {
                type: "string",
                enum: ["young", "adult", "mature"],
              },
            },
            required: [
              "baseVoice",
              "suggestedName",
              "language",
              "genderImpressionKm",
              "ageImpressionKm",
              "descriptionKm",
              "stylePrompt",
              "sampleTranscript",
              "pitch",
              "pace",
              "warmth",
              "energy",
              "expressiveness",
              "clarity",
              "emotion",
              "ageImpression",
            ],
          },
        },
        store: false,
      });

      const rawJson = interaction.output_text?.trim() || "{}";
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const baseVoice =
        typeof parsed.baseVoice === "string" && ALLOWED_VOICES.has(parsed.baseVoice)
          ? parsed.baseVoice
          : "Kore";

      res.json({
        baseVoice,
        suggestedName: typeof parsed.suggestedName === "string" && parsed.suggestedName.trim()
          ? parsed.suggestedName.trim().slice(0, 40)
          : "សំឡេងផ្ទាល់ខ្លួន",
        language: typeof parsed.language === "string" && parsed.language.trim() ? parsed.language.trim() : "km-KH",
        genderImpressionKm: typeof parsed.genderImpressionKm === "string" ? parsed.genderImpressionKm : "ធម្មជាតិ",
        ageImpressionKm: typeof parsed.ageImpressionKm === "string" ? parsed.ageImpressionKm : "មជ្ឈិម",
        descriptionKm: typeof parsed.descriptionKm === "string" ? parsed.descriptionKm : "សំឡេងបានវិភាគរួចរាល់",
        stylePrompt: typeof parsed.stylePrompt === "string" ? parsed.stylePrompt.slice(0, 450) : "Natural, clear speaking voice.",
        sampleTranscript: typeof parsed.sampleTranscript === "string" ? parsed.sampleTranscript.slice(0, 500) : "",
        traits: {
          pitch: clamp(parsed.pitch, -100, 100, 0),
          pace: clamp(parsed.pace, -100, 100, 0),
          warmth: clamp(parsed.warmth, 0, 100, 60),
          energy: clamp(parsed.energy, 0, 100, 55),
          expressiveness: clamp(parsed.expressiveness, 0, 100, 60),
          clarity: clamp(parsed.clarity, 0, 100, 80),
          emotion: typeof parsed.emotion === "string" ? parsed.emotion : "neutral",
          ageImpression: typeof parsed.ageImpression === "string" ? parsed.ageImpression : "adult",
          accentNote: "",
        },
      });
    } catch (error) {
      console.error("Voice analyze error:", error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post("/api/script/enhance", requireGeminiApiKey, async (req, res) => {
    try {
      const body = req.body as {
        text?: unknown;
        action?: unknown;
        mode?: unknown;
      };

      const text = typeof body.text === "string" ? body.text.trim() : "";
      const action = typeof body.action === "string" ? body.action : "polish";

      if (!text) {
        res.status(400).json({ error: "សូមបញ្ចូលអត្ថបទមុនពេលឱ្យ AI កែលម្អ។" });
        return;
      }

      if (text.length > MAX_SINGLE_TEXT_LENGTH) {
        res.status(400).json({ error: `អត្ថបទវែងពេក (អតិបរមា ${MAX_SINGLE_TEXT_LENGTH} តួអក្សរ)។` });
        return;
      }

      const instructionMap: Record<string, string> = {
        polish:
          "Proofread and polish this text in the same language so it reads smoothly, naturally, and cleanly for voiceover narration. Fix spelling, spacing, and awkward phrasing. Return ONLY the polished text without explanations.",
        news:
          "Rewrite this text in the same language as a crisp, formal, trustworthy broadcast news anchor script ready for text-to-speech. Return ONLY the script text without explanations.",
        podcast:
          "Rewrite this text in the same language as a warm, friendly, conversational podcast voiceover with natural pauses. You may sparingly add subtle cues like <breath> when natural. Return ONLY the script text.",
        shorten:
          "Condense this text in the same language into a concise, punchy ~30% to 50% shorter version suitable for a quick voiceover while preserving the core message. Return ONLY the shortened text.",
        expand:
          "Expand this brief idea into a richer, well-paced, engaging voiceover script in the same language (around 2 to 4 natural sentences). Return ONLY the script text.",
      };

      const taskInstruction = instructionMap[action] || instructionMap.polish;

      const interaction = await createTextAi().interactions.create({
        model: "gemini-helium",
        system_instruction:
          "You are an expert multilingual broadcast script editor specializing in Khmer and English voiceovers. Output only the final ready-to-read script text with zero markdown fences, zero headings, and zero commentary.",
        input: `${taskInstruction}\n\n---\n${text}`,
        store: false,
      });

      const resultText = interaction.output_text?.trim();
      if (!resultText) {
        res.status(502).json({ error: "AI មិនអាចកែលម្អអត្ថបទបានទេ។ សូមសាកល្បងម្ដងទៀត។" });
        return;
      }

      res.json({ text: resultText });
    } catch (error) {
      console.error("Script enhance error:", error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post("/api/agent/chat", requireGeminiApiKey, async (req, res) => {
    try {
      const body = req.body as {
        messages?: unknown;
        systemInstruction?: unknown;
        lang?: unknown;
      };

      const rawMessages = Array.isArray(body.messages) ? body.messages.slice(-14) : [];
      const validMessages = rawMessages
        .map((m: unknown) => {
          const item = m as { role?: unknown; text?: unknown };
          const role = item?.role === "assistant" ? "assistant" : "user";
          const text = typeof item?.text === "string" ? item.text.trim().slice(0, 2000) : "";
          return text ? { role, text } : null;
        })
        .filter((m): m is { role: "user" | "assistant"; text: string } => m !== null);

      if (validMessages.length === 0) {
        res.status(400).json({ error: "សូមវាយសារទៅកាន់ AI Agent ជាមុនសិន។" });
        return;
      }

      const langHint = body.lang === "en" ? "Prefer English unless the user writes in Khmer." : "Prefer natural Khmer unless the user writes in English.";
      const persona =
        typeof body.systemInstruction === "string" && body.systemInstruction.trim()
          ? body.systemInstruction.trim().slice(0, 600)
          : "You are a helpful AI Voice Agent fluent in Khmer and English.";

      const transcriptInput = validMessages
        .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`)
        .join("\n\n");

      const interaction = await createTextAi().interactions.create({
        model: "gemini-helium",
        system_instruction: `${persona} ${langHint} Keep responses concise and natural to speak aloud.`,
        input: `${transcriptInput}\n\nAssistant:`,
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: "AI Agent មិនបានឆ្លើយតបទេ។ សូមសាកល្បងម្ដងទៀត។" });
        return;
      }

      res.json({ reply });
    } catch (error) {
      console.error("Agent chat error:", error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post("/api/audio/transcribe", requireGeminiApiKey, async (req, res) => {
    try {
      const body = req.body as {
        audioBase64?: unknown;
        mimeType?: unknown;
        languageHint?: unknown;
      };

      const rawBase64 = typeof body.audioBase64 === "string" ? body.audioBase64.trim() : "";
      const rawMime = typeof body.mimeType === "string" ? body.mimeType.split(";")[0].trim().toLowerCase() : "audio/wav";
      const mimeType = ALLOWED_AUDIO_MIMES.has(rawMime) ? rawMime : "audio/wav";
      const langHint =
        typeof body.languageHint === "string" && body.languageHint.trim() && body.languageHint !== "auto"
          ? body.languageHint.trim().slice(0, 20)
          : "";

      if (!rawBase64) {
        res.status(400).json({ error: "សូមថត ឬបង្ហោះឯកសារសំឡេងជាមុនសិន។" });
        return;
      }

      const byteLength = Buffer.byteLength(rawBase64, "base64");
      if (byteLength > MAX_SAMPLE_AUDIO_BYTES) {
        res.status(400).json({ error: "ឯកសារសំឡេងធំពេក (អតិបរមា 8 MB)។" });
        return;
      }

      const promptText = langHint
        ? `Transcribe this audio accurately in its spoken language (hint: ${langHint}). Return only the clean transcription with proper punctuation.`
        : "Transcribe this audio accurately in its spoken language (Khmer, English, or other). Return only the clean transcription with proper punctuation.";

      const interaction = await createAudioAi().interactions.create({
        model: "gemini-3.5-transcribe",
        input: [
          {
            type: "audio",
            data: rawBase64,
            mime_type: mimeType,
          },
          {
            type: "text",
            text: promptText,
          },
        ],
        store: false,
      });

      const transcribed = interaction.output_text?.trim();
      if (!transcribed) {
        res.status(502).json({ error: "AI មិនអាចស្ដាប់ ឬបំប្លែងសំឡេងនេះជាអក្សរបានទេ។ សូមសាកល្បងម្ដងទៀត។" });
        return;
      }

      res.json({ text: transcribed, model: "gemini-3.5-transcribe" });
    } catch (error) {
      console.error("Audio transcribe error:", error);
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post("/api/tts/stream", requireGeminiApiKey, async (req, res) => {
    try {
      const body = req.body as {
        text?: unknown;
        voice?: unknown;
        language?: unknown;
        style?: unknown;
      };

      const text = typeof body.text === "string" ? body.text.trim() : "";
      const voice = typeof body.voice === "string" && ALLOWED_VOICES.has(body.voice) ? body.voice : "Kore";
      const language = typeof body.language === "string" ? body.language.trim() : "";
      const style = typeof body.style === "string" ? body.style.trim().slice(0, 400) : "";

      if (!text) {
        res.status(400).json({ error: "សូមបញ្ចូលអត្ថបទមុនពេលចាក់ស្តាប់ផ្ទាល់។" });
        return;
      }
      if (text.length > MAX_SINGLE_TEXT_LENGTH) {
        res.status(400).json({ error: `អត្ថបទវែងពេក (អតិបរមា ${MAX_SINGLE_TEXT_LENGTH} តួអក្សរ)។` });
        return;
      }

      const speechConfigItem: { voice: string; language?: string } = { voice };
      if (language && language !== "auto") {
        speechConfigItem.language = language;
      }

      const inputBlock: {
        type: "text";
        text: string;
        annotations?: Array<{ type: "speech_metadata"; style: string }>;
      } = {
        type: "text",
        text,
      };
      if (style) {
        inputBlock.annotations = [{ type: "speech_metadata", style: appendQualityPrompt(style, "broadcast_hd") }];
      }

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const stream = await createAudioAi().interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: [inputBlock],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [speechConfigItem],
        },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (
          event.event_type === "step.delta" &&
          event.delta &&
          event.delta.type === "audio" &&
          event.delta.data
        ) {
          res.write(`data: ${JSON.stringify({ chunk: event.delta.data })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true, sampleRate: 24000 })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Streaming TTS error:", error);
      const mapped = mapGeminiError(error);
      if (!res.headersSent) {
        res.status(mapped.status).json({ error: mapped.message });
      } else {
        res.write(`data: ${JSON.stringify({ error: mapped.message })}\n\n`);
        res.end();
      }
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.resolve(distPath, "index.html"));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || (isProd ? "0.0.0.0" : "127.0.0.1");
  app.listen(port, host, () => {
    console.log(`Server listening on http://localhost:${port}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
