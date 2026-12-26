import { describe, expect, it } from "vitest";
import {
  MAX_AUDIO_BYTES,
  detectAudioMimeFromMagicBytes,
  validateAudioUpload,
} from "@/lib/rules/audio-validator";

describe("audio-validator (INV-09)", () => {
  it("nhận diện đúng magic bytes WebM, MP4/M4A, OGG, WAV", () => {
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]);
    const mp4 = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
    const ogg = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 0, 0, 0, 0, 0, 0, 0]);
    const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]);

    expect(detectAudioMimeFromMagicBytes(webm)).toBe("audio/webm");
    expect(detectAudioMimeFromMagicBytes(mp4)).toBe("audio/mp4");
    expect(detectAudioMimeFromMagicBytes(ogg)).toBe("audio/ogg");
    expect(detectAudioMimeFromMagicBytes(wav)).toBe("audio/wav");
  });

  it("từ chối file rỗng, quá 2 MB và file giả mạo MIME", () => {
    expect(
      validateAudioUpload({ bytes: new Uint8Array(0), clientDurationMs: 3000 })
    ).toMatchObject({ ok: false, code: "AUDIO_EMPTY" });

    expect(
      validateAudioUpload({
        bytes: new Uint8Array(MAX_AUDIO_BYTES + 1),
        clientDurationMs: 3000,
      })
    ).toMatchObject({ ok: false, code: "AUDIO_TOO_LARGE" });

    const fakeText = new TextEncoder().encode("hello this is not audio file");
    expect(
      validateAudioUpload({ bytes: fakeText, clientDurationMs: 3000 })
    ).toMatchObject({ ok: false, code: "INVALID_AUDIO_MIME" });
  });

  it("từ chối thời lượng ngoài ngưỡng 0,8s – 10s và chấp nhận audio hợp lệ", () => {
    const validMp4 = new Uint8Array(2048);
    validMp4.set([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20], 0);

    expect(
      validateAudioUpload({ bytes: validMp4, clientDurationMs: 400 })
    ).toMatchObject({ ok: false, code: "AUDIO_DURATION_INVALID" });

    expect(
      validateAudioUpload({ bytes: validMp4, clientDurationMs: 12000 })
    ).toMatchObject({ ok: false, code: "AUDIO_DURATION_INVALID" });

    expect(
      validateAudioUpload({ bytes: validMp4, clientDurationMs: 4200 })
    ).toMatchObject({
      ok: true,
      mimeType: "audio/mp4",
      sizeBytes: 2048,
      durationMs: 4200,
    });
  });
});
