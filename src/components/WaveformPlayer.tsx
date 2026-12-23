import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AUDIO_FX_PRESETS, DEFAULT_AUDIO_FX } from "../constants/voices";
import { getTranslations } from "../i18n/translations";
import type { AppLang, AudioFxSettings, StoredAudioClip } from "../types";
import {
  createReverbImpulse,
  downloadBlob,
  isFxActive,
  renderProcessedWav,
} from "../utils/audioDsp";
import {
  base64ToBlob,
  downloadWav,
  formatBytes,
  formatDuration,
} from "../utils/audioStorage";

interface WaveformPlayerProps {
  lang: AppLang;
  clip: StoredAudioClip | null;
  isGenerating: boolean;
  onDownload?: () => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];
const BAR_COUNT = 84;

function extractPeaks(audioBuffer: AudioBuffer, count: number): number[] {
  const channelData = audioBuffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channelData.length / count));
  const peaks: number[] = [];

  for (let i = 0; i < count; i++) {
    const start = i * blockSize;
    let max = 0;
    for (let j = 0; j < blockSize && start + j < channelData.length; j++) {
      const abs = Math.abs(channelData[start + j]);
      if (abs > max) max = abs;
    }
    peaks.push(max);
  }

  const maxPeak = Math.max(...peaks, 0.01);
  return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)));
}

