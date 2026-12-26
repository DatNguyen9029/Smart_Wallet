import { describe, expect, it } from "vitest";
import {
  PAD_SILENCE_SECONDS,
  TARGET_SAMPLE_RATE,
  analyzePcmLoudness,
  encodeMonoPcm16Wav,
  normalizeAndPadPcm,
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
});
