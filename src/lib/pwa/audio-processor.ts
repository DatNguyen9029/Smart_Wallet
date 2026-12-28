/**
 * Xử lý âm thanh trước khi gửi đến Whisper STT:
 * - Resample về 16 kHz mono 16-bit PCM WAV (tần số gốc tối ưu cho Whisper, ~32 KB/s).
 * - Chuẩn hóa biên độ (peak normalization có trần gain) giúp mic laptop/điện thoại nhỏ vẫn rõ chữ.
 * - Đệm khoảng lặng 200ms ở đầu và cuối để không bị cắt mất âm đầu ("Sáng") hoặc âm cuối ("ngàn").
 * - Phát hiện bản ghi quá nhỏ, quá ồn (nền ồn cao so với giọng) hoặc bị rè để cảnh báo người dùng.
 * - Fallback an toàn về Blob gốc nếu trình duyệt không hỗ trợ AudioContext/decodeAudioData hoặc file > 2 MB.
 */

import { MAX_CLIENT_AUDIO_BYTES } from "./audio-recorder";

export const TARGET_SAMPLE_RATE = 16_000;
export const PAD_SILENCE_SECONDS = 0.2;
export const TOO_QUIET_PEAK_THRESHOLD = 0.03;
const SILENCE_FLOOR = 0.005;
const TARGET_PEAK = 0.84;
const MAX_GAIN = 10;

/** Kích thước khung phân tích năng lượng để ước lượng nền ồn và mức giọng nói. */
export const LOUDNESS_FRAME_MS = 50;
/** Nền ồn (RMS khung yên lặng) từ ngưỡng này trở lên mới đáng cảnh báo "nơi ồn". */
export const NOISY_MIN_NOISE_FLOOR_RMS = 0.045;
/** Tỉ lệ giọng/nền dưới ngưỡng này (khoảng < 9.5 dB) được coi là nơi ồn. */
export const NOISY_MAX_SPEECH_TO_NOISE_RATIO = 3;
/** Mẫu chạm ngưỡng coi như bão hòa biên độ (clipping). */
export const CLIPPING_SAMPLE_THRESHOLD = 0.995;
/** Tỉ lệ mẫu bị bão hòa từ ngưỡng này trở lên được coi là bản ghi bị rè. */
export const CLIPPING_MIN_RATIO = 0.002;

export interface LoudnessStats {
  peak: number;
  rms: number;
  isTooQuiet: boolean;
  noiseFloorRms: number;
  speechRms: number;
  speechToNoiseRatio: number | null;
  isTooNoisy: boolean;
  isClipped: boolean;
}

export interface PreparedSttAudio {
  blob: Blob;
  mimeType: string;
  peak: number;
  isTooQuiet: boolean;
  isTooNoisy: boolean;
  isClipped: boolean;
  /** false khi không giải mã được audio trên trình duyệt (không kết luận chất lượng âm thanh). */
  analysisAvailable: boolean;
  convertedToWav: boolean;
}

export function analyzePcmLoudness(
  samples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE
): LoudnessStats {
  if (samples.length === 0) {
    return {
      peak: 0,
      rms: 0,
      isTooQuiet: true,
      noiseFloorRms: 0,
      speechRms: 0,
      speechToNoiseRatio: null,
      isTooNoisy: false,
      isClipped: false,
    };
  }

  let peak = 0;
  let sumSq = 0;
  let clippedCount = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const v = samples[i];
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
    if (abs >= CLIPPING_SAMPLE_THRESHOLD) clippedCount += 1;
    sumSq += v * v;
  }

  const rms = Math.sqrt(sumSq / samples.length);

  // Chia thành các khung ngắn, lấy bách phân vị 10 (nền ồn) và 90 (giọng nói).
  const frameLength = Math.max(
    1,
    Math.round((sampleRate * LOUDNESS_FRAME_MS) / 1000)
  );
  const frameRms: number[] = [];
  for (let start = 0; start < samples.length; start += frameLength) {
    const end = Math.min(samples.length, start + frameLength);
    let frameSumSq = 0;
    for (let i = start; i < end; i += 1) {
      frameSumSq += samples[i] * samples[i];
    }
    frameRms.push(Math.sqrt(frameSumSq / (end - start)));
  }
  frameRms.sort((a, b) => a - b);

  const percentile = (p: number) =>
    frameRms[Math.min(frameRms.length - 1, Math.floor(p * (frameRms.length - 1)))];
  const noiseFloorRms = percentile(0.1);
  const speechRms = percentile(0.9);
  const speechToNoiseRatio =
    noiseFloorRms > SILENCE_FLOOR ? speechRms / noiseFloorRms : null;

  const isTooNoisy =
    frameRms.length >= 2 &&
    noiseFloorRms >= NOISY_MIN_NOISE_FLOOR_RMS &&
    speechRms / noiseFloorRms < NOISY_MAX_SPEECH_TO_NOISE_RATIO;
  const isClipped =
    clippedCount > 0 && clippedCount / samples.length >= CLIPPING_MIN_RATIO;

  return {
    peak,
    rms,
    isTooQuiet: peak < TOO_QUIET_PEAK_THRESHOLD,
    noiseFloorRms,
    speechRms,
    speechToNoiseRatio,
    isTooNoisy,
    isClipped,
  };
}