export function WaveformPlayer({ lang, clip, isGenerating, onDownload }: WaveformPlayerProps) {
  const t = getTranslations(lang);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const bassNodeRef = useRef<BiquadFilterNode | null>(null);
  const midNodeRef = useRef<BiquadFilterNode | null>(null);
  const trebleNodeRef = useRef<BiquadFilterNode | null>(null);
  const dryGainRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [peaks, setPeaks] = useState<number[]>([]);

  const [showFx, setShowFx] = useState(false);
  const [fx, setFx] = useState<AudioFxSettings>(DEFAULT_AUDIO_FX);
  const [isRenderingExport, setIsRenderingExport] = useState(false);

  const fxEnabled = isFxActive(fx);

  const fallbackPeaks = useMemo(
    () =>
      Array.from({ length: BAR_COUNT }, (_, i) => {
        const wave = Math.sin(i * 0.24) * 0.35 + Math.cos(i * 0.11) * 0.25 + 0.5;
        return Math.max(0.12, Math.min(0.85, wave * 0.55));
      }),
    []
  );

  const ensureAudioGraph = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audioCtxRef.current && sourceNodeRef.current) {
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audio);

      const bass = ctx.createBiquadFilter();
      bass.type = "lowshelf";
      bass.frequency.value = 180;

      const mid = ctx.createBiquadFilter();
      mid.type = "peaking";
      mid.frequency.value = 1200;
      mid.Q.value = 1.0;

      const treble = ctx.createBiquadFilter();
      treble.type = "highshelf";
      treble.frequency.value = 4500;

      const dryGain = ctx.createGain();
      const wetGain = ctx.createGain();
      const convolver = ctx.createConvolver();
      convolver.buffer = createReverbImpulse(ctx, 1.5, 2.5);

      const masterGain = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.5;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;

      source.connect(bass);
      bass.connect(mid);
      mid.connect(treble);
      treble.connect(dryGain);
      dryGain.connect(masterGain);
      treble.connect(convolver);
      convolver.connect(wetGain);
      wetGain.connect(masterGain);
      masterGain.connect(limiter);
      limiter.connect(ctx.destination);

      audioCtxRef.current = ctx;
      sourceNodeRef.current = source;
      bassNodeRef.current = bass;
      midNodeRef.current = mid;
      trebleNodeRef.current = treble;
      dryGainRef.current = dryGain;
      wetGainRef.current = wetGain;
      masterGainRef.current = masterGain;

      applyFxToNodes(fx, isMuted ? 0 : volume);
    } catch {
      // Fallback gracefully
    }
  };

  const applyFxToNodes = (settings: AudioFxSettings, vol: number) => {
    const audio = audioRef.current;
    if (audio) {
      audio.playbackRate = Math.max(0.5, Math.min(2, settings.speed));
    }
    if (bassNodeRef.current) bassNodeRef.current.gain.value = settings.bassDb;
    if (midNodeRef.current) midNodeRef.current.gain.value = settings.midDb;
    if (trebleNodeRef.current) trebleNodeRef.current.gain.value = settings.trebleDb;
    if (dryGainRef.current) {
      dryGainRef.current.gain.value = settings.reverbWet > 0.01 ? 1 - settings.reverbWet * 0.45 : 1;
    }
    if (wetGainRef.current) wetGainRef.current.gain.value = settings.reverbWet;
    if (masterGainRef.current) {
      masterGainRef.current.gain.value = Math.pow(10, settings.gainDb / 20) * vol;
    }
  };

  useEffect(() => {
    applyFxToNodes(fx, isMuted ? 0 : volume);
    const audio = audioRef.current;
    if (audio && !masterGainRef.current) {
      audio.volume = isMuted ? 0 : volume;
    }
  }, [fx, volume, isMuted, objectUrl]);

  useEffect(() => {
    if (!clip?.audioBase64) {
      setObjectUrl(null);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setPeaks([]);
      return;
    }

    const blob = base64ToBlob(clip.audioBase64, clip.mimeType || "audio/wav");
    const url = URL.createObjectURL(blob);
    setObjectUrl(url);
    setCurrentTime(0);
    setDuration(clip.durationSec || 0);
    setIsPlaying(false);

    let cancelled = false;
    const decodeWaveform = async () => {
      try {
        const arrayBuf = await blob.arrayBuffer();
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        if (!cancelled) {
          setPeaks(extractPeaks(decoded, BAR_COUNT));
          if (Number.isFinite(decoded.duration) && decoded.duration > 0) {
            setDuration(decoded.duration);
          }
        }
        await ctx.close();
      } catch {
        if (!cancelled) setPeaks(fallbackPeaks);
      }
    };

    void decodeWaveform();

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [clip, fallbackPeaks]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !objectUrl) return;
    if (audio.paused) {
      ensureAudioGraph();
      try {
        await audio.play();
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
    }
  };

  const handleSeek = (ratio: number) => {
    const audio = audioRef.current;
    const targetDuration = duration || clip?.durationSec || 0;
    if (!audio || !targetDuration) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const nextTime = clamped * targetDuration;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleSkip = (deltaSec: number) => {
    const audio = audioRef.current;
    const targetDuration = duration || clip?.durationSec || 0;
    if (!audio || !targetDuration) return;
    const nextTime = Math.max(0, Math.min(targetDuration, audio.currentTime + deltaSec));
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(fx.speed);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setFx((prev) => ({ ...prev, speed: next, presetId: "custom" }));
  };

  const getSafeFileName = (suffix = "") => {
    const base =
      (clip?.title || "somleng-ai")
        .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "")
        .trim()
        .slice(0, 48) || "somleng-ai";
    return `${base}${suffix}.wav`;
  };

  const handleDownload = async (withFx: boolean) => {
    if (!clip) return;
    if (!withFx || !fxEnabled) {
      downloadWav(clip.audioBase64, getSafeFileName(), clip.mimeType);
      onDownload?.();
      return;
    }

    setIsRenderingExport(true);
    try {
      const processedBlob = await renderProcessedWav(clip.audioBase64, clip.mimeType, fx);
      downloadBlob(processedBlob, getSafeFileName("-fx"));
      onDownload?.();
    } catch {
      downloadWav(clip.audioBase64, getSafeFileName(), clip.mimeType);
    } finally {
      setIsRenderingExport(false);
    }
  };

  const displayDuration = duration || clip?.durationSec || 0;
  const progress = displayDuration > 0 ? Math.min(1, currentTime / displayDuration) : 0;
  const activeBars = peaks.length > 0 ? peaks : fallbackPeaks;

  return (
    <section
      aria-label="Audio Player"
      className="bg-[#231812] dark:bg-[#1B120D] text-[#F4ECE4] rounded-xl overflow-hidden border border-[#3B2A1F] dark:border-[#3A291F]"
    >
      {objectUrl && (
        <audio
          ref={audioRef}
          src={objectUrl}
          preload="metadata"
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(displayDuration);
          }}
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setDuration(el.duration);
            }
          }}
          onTimeUpdate={(e) => {
            setCurrentTime(e.currentTarget.currentTime);
          }}
        />
      )}

      {/* Top Metadata Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-[#F4ECE4] truncate">
            {isGenerating ? t.playerGenerating : clip ? clip.title : t.playerReady}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#C7B2A3] mt-0.5 tabular-nums">
            {clip ? (
              <>
                <span>{clip.customVoiceName || clip.voiceLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{(clip.sampleRate / 1000).toFixed(0)} kHz</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">WAV</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{formatBytes(clip.byteSize)}</span>
                {fxEnabled && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#E3C8B0]">{t.fxActive}</span>
                  </>
                )}
              </>
            ) : (
              <span>{t.playerHint}</span>
            )}
          </div>
        </div>

        <span className="font-mono text-xs text-[#E5D5C7] tabular-nums whitespace-nowrap shrink-0">
          {formatDuration(currentTime)} <span className="text-[#8E7565]">/</span>{" "}
          {formatDuration(displayDuration)}
        </span>
      </div>

      {/* Waveform Display */}
      <div className="px-5 py-5">
        <div
          role="slider"
          aria-label="Audio seek position"
          aria-valuemin={0}
          aria-valuemax={Math.round(displayDuration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={clip ? 0 : -1}
          onClick={(e) => {
            if (!clip) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            handleSeek(ratio);
          }}
          onKeyDown={(e) => {
            if (!clip) return;
            if (e.key === "ArrowLeft") handleSkip(-2);
            if (e.key === "ArrowRight") handleSkip(2);
          }}
          className={`relative h-20 flex items-center gap-[3px] select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D0A480]/60 rounded-lg ${
            clip ? "cursor-pointer" : "opacity-40"
          }`}
        >
          {isGenerating && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#231812]/80 backdrop-blur-[1px] rounded-lg">
              <div className="flex items-center gap-2.5 text-sm text-[#E3C8B0] font-medium">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t.playerGenerating}</span>
              </div>
            </div>
          )}

          {activeBars.map((heightRatio, idx) => {
            const barRatio = idx / (BAR_COUNT - 1);
            const isPlayed = clip && barRatio <= progress;
            return (
              <div key={idx} className="flex-1 flex items-center justify-center h-full">
                <div
                  style={{ height: `${Math.round(heightRatio * 100)}%` }}
                  className={`w-full rounded-full transition-colors duration-150 ${
                    isPlayed
                      ? "bg-[#D0A480]"
                      : clip
                        ? "bg-[#6B5446]/80 hover:bg-[#8A6D5B]"
                        : "bg-[#4E3B30]"
                  }`}
                />
              </div>
            );
          })}
        </div>

        {/* Transport Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 mt-4 pt-3 border-t border-white/10">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSkip(-5)}
              disabled={!clip || isGenerating}
              aria-label="-5s"
              className="p-2 rounded-lg text-[#D8C6B8] hover:text-white hover:bg-white/10 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              disabled={!clip || isGenerating}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#C28758] text-[#1F1611] hover:bg-[#D0A480] disabled:opacity-40 disabled:bg-[#4E3B30] disabled:text-[#8E7565] disabled:pointer-events-none transition-colors cursor-pointer shrink-0"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSkip(5)}
              disabled={!clip || isGenerating}
              aria-label="+5s"
              className="p-2 rounded-lg text-[#D8C6B8] hover:text-white hover:bg-white/10 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={cycleSpeed}
              disabled={!clip}
              className="ml-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-mono font-medium text-[#F4ECE4] disabled:opacity-40 disabled:pointer-events-none transition-colors tabular-nums cursor-pointer whitespace-nowrap shrink-0"
            >
              {fx.speed}x
            </button>

            <button
              type="button"
              onClick={() => setShowFx((prev) => !prev)}
              className={`ml-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showFx || fxEnabled
                  ? "bg-[#C28758]/25 text-[#E3C8B0] border border-[#C28758]/40"
                  : "bg-white/10 hover:bg-white/15 text-[#E5D5C7] border border-transparent"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t.fxButton}</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                aria-label="Volume"
                className="p-1.5 rounded-lg text-[#D8C6B8] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  if (v > 0 && isMuted) setIsMuted(false);
                }}
                aria-label="Volume level"
                className="studio-slider w-20"
              />
            </div>

            {fxEnabled && (
              <button
                type="button"
                onClick={() => void handleDownload(false)}
                disabled={!clip || isGenerating || isRenderingExport}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-[#D8C6B8] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{t.wavOriginal}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleDownload(true)}
              disabled={!clip || isGenerating || isRenderingExport}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium text-white disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isRenderingExport ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t.exporting}</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>{fxEnabled ? t.downloadWavFx : t.downloadWav}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Studio Mastering FX Rack */}
      {showFx && (
        <div className="border-t border-white/10 bg-[#19110C] px-5 py-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[#BFA99A] mr-1">Preset:</span>
              {AUDIO_FX_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setFx({ ...preset.settings })}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    fx.presetId === preset.id
                      ? "bg-[#C28758] text-[#1F1611]"
                      : "bg-white/10 text-[#E5D5C7] hover:bg-white/15"
                  }`}
                >
                  {lang === "km" ? preset.labelKm : preset.labelEn}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setFx({ ...DEFAULT_AUDIO_FX })}
              className="text-xs text-[#BFA99A] hover:text-white cursor-pointer"
            >
              {t.reset}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <FxKnob
              label={t.speed}
              valueDisplay={`${fx.speed.toFixed(2)}x`}
              min={0.5}
              max={2}
              step={0.05}
              value={fx.speed}
              onChange={(v) => setFx((p) => ({ ...p, speed: v, presetId: "custom" }))}
            />
            <FxKnob
              label={t.gain}
              valueDisplay={`${fx.gainDb >= 0 ? "+" : ""}${fx.gainDb.toFixed(1)} dB`}
              min={-6}
              max={9}
              step={0.5}
              value={fx.gainDb}
              onChange={(v) => setFx((p) => ({ ...p, gainDb: v, presetId: "custom" }))}
            />
            <FxKnob
              label="Bass (180Hz)"
              valueDisplay={`${fx.bassDb >= 0 ? "+" : ""}${fx.bassDb.toFixed(1)} dB`}
              min={-12}
              max={12}
              step={0.5}
              value={fx.bassDb}
              onChange={(v) => setFx((p) => ({ ...p, bassDb: v, presetId: "custom" }))}
            />
            <FxKnob
              label="Mid (1.2kHz)"
              valueDisplay={`${fx.midDb >= 0 ? "+" : ""}${fx.midDb.toFixed(1)} dB`}
              min={-12}
              max={12}
              step={0.5}
              value={fx.midDb}
              onChange={(v) => setFx((p) => ({ ...p, midDb: v, presetId: "custom" }))}
            />
            <FxKnob
              label="Treble (4.5kHz)"
              valueDisplay={`${fx.trebleDb >= 0 ? "+" : ""}${fx.trebleDb.toFixed(1)} dB`}
              min={-12}
              max={12}
              step={0.5}
              value={fx.trebleDb}
              onChange={(v) => setFx((p) => ({ ...p, trebleDb: v, presetId: "custom" }))}
            />
            <FxKnob
              label="Reverb (Echo)"
              valueDisplay={`${Math.round(fx.reverbWet * 100)}%`}
              min={0}
              max={0.65}
              step={0.02}
              value={fx.reverbWet}
              onChange={(v) => setFx((p) => ({ ...p, reverbWet: v, presetId: "custom" }))}
            />
          </div>
        </div>
      )}
    </section>
  );
}

interface FxKnobProps {
  label: string;
  valueDisplay: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

function FxKnob({ label, valueDisplay, min, max, step, value, onChange }: FxKnobProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] gap-1">
        <span className="text-[#D8C6B8] truncate">{label}</span>
        <span className="font-mono text-[#E3C8B0] tabular-nums whitespace-nowrap">{valueDisplay}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider w-full"
      />
    </div>
  );
}
