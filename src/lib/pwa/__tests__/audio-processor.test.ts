import { describe, expect, it } from "vitest";
import {
  LOUDNESS_FRAME_MS,
  NOISY_MIN_NOISE_FLOOR_RMS,
  NOISY_QUIET_PEAK_THRESHOLD,
  PAD_SILENCE_SECONDS,
  TARGET_SAMPLE_RATE,
  analyzePcmLoudness,
  encodeMonoPcm16Wav,
  normalizeAndPadPcm,
  removeDcOffset,
  trimAndNormalizePcmForStt,
} from "@/lib/pwa/audio-processor";
import {
  detectAudioMimeFromMagicBytes,
  validateAudioUpload,
} from "@/lib/rules/audio-validator";

describe("audio-processor (16kHz PCM WAV & peak normalization)", () => {
  it("đóng gói WAV PCM16 mono hợp lệ với magic bytes RIFF/WAVE", () => {
    const samples = new Float32Array(16_000); // 1 giây
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = Math.sin((2 * Math.PI * 440 * i) / TARGET_SAMPLE_RATE) * 0.5;
    }

    const wav = encodeMonoPcm16Wav(samples, TARGET_SAMPLE_RATE);
    expect(wav.byteLength).toBe(44 + 16_000 * 2);
    expect(detectAudioMimeFromMagicBytes(wav)).toBe("audio/wav");

    const validation = validateAudioUpload({
      bytes: wav,
      clientDurationMs: 1_200,
    });
    expect(validation).toMatchObject({
      ok: true,
      mimeType: "audio/wav",
      sizeBytes: wav.byteLength,
      durationMs: 1000,
      durationSource: "server_wav",
    });
  });

  it("khuếch đại tiếng nói nhỏ có trần gain 10x và đệm 200ms im lặng ở 2 đầu", () => {
    const input = new Float32Array(1000).fill(0.05);
    const out = normalizeAndPadPcm(input, TARGET_SAMPLE_RATE);
    const expectedPad = Math.round(TARGET_SAMPLE_RATE * PAD_SILENCE_SECONDS);

    expect(out.length).toBe(input.length + expectedPad * 2);
    // Vùng đệm đầu và cuối bằng 0
    expect(out[0]).toBe(0);
    expect(out[expectedPad - 1]).toBe(0);
    expect(out[expectedPad + input.length]).toBe(0);
    expect(out[out.length - 1]).toBe(0);

    // Gain = min(0.84 / 0.05, 10) = 10 -> 0.05 * 10 = 0.5
    expect(out[expectedPad]).toBeCloseTo(0.5, 4);
  });

  it("không khuếch đại khoảng lặng tuyệt đối và không bao giờ vượt [-1, 1]", () => {
    const silent = new Float32Array(500).fill(0.001);
    const outSilent = normalizeAndPadPcm(silent, TARGET_SAMPLE_RATE);
    const pad = Math.round(TARGET_SAMPLE_RATE * PAD_SILENCE_SECONDS);
    expect(outSilent[pad]).toBeCloseTo(0.001, 5);

    const loud = new Float32Array([1.5, -1.5, 0.2]);
    const outLoud = normalizeAndPadPcm(loud, TARGET_SAMPLE_RATE);
    expect(outLoud[pad]).toBe(1);
    expect(outLoud[pad + 1]).toBe(-1);
  });

  it("phát hiện đúng mức âm lượng quá nhỏ", () => {
    expect(analyzePcmLoudness(new Float32Array(100).fill(0.01)).isTooQuiet).toBe(
      true
    );
    expect(analyzePcmLoudness(new Float32Array(100).fill(0.25)).isTooQuiet).toBe(
      false
    );
  });

  it("không đánh dấu ồn với bản ghi sạch (giọng lớn, nền nhỏ) và đánh dấu ồn khi nền cao sát giọng", () => {
    const frameLength = Math.round(
      (TARGET_SAMPLE_RATE * LOUDNESS_FRAME_MS) / 1000
    );
    const build = (noiseFrames: number, noiseRms: number, speechRms: number) => {
      const totalFrames = 20;
      const samples = new Float32Array(totalFrames * frameLength);
      for (let frame = 0; frame < totalFrames; frame += 1) {
        const amp = frame < noiseFrames ? noiseRms : speechRms;
        samples.fill(amp, frame * frameLength, (frame + 1) * frameLength);
      }
      return samples;
    };

    const clean = analyzePcmLoudness(build(6, 0.01, 0.2));
    expect(clean.isTooNoisy).toBe(false);
    expect(clean.speechToNoiseRatio).toBeGreaterThan(3);

    const noisy = analyzePcmLoudness(build(6, 0.09, 0.18));
    expect(noisy.isTooNoisy).toBe(true);
    expect(noisy.noiseFloorRms).toBeGreaterThanOrEqual(NOISY_MIN_NOISE_FLOOR_RMS);
  });

  it("phát hiện clipping (rè) khi tỉ lệ mẫu bão hòa đủ lớn", () => {
    const speaker = new Float32Array(1000).fill(0.3);
    expect(analyzePcmLoudness(speaker).isClipped).toBe(false);

    const clipped = new Float32Array(1000).fill(0.3);
    for (let i = 0; i < 10; i += 1) clipped[i] = 1;
    expect(analyzePcmLoudness(clipped).isClipped).toBe(true);
  });

  it("bỏ qua khuếch đại khi bản ghi quá ồn (skipGain)", () => {
    const input = new Float32Array(500).fill(0.05);
    const pad = Math.round(TARGET_SAMPLE_RATE * PAD_SILENCE_SECONDS);
    const out = normalizeAndPadPcm(input, TARGET_SAMPLE_RATE, {
      skipGain: true,
    });
    expect(out[pad]).toBeCloseTo(0.05, 5);
  });

  it("removeDcOffset khử thành phần một chiều để không làm sai lệch RMS/peak", () => {
    const dcSignal = new Float32Array([0.12, 0.08, 0.12, 0.08]); // mean = 0.10
    const cleaned = removeDcOffset(dcSignal);
    expect(cleaned[0]).toBeCloseTo(0.02, 5);
    expect(cleaned[1]).toBeCloseTo(-0.02, 5);
  });

  it("trimAndNormalizePcmForStt cắt im lặng thừa nhưng luôn giữ thời lượng trong [850ms, 9950ms] cho clip hợp lệ và giữ nguyên clip < 800ms (INV-09)", () => {
    // 1. Clip quá ngắn 400ms -> giữ nguyên < 800ms để server từ chối đúng INV-09
    const tooShort = new Float32Array(Math.round(0.4 * TARGET_SAMPLE_RATE)).fill(0.2);
    const outShort = trimAndNormalizePcmForStt(tooShort, TARGET_SAMPLE_RATE);
    expect(outShort.length).toBe(tooShort.length);
    const shortWav = encodeMonoPcm16Wav(outShort, TARGET_SAMPLE_RATE);
    expect(validateAudioUpload({ bytes: shortWav }).ok).toBe(false);

    // 2. Clip ngắn hợp lệ 1.1s chỉ có 300ms giọng nói ở giữa + 800ms im lặng -> không bao giờ tụt dưới 850ms
    const shortValid = new Float32Array(Math.round(1.1 * TARGET_SAMPLE_RATE));
    const s0 = Math.round(0.4 * TARGET_SAMPLE_RATE);
    const s1 = Math.round(0.7 * TARGET_SAMPLE_RATE);
    for (let i = s0; i < s1; i += 1) shortValid[i] = 0.25;
    const outMinClamped = trimAndNormalizePcmForStt(shortValid, TARGET_SAMPLE_RATE);
    expect(outMinClamped.length).toBeGreaterThanOrEqual(
      Math.ceil(0.85 * TARGET_SAMPLE_RATE)
    );
    expect(
      validateAudioUpload({ bytes: encodeMonoPcm16Wav(outMinClamped, TARGET_SAMPLE_RATE) }).ok
    ).toBe(true);

    // 3. Clip 5.0s có 1.5s lặng đầu + 1.5s giọng nói + 2.0s lặng cuối -> rút gọn đáng kể (< 2.5s) và hợp lệ WAV
    const padded5s = new Float32Array(5 * TARGET_SAMPLE_RATE);
    for (let i = Math.round(1.5 * TARGET_SAMPLE_RATE); i < 3 * TARGET_SAMPLE_RATE; i += 1) {
      padded5s[i] = 0.2;
    }
    const trimmed5s = trimAndNormalizePcmForStt(padded5s, TARGET_SAMPLE_RATE);
    expect(trimmed5s.length).toBeLessThan(Math.round(2.5 * TARGET_SAMPLE_RATE));
    expect(
      validateAudioUpload({ bytes: encodeMonoPcm16Wav(trimmed5s, TARGET_SAMPLE_RATE) }).ok
    ).toBe(true);

    // 4. Clip chạm biên mềm 10.3s có khoảng lặng cuối -> sau cắt kẹp <= 9950ms, qua được audio-validator
    const softOver10s = new Float32Array(Math.round(10.3 * TARGET_SAMPLE_RATE));
    for (let i = 0; i < Math.round(9.4 * TARGET_SAMPLE_RATE); i += 1) {
      softOver10s[i] = 0.22;
    }
    const outClampedMax = trimAndNormalizePcmForStt(softOver10s, TARGET_SAMPLE_RATE);
    expect(outClampedMax.length).toBeLessThanOrEqual(
      Math.floor(9.95 * TARGET_SAMPLE_RATE)
    );
    expect(
      validateAudioUpload({ bytes: encodeMonoPcm16Wav(outClampedMax, TARGET_SAMPLE_RATE) }).ok
    ).toBe(true);
  });

  it("khuếch đại có trần 2.5x khi isTooNoisy && peak < 0.25 và bỏ khuếch đại khi isTooNoisy && peak >= 0.25", () => {
    expect(NOISY_QUIET_PEAK_THRESHOLD).toBe(0.25);
    const frameLen = Math.round((TARGET_SAMPLE_RATE * LOUDNESS_FRAME_MS) / 1000);
    // 20 frames = 1.0s (>= 800ms): sóng xoay chiều trung bình 0 (6 frame nền ồn cao + 14 frame giọng nói)
    const buildNoisy = (noiseAmp: number, speechAmp: number) => {
      const buf = new Float32Array(20 * frameLen);
      for (let f = 0; f < 20; f += 1) {
        const amp = f < 6 ? noiseAmp : speechAmp;
        for (let i = f * frameLen; i < (f + 1) * frameLen; i += 1) {
          buf[i] = i % 2 === 0 ? amp : -amp;
        }
      }
      return buf;
    };

    // peak = 0.14 < 0.25 và isTooNoisy = true -> được khuếch đại có trần <= 2.5x
    const noisyLowPeak = buildNoisy(0.08, 0.14);
    const statsLow = analyzePcmLoudness(noisyLowPeak, TARGET_SAMPLE_RATE);
    expect(statsLow.isTooNoisy).toBe(true);
    expect(statsLow.peak).toBeLessThan(0.25);
    const outLow = trimAndNormalizePcmForStt(noisyLowPeak, TARGET_SAMPLE_RATE, statsLow);
    const maxOutLow = Math.max(...Array.from(outLow, (v) => Math.abs(v)));
    expect(maxOutLow).toBeGreaterThan(statsLow.peak * 1.5);
    expect(maxOutLow).toBeLessThanOrEqual(statsLow.peak * 2.5 + 1e-4);

    // peak = 0.30 >= 0.25 và isTooNoisy = true -> skipGain (không khuếch đại nền ồn)
    const noisyHighPeak = buildNoisy(0.14, 0.30);
    const statsHigh = analyzePcmLoudness(noisyHighPeak, TARGET_SAMPLE_RATE);
    expect(statsHigh.isTooNoisy).toBe(true);
    expect(statsHigh.peak).toBeGreaterThanOrEqual(0.25);
    const outHigh = trimAndNormalizePcmForStt(noisyHighPeak, TARGET_SAMPLE_RATE, statsHigh);
    const maxOutHigh = Math.max(...Array.from(outHigh, (v) => Math.abs(v)));
    expect(maxOutHigh).toBeCloseTo(statsHigh.peak, 4);
  });
});
