/**
 * Xử lý âm thanh trước khi gửi đến Whisper STT:
 * - Resample về 16 kHz mono 16-bit PCM WAV (tần số gốc tối ưu cho Whisper, ~32 KB/s).
 * - Khử độ lệch một chiều (DC offset removal) giúp mic điện thoại/laptop giá rẻ không bị lệch nền RMS.
 * - Cắt khoảng lặng thừa ở đầu/cuối (silence trimming) kẹp an toàn trong [850ms, 9950ms] với bản ghi hợp lệ
 *   (>= 800ms) để giảm dung lượng upload & thời gian giải mã Whisper mà không bao giờ vi phạm audio-validator.ts.
 * - Chuẩn hóa biên độ (peak normalization có trần gain; cho phép khuếch đại nhẹ có trần 2.5x khi bản ghi nhỏ trong nền ồn).
 * - Fallback an toàn về Blob gốc nếu trình duyệt không hỗ trợ AudioContext/decodeAudioData hoặc file > 2 MB.
 */

import { MAX_CLIENT_AUDIO_BYTES } from "./audio-recorder";

export const TARGET_SAMPLE_RATE = 16_000;
export const PAD_SILENCE_SECONDS = 0.2;
export const TOO_QUIET_PEAK_THRESHOLD = 0.03;
const SILENCE_FLOOR = 0.005;
const TARGET_PEAK = 0.84;
const MAX_GAIN = 10;

export const NOISY_QUIET_PEAK_THRESHOLD = 0.25;
const NOISY_QUIET_TARGET_PEAK = 0.42;
const NOISY_QUIET_MAX_GAIN = 2.5;
const MIN_VALID_SOURCE_MS = 800;
const CLAMP_MIN_OUTPUT_MS = 850;
const CLAMP_MAX_OUTPUT_MS = 9_950;
const SOFT_OVERFLOW_SOURCE_MS = 10_600;
const TRIM_BREATH_MARGIN_MS = 120;
const TRIM_PAD_SECONDS = 0.1;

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

/**
 * Khử thành phần một chiều (DC offset) thường gặp trên micro điện thoại/laptop.
 */
export function removeDcOffset(samples: Float32Array): Float32Array {
  if (samples.length === 0) return samples;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sum += samples[i];
  }
  const mean = sum / samples.length;
  if (Math.abs(mean) < 1e-5) {
    return samples;
  }
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    out[i] = Math.max(-1, Math.min(1, samples[i] - mean));
  }
  return out;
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
 * Chuẩn hóa biên độ (không khuếch đại khoảng lặng tuyệt đối) và đệm im lặng ở đầu/cuối.
 */
export function normalizeAndPadPcm(
  samples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
  options: {
    skipGain?: boolean;
    maxGain?: number;
    targetPeak?: number;
    padSeconds?: number;
  } = {}
): Float32Array {
  const padSec = options.padSeconds ?? PAD_SILENCE_SECONDS;
  const padSamples = Math.max(0, Math.round(sampleRate * padSec));
  const output = new Float32Array(samples.length + padSamples * 2);

  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
  }

  const desiredPeak = options.targetPeak ?? TARGET_PEAK;
  const capGain = options.maxGain ?? MAX_GAIN;

  let gain = 1;
  if (!options.skipGain && peak >= SILENCE_FLOOR && peak < desiredPeak) {
    gain = Math.min(desiredPeak / peak, capGain);
  }

  for (let i = 0; i < samples.length; i += 1) {
    const scaled = samples[i] * gain;
    output[padSamples + i] = Math.max(-1, Math.min(1, scaled));
  }

  return output;
}

/**
 * Cắt khoảng lặng thừa ở đầu/cuối và chuẩn hóa biên độ cho Whisper STT,
 * kẹp thời lượng đầu ra an toàn trong [850ms, 9950ms] đối với các bản ghi hợp lệ (>= 800ms)
 * để không bao giờ bị `audio-validator.ts` ([800ms, 10000ms]) từ chối oan,
 * đồng thời giữ nguyên độ dài thật cho clip quá ngắn (< 800ms) hoặc nói liên tục quá dài (> 10s) (INV-09).
 */
