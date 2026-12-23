import type { AudioFxSettings } from "../types";
import { base64ToBlob } from "./audioStorage";

/**
 * Generates a synthetic stereo studio room impulse response for ConvolverNode reverb.
 */
export function createReverbImpulse(
  ctx: BaseAudioContext,
  durationSec = 1.6,
  decay = 2.6
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      // Deterministic-feeling soft filtered noise tail
      channelData[i] = (Math.random() * 2 - 1) * env * 0.45;
    }
  }
  return impulse;
}

export function isFxActive(fx: AudioFxSettings): boolean {
  return (
    Math.abs(fx.speed - 1) > 0.01 ||
    Math.abs(fx.gainDb) > 0.1 ||
    Math.abs(fx.bassDb) > 0.1 ||
    Math.abs(fx.midDb) > 0.1 ||
    Math.abs(fx.trebleDb) > 0.1 ||
    fx.reverbWet > 0.01
  );
}

function encodeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const bitDepth = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const numFrames = buffer.length;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

/**
 * Renders the WAV clip offline with EQ, gain, playback rate, and reverb into a new downloadable WAV Blob.
 */
export async function renderProcessedWav(
  audioBase64: string,
  mimeType: string,
  fx: AudioFxSettings
): Promise<Blob> {
  const sourceBlob = base64ToBlob(audioBase64, mimeType || "audio/wav");
  const arrayBuf = await sourceBlob.arrayBuffer();

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const decodeCtx = new AudioCtx();
  const decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
  await decodeCtx.close();

  const tailSec = fx.reverbWet > 0.01 ? 1.4 : 0.05;
  const speed = Math.max(0.5, Math.min(2, fx.speed));
  const totalDuration = decoded.duration / speed + tailSec;
  const totalFrames = Math.max(1, Math.ceil(totalDuration * decoded.sampleRate));
  const outChannels = fx.reverbWet > 0.01 ? 2 : decoded.numberOfChannels;

  const offlineCtx = new OfflineAudioContext(outChannels, totalFrames, decoded.sampleRate);

  const source = offlineCtx.createBufferSource();
  source.buffer = decoded;
  source.playbackRate.value = speed;

  const bass = offlineCtx.createBiquadFilter();
  bass.type = "lowshelf";
  bass.frequency.value = 180;
  bass.gain.value = fx.bassDb;

  const mid = offlineCtx.createBiquadFilter();
  mid.type = "peaking";
  mid.frequency.value = 1200;
  mid.Q.value = 1.0;
  mid.gain.value = fx.midDb;

  const treble = offlineCtx.createBiquadFilter();
  treble.type = "highshelf";
  treble.frequency.value = 4500;
  treble.gain.value = fx.trebleDb;

  const masterGain = offlineCtx.createGain();
  masterGain.gain.value = Math.pow(10, fx.gainDb / 20);

  const limiter = offlineCtx.createDynamicsCompressor();
  limiter.threshold.value = -1.5;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.1;

  source.connect(bass);
  bass.connect(mid);
  mid.connect(treble);

  if (fx.reverbWet > 0.01) {
    const dryGain = offlineCtx.createGain();
    dryGain.gain.value = 1 - fx.reverbWet * 0.45;

    const wetGain = offlineCtx.createGain();
    wetGain.gain.value = fx.reverbWet;

    const convolver = offlineCtx.createConvolver();
    convolver.buffer = createReverbImpulse(offlineCtx, 1.5, 2.5);

    treble.connect(dryGain);
    dryGain.connect(masterGain);

    treble.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(masterGain);
  } else {
    treble.connect(masterGain);
  }

  masterGain.connect(limiter);
  limiter.connect(offlineCtx.destination);

  source.start(0);
  const rendered = await offlineCtx.startRendering();
  return encodeWavFromAudioBuffer(rendered);
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
