/**
 * Thu mẫu PCM mono từ AudioContext đang mở để chụp snapshot WAV 16 kHz gửi
 * /api/ai/stt-preview khi trình duyệt không hỗ trợ SpeechRecognition.
 * Zero feedback (nối qua GainNode = 0) và tự dọn sạch node khi stop().
 */

import {
  TARGET_SAMPLE_RATE,
  analyzePcmLoudness,
  encodeMonoPcm16Wav,
  normalizeAndPadPcm,
} from "./audio-processor";

export interface LivePcmSampler {
  exportWavSnapshot: (maxSeconds?: number) => Blob | null;
  stop: () => void;
}

function downsampleFloat32(
  input: Float32Array,
  sourceRate: number,
  targetRate: number
): Float32Array {
  if (sourceRate === targetRate || input.length === 0) {
    return input;
  }
  const ratio = sourceRate / targetRate;
  const targetLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(targetLen);
  for (let i = 0; i < targetLen; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    if (end <= start) {
      out[i] = input[Math.min(input.length - 1, start)];
      continue;
    }
    let sum = 0;
    for (let j = start; j < end; j += 1) {
      sum += input[j];
    }
    out[i] = sum / (end - start);
  }
  return out;
}

export function createLivePcmSampler(
  audioCtx: AudioContext,
  sourceNode: MediaStreamAudioSourceNode
): LivePcmSampler | null {
  if (typeof audioCtx.createScriptProcessor !== "function") {
    return null;
  }

  const chunks: Float32Array[] = [];
  let totalSamples = 0;
  let stopped = false;

  const processor = audioCtx.createScriptProcessor(4096, 1, 1);
  const silentGain = audioCtx.createGain();
  silentGain.gain.value = 0;

  processor.onaudioprocess = (event) => {
    if (stopped) return;
    const channelData = event.inputBuffer.getChannelData(0);
    const copy = new Float32Array(channelData.length);
    copy.set(channelData);
    chunks.push(copy);
    totalSamples += copy.length;
  };

  sourceNode.connect(processor);
  processor.connect(silentGain);
  silentGain.connect(audioCtx.destination);

  return {
    exportWavSnapshot: (maxSeconds = 6.5): Blob | null => {
      if (stopped || totalSamples === 0) return null;
      const sampleRate = audioCtx.sampleRate || 48_000;
      const durationSec = totalSamples / sampleRate;
      if (durationSec < 0.9) return null;

      const maxSamples = Math.floor(maxSeconds * sampleRate);
      const useLength = Math.min(totalSamples, maxSamples);
      const merged = new Float32Array(useLength);

      let skip = Math.max(0, totalSamples - useLength);
      let writeOffset = 0;
      for (const chunk of chunks) {
        if (skip >= chunk.length) {
          skip -= chunk.length;
          continue;
        }
        const slice = skip > 0 ? chunk.subarray(skip) : chunk;
        skip = 0;
        merged.set(slice, writeOffset);
        writeOffset += slice.length;
      }

      const downsampled = downsampleFloat32(
        merged,
        sampleRate,
        TARGET_SAMPLE_RATE
      );
      const loudness = analyzePcmLoudness(downsampled);
      if (loudness.peak < 0.008) {
        return null;
      }

      const processed = normalizeAndPadPcm(downsampled, TARGET_SAMPLE_RATE, {
        skipGain: loudness.isTooNoisy,
      });
      const wavBytes = encodeMonoPcm16Wav(processed, TARGET_SAMPLE_RATE);
      const copy = new Uint8Array(wavBytes.byteLength);
      copy.set(wavBytes);
      return new Blob([copy.buffer], { type: "audio/wav" });
    },
    stop: () => {
      if (stopped) return;
      stopped = true;
      processor.onaudioprocess = null;
      try {
        sourceNode.disconnect(processor);
      } catch {
        // ignore
      }
      try {
        processor.disconnect();
        silentGain.disconnect();
      } catch {
        // ignore
      }
      chunks.length = 0;
      totalSamples = 0;
    },
  };
}