export function trimAndNormalizePcmForStt(
  rawSamples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
  precomputedStats?: LoudnessStats
): Float32Array {
  const cleaned = removeDcOffset(rawSamples);
  const minValidSamples = Math.ceil((MIN_VALID_SOURCE_MS / 1000) * sampleRate);

  // Clip gốc quá ngắn (< 800ms): không đệm vượt ngưỡng để server vẫn từ chối đúng INV-09
  if (cleaned.length < minValidSamples) {
    return cleaned;
  }

  const stats = precomputedStats ?? analyzePcmLoudness(cleaned, sampleRate);
  const frameLen = Math.max(1, Math.round((sampleRate * 20) / 1000)); // khung 20ms
  const dynamicFloor =
    stats.speechRms > stats.noiseFloorRms * 1.35
      ? stats.noiseFloorRms + (stats.speechRms - stats.noiseFloorRms) * 0.22
      : Math.max(stats.noiseFloorRms * 1.5, stats.peak * 0.2);
  const threshold = Math.max(SILENCE_FLOOR * 1.4, dynamicFloor);

  let firstActive = -1;
  let lastActive = -1;
  for (let start = 0; start < cleaned.length; start += frameLen) {
    const end = Math.min(cleaned.length, start + frameLen);
    let sumSq = 0;
    for (let i = start; i < end; i += 1) {
      sumSq += cleaned[i] * cleaned[i];
    }
    const rms = Math.sqrt(sumSq / (end - start));
    if (rms >= threshold) {
      if (firstActive === -1) firstActive = start;
      lastActive = end;
    }
  }

  let coreSlice = cleaned;
  if (firstActive !== -1 && lastActive > firstActive) {
    const marginSamples = Math.round((TRIM_BREATH_MARGIN_MS / 1000) * sampleRate);
    const sliceStart = Math.max(0, firstActive - marginSamples);
    const sliceEnd = Math.min(cleaned.length, lastActive + marginSamples);
    coreSlice = cleaned.subarray(sliceStart, sliceEnd);
  }

  const gainOptions = stats.isTooNoisy
    ? stats.peak < NOISY_QUIET_PEAK_THRESHOLD
      ? {
          maxGain: NOISY_QUIET_MAX_GAIN,
          targetPeak: NOISY_QUIET_TARGET_PEAK,
          padSeconds: TRIM_PAD_SECONDS,
        }
      : { skipGain: true, padSeconds: TRIM_PAD_SECONDS }
    : { padSeconds: TRIM_PAD_SECONDS };

  const normalized = normalizeAndPadPcm(coreSlice, sampleRate, gainOptions);

  const minOutSamples = Math.ceil((CLAMP_MIN_OUTPUT_MS / 1000) * sampleRate);
  const maxOutSamples = Math.floor((CLAMP_MAX_OUTPUT_MS / 1000) * sampleRate);
  const softOverflowSamples = Math.ceil(
    (SOFT_OVERFLOW_SOURCE_MS / 1000) * sampleRate
  );

  // Đảm bảo bản ghi hợp lệ (>= 800ms) sau khi cắt im lặng không tụt dưới 850ms
  if (normalized.length < minOutSamples) {
    const padded = new Float32Array(minOutSamples);
    const offset = Math.floor((minOutSamples - normalized.length) / 2);
    padded.set(normalized, offset);
    return padded;
  }

  // Nếu bản ghi vừa sát ngưỡng dừng mềm (~8-10.6s) và phần lời nói sau cắt nhỏ hơn 9.95s -> kẹp <= 9950ms
  if (
    normalized.length > maxOutSamples &&
    cleaned.length <= softOverflowSamples &&
    coreSlice.length <= maxOutSamples
  ) {
    const trimExcess = normalized.length - maxOutSamples;
    const cutLeft = Math.floor(trimExcess / 2);
    return normalized.slice(cutLeft, cutLeft + maxOutSamples);
  }

  return normalized;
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
 * Chuyển Blob ghi âm trình duyệt (WebM/MP4/OGG) sang WAV 16 kHz mono đã khử DC, cắt lặng thừa và chuẩn hóa biên độ.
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
    const rawMono = removeDcOffset(rendered.getChannelData(0));
    const stats = analyzePcmLoudness(rawMono, TARGET_SAMPLE_RATE);
    const analysis = {
      peak: stats.peak,
      isTooQuiet: stats.isTooQuiet,
      isTooNoisy: stats.isTooNoisy,
      isClipped: stats.isClipped,
      analysisAvailable: true,
    };

    const processed = trimAndNormalizePcmForStt(
      rawMono,
      TARGET_SAMPLE_RATE,
      stats
    );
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