/**
 * Chuẩn hóa biên độ (không khuếch đại khoảng lặng tuyệt đối, không khuếch đại khi nền ồn cao)
 * và đệm 200ms im lặng ở đầu/cuối.
 */
export function normalizeAndPadPcm(
  samples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
  options: { skipGain?: boolean } = {}
): Float32Array {
  const padSamples = Math.round(sampleRate * PAD_SILENCE_SECONDS);
  const output = new Float32Array(samples.length + padSamples * 2);

  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }

  let gain = 1;
  if (!options.skipGain && peak >= SILENCE_FLOOR && peak < TARGET_PEAK) {
    gain = Math.min(TARGET_PEAK / peak, MAX_GAIN);
  }

  for (let i = 0; i < samples.length; i += 1) {
    const scaled = samples[i] * gain;
    output[padSamples + i] = Math.max(-1, Math.min(1, scaled));
  }

  return output;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Đóng gói mảng Float32Array (-1..1) thành file WAV PCM 16-bit mono chuẩn RIFF/WAVE.
 */
export function encodeMonoPcm16Wav(
  samples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE
): Uint8Array {
  const bytesPerSample = 2;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM header size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, 1, true); // NumChannels = 1 (mono)
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true); // ByteRate
  view.setUint16(32, bytesPerSample, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 =
      clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

/**
 * Chuyển Blob ghi âm trình duyệt (WebM/MP4/OGG) sang WAV 16 kHz mono đã chuẩn hóa biên độ.
 * Tự fallback về Blob gốc nếu trình duyệt không giải mã được hoặc vượt ngưỡng 2 MB.
 */
export async function prepareAudioForStt(
  sourceBlob: Blob
): Promise<PreparedSttAudio> {
  const fallbackMime = sourceBlob.type || "audio/webm";
  const fallback: PreparedSttAudio = {
    blob: sourceBlob,
    mimeType: fallbackMime,
    peak: 0,
    isTooQuiet: false,
    isTooNoisy: false,
    isClipped: false,
    analysisAvailable: false,
    convertedToWav: false,
  };

  if (typeof window === "undefined") {
    return fallback;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx || typeof OfflineAudioContext === "undefined") {
    return fallback;
  }

  let audioCtx: AudioContext | null = null;
  try {
    const arrayBuffer = await sourceBlob.arrayBuffer();
    audioCtx = new AudioCtx();
    const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));

    const targetLength = Math.max(
      1,
      Math.ceil(decoded.duration * TARGET_SAMPLE_RATE)
    );
    const offlineCtx = new OfflineAudioContext(
      1,
      targetLength,
      TARGET_SAMPLE_RATE
    );
    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0);

    const rendered = await offlineCtx.startRendering();
    const rawMono = rendered.getChannelData(0);
    const stats = analyzePcmLoudness(rawMono);
    const analysis = {
      peak: stats.peak,
      isTooQuiet: stats.isTooQuiet,
      isTooNoisy: stats.isTooNoisy,
      isClipped: stats.isClipped,
      analysisAvailable: true,
    };
    // Không khuếch đại khi bản ghi có nền ồn cao để tránh khuếch đại luôn tạp âm.
    const processed = normalizeAndPadPcm(rawMono, TARGET_SAMPLE_RATE, {
      skipGain: stats.isTooNoisy,
    });
    const wavBytes = encodeMonoPcm16Wav(processed, TARGET_SAMPLE_RATE);

    if (wavBytes.byteLength > MAX_CLIENT_AUDIO_BYTES) {
      return {
        ...fallback,
        ...analysis,
      };
    }

    const wavCopy = new Uint8Array(wavBytes.byteLength);
    wavCopy.set(wavBytes);
    const wavBlob = new Blob([wavCopy.buffer], { type: "audio/wav" });

    return {
      blob: wavBlob,
      mimeType: "audio/wav",
      ...analysis,
      convertedToWav: true,
    };
  } catch {
    return fallback;
  } finally {
    if (audioCtx) {
      await audioCtx.close().catch(() => {});
    }
  }
}
