import { apiFetch, readJsonResponse } from "./apiClient";

/**
 * Progressive Web Audio player for headerless raw L16 PCM (24 kHz, mono, 16-bit LE)
 * chunks delivered over SSE from POST /api/tts/stream.
 */
export async function streamTtsPlayback(params: {
  text: string;
  voice: string;
  language: string;
  style: string;
  signal?: AbortSignal;
}): Promise<void> {
  const res = await apiFetch("/api/tts/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: params.text,
      voice: params.voice,
      language: params.language,
      style: params.style,
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    let errText = "Could not start live stream.";
    try {
      const data = await readJsonResponse<{ error?: string }>(res);
      if (data.error) errText = data.error;
    } catch {
      // ignore
    }
    throw new Error(errText);
  }

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx({ sampleRate: 24000 });
  if (ctx.state === "suspended") {
    await ctx.resume();
  }

  let nextStartTime = ctx.currentTime + 0.08;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let leftoverByte: number | null = null;

  const schedulePcmBase64 = (base64Chunk: string) => {
    const binary = atob(base64Chunk);
    const rawLen = binary.length + (leftoverByte !== null ? 1 : 0);
    const evenLen = rawLen - (rawLen % 2);
    const bytes = new Uint8Array(evenLen);

    let writeIdx = 0;
    let readStart = 0;
    if (leftoverByte !== null && evenLen > 0) {
      bytes[0] = leftoverByte;
      leftoverByte = null;
      writeIdx = 1;
    }
    for (let i = readStart; i < binary.length && writeIdx < evenLen; i++) {
      bytes[writeIdx++] = binary.charCodeAt(i);
    }
    if ((rawLen % 2) === 1 && binary.length > 0) {
      leftoverByte = binary.charCodeAt(binary.length - 1);
    }

    const sampleCount = bytes.length / 2;
    if (sampleCount === 0) return;

    const view = new DataView(bytes.buffer);
    const floatData = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      floatData[i] = view.getInt16(i * 2, true) / 32768;
    }

    const audioBuffer = ctx.createBuffer(1, sampleCount, 24000);
    audioBuffer.copyToChannel(floatData, 0);

    const src = ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(ctx.destination);
    const startAt = Math.max(ctx.currentTime + 0.02, nextStartTime);
    src.start(startAt);
    nextStartTime = startAt + audioBuffer.duration;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const parts = buffer.split("\n\n");
      buffer = parts.pop() ?? "";

      for (const part of parts) {
        const line = part.trim();
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        const evt = JSON.parse(jsonStr) as { chunk?: string; done?: boolean; error?: string };
        if (evt.error) {
          throw new Error(evt.error);
        }
        if (evt.chunk) {
          schedulePcmBase64(evt.chunk);
        }
      }
    }

    const waitMs = Math.max(0, (nextStartTime - ctx.currentTime) * 1000 + 80);
    if (waitMs > 0) {
      await new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, waitMs);
        params.signal?.addEventListener(
          "abort",
          () => {
            window.clearTimeout(id);
            resolve();
          },
          { once: true }
        );
      });
    }
  } finally {
    await ctx.close().catch(() => {});
  }
}

