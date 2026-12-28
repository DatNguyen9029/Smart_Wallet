import { describe, expect, it } from "vitest";
import {
  parseMp4DurationMs,
  parseOggDurationMs,
  parseWebmDurationMs,
} from "@/lib/rules/audio-duration";
import { validateAudioUpload } from "@/lib/rules/audio-validator";
import { buildWebm } from "./webm-fixture";

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    out[i] = text.charCodeAt(i);
  }
  return out;
}

/* ----------------------------- MP4 / M4A ------------------------------- */

function mp4Atom(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + body.length);
  new DataView(out.buffer).setUint32(0, out.length, false);
  out.set(ascii(type), 4);
  out.set(body, 8);
  return out;
}

function buildMp4(options: {
  timescale: number;
  duration: number;
  version?: 0 | 1;
  mehdDuration?: number;
}): Uint8Array {
  const ftyp = mp4Atom(
    "ftyp",
    concatBytes(ascii("M4A "), new Uint8Array(4), ascii("isom"))
  );

  let mvhdBody: Uint8Array;
  if (options.version === 1) {
    mvhdBody = new Uint8Array(32);
    const view = new DataView(mvhdBody.buffer);
    mvhdBody[0] = 1;
    view.setUint32(20, options.timescale, false);
    view.setBigUint64(24, BigInt(options.duration), false);
  } else {
    mvhdBody = new Uint8Array(20);
    const view = new DataView(mvhdBody.buffer);
    mvhdBody[0] = 0;
    view.setUint32(12, options.timescale, false);
    view.setUint32(16, options.duration, false);
  }

  const moovChildren: Uint8Array[] = [mp4Atom("mvhd", mvhdBody)];
  if (options.mehdDuration !== undefined) {
    const mehdBody = new Uint8Array(8);
    new DataView(mehdBody.buffer).setUint32(
      4,
      options.mehdDuration,
      false
    );
    moovChildren.push(mp4Atom("mvex", mp4Atom("mehd", mehdBody)));
  }
  const moov = mp4Atom("moov", concatBytes(...moovChildren));
  return concatBytes(ftyp, moov);
}

/* ------------------------------ OGG ------------------------------------ */

function oggPage(
  payload: Uint8Array,
  granule: bigint,
  headerType = 0,
  sequence = 0
): Uint8Array {
  const segments: number[] = [];
  let remaining = payload.length;
  while (remaining >= 255) {
    segments.push(255);
    remaining -= 255;
  }
  segments.push(remaining);

  const out = new Uint8Array(27 + segments.length + payload.length);
  const view = new DataView(out.buffer);
  out.set(ascii("OggS"), 0);
  out[4] = 0;
  out[5] = headerType;
  view.setBigUint64(6, granule, true);
  view.setUint32(14, 1, true);
  view.setUint32(18, sequence, true);
  view.setUint32(22, 0, true);
  out[26] = segments.length;
  out.set(segments, 27);
  out.set(payload, 27 + segments.length);
  return out;
}

function opusHead(preSkip: number): Uint8Array {
  const out = new Uint8Array(19);
  out.set(ascii("OpusHead"), 0);
  out[8] = 1;
  out[9] = 1;
  new DataView(out.buffer).setUint16(10, preSkip, true);
  new DataView(out.buffer).setUint32(12, 48_000, true);
  return out;
}

function vorbisHead(sampleRate: number): Uint8Array {
  const out = new Uint8Array(30);
  out[0] = 1;
  out.set(ascii("vorbis"), 1);
  new DataView(out.buffer).setUint32(12, sampleRate, true);
  return out;
}

function buildOpusOgg(seconds: number, preSkip = 312): Uint8Array {
  const granule = BigInt(Math.round(48_000 * seconds) + preSkip);
  return concatBytes(
    oggPage(opusHead(preSkip), 0n, 2, 0),
    oggPage(new Uint8Array(16).fill(1), granule, 4, 1)
  );
}

function buildVorbisOgg(seconds: number, sampleRate = 44_100): Uint8Array {
  const granule = BigInt(Math.round(sampleRate * seconds));
  return concatBytes(
    oggPage(vorbisHead(sampleRate), 0n, 2, 0),
    oggPage(new Uint8Array(16).fill(1), granule, 4, 1)
  );
}

/* ------------------------------ WebM ----------------------------------- */

describe("audio-duration parsers (MP4 / OGG / WebM)", () => {
  it("đọc thời lượng MP4 từ mvhd v0/v1 và mehd khi mvhd duration = 0", () => {
    expect(
      parseMp4DurationMs(buildMp4({ timescale: 1000, duration: 4200 }))
    ).toBeCloseTo(4200, 3);
    expect(
      parseMp4DurationMs(
        buildMp4({ timescale: 600, duration: 2100, version: 1 })
      )
    ).toBeCloseTo(3500, 3);
    expect(
      parseMp4DurationMs(
        buildMp4({ timescale: 1000, duration: 0, mehdDuration: 5000 })
      )
    ).toBeCloseTo(5000, 3);
    expect(parseMp4DurationMs(new Uint8Array(20))).toBeNull();
  });

  it("đọc thời lượng OGG Opus (trừ pre-skip) và Vorbis", () => {
    expect(parseOggDurationMs(buildOpusOgg(2))).toBeCloseTo(2000, 3);
    expect(parseOggDurationMs(buildVorbisOgg(3))).toBeCloseTo(3000, 3);
    expect(parseOggDurationMs(ascii("OggS"))).toBeNull();
  });

  it("đọc thời lượng WebM từ Info/Duration với Segment kích thước rõ hoặc vô hạn", () => {
    expect(
      parseWebmDurationMs(buildWebm({ durationSeconds: 3.5 }))
    ).toBeCloseTo(3500, 3);
    expect(
      parseWebmDurationMs(
        buildWebm({ durationSeconds: 2.25, unknownSizeSegment: true })
      )
    ).toBeCloseTo(2250, 3);
    // Không có Duration lẫn block nào -> trả null để fallback client
    expect(parseWebmDurationMs(buildWebm({}))).toBeNull();
  });

  it("WebM thiếu Duration: quét Cluster/Timecode/SimpleBlock (Segment & Cluster vô hạn)", () => {
    // Mô phỏng MediaRecorder: Segment và Cluster kích thước vô hạn, không ghi Duration.
    const streamed = buildWebm({
      unknownSizeSegment: true,
      clusters: [
        {
          timecode: 0,
          unknownSize: true,
          blocks: [
            { relativeTimecode: 0 },
            { relativeTimecode: 20 },
            { relativeTimecode: 40 },
          ],
        },
        {
          timecode: 60,
          unknownSize: true,
          blocks: [
            { relativeTimecode: 0 },
            { relativeTimecode: 20 },
            { relativeTimecode: 40 },
          ],
        },
      ],
      trailingCues: true,
    });
    // Block cuối ở 100ms, khoảng cách 2 block cuối 20ms -> ước lượng 120ms.
    expect(parseWebmDurationMs(streamed)).toBeCloseTo(120, 6);

    // Cluster có kích thước rõ: 175 block cách nhau 20ms -> block cuối 3480ms, ước lượng 3500ms.
    const blocks = Array.from({ length: 175 }, (_, index) => ({
      relativeTimecode: index * 20,
    }));
    const sized = buildWebm({
      unknownSizeSegment: true,
      clusters: [{ timecode: 0, blocks }],
    });
    expect(parseWebmDurationMs(sized)).toBeCloseTo(3500, 6);

    // File bị cắt cụt không được ném lỗi.
    expect(() =>
      parseWebmDurationMs(streamed.slice(0, streamed.length - 12))
    ).not.toThrow();
  });

  it("WebM thiếu Duration: dùng BlockGroup/BlockDuration cho block cuối", () => {
    const webm = buildWebm({
      unknownSizeSegment: true,
      clusters: [
        {
          timecode: 0,
          unknownSize: true,
          blocks: [
            { relativeTimecode: 0 },
            { relativeTimecode: 20 },
            { relativeTimecode: 40 },
            { relativeTimecode: 60, durationTicks: 60 },
          ],
        },
      ],
    });
    // Block cuối bắt đầu 60ms, BlockDuration 60ms -> 120ms (không dùng khoảng cách 20ms).
    expect(parseWebmDurationMs(webm)).toBeCloseTo(120, 6);
  });
});

describe("validateAudioUpload dùng thời lượng server cho container nén", () => {
  it("MP4: ưu tiên mvhd và từ chối file thật quá ngắn dù client khai hợp lệ", () => {
    const valid = buildMp4({ timescale: 1000, duration: 4200 });
    expect(
      validateAudioUpload({ bytes: valid, clientDurationMs: 500 })
    ).toMatchObject({
      ok: true,
      mimeType: "audio/mp4",
      durationMs: 4200,
      durationSource: "server_mp4",
    });

    const tooShort = buildMp4({ timescale: 1000, duration: 400 });
    expect(
      validateAudioUpload({ bytes: tooShort, clientDurationMs: 3000 })
    ).toMatchObject({ ok: false, code: "AUDIO_DURATION_INVALID" });
  });

  it("OGG: dùng granule position thay vì client_duration_ms", () => {
    const valid = buildOpusOgg(2);
    expect(
      validateAudioUpload({ bytes: valid, clientDurationMs: null })
    ).toMatchObject({
      ok: true,
      mimeType: "audio/ogg",
      durationMs: 2000,
      durationSource: "server_ogg",
    });

    const tooShort = buildOpusOgg(0.4);
    expect(
      validateAudioUpload({ bytes: tooShort, clientDurationMs: 3000 })
    ).toMatchObject({ ok: false, code: "AUDIO_DURATION_INVALID" });
  });

  it("WebM: dùng Duration trong Info; file không có Duration thì fallback client", () => {
    const valid = buildWebm({ durationSeconds: 3.5 });
    expect(
      validateAudioUpload({ bytes: valid, clientDurationMs: 500 })
    ).toMatchObject({
      ok: true,
      mimeType: "audio/webm",
      durationMs: 3500,
      durationSource: "server_webm",
    });

    const tooShort = buildWebm({ durationSeconds: 0.3 });
    expect(
      validateAudioUpload({ bytes: tooShort, clientDurationMs: 3000 })
    ).toMatchObject({ ok: false, code: "AUDIO_DURATION_INVALID" });

    const noDuration = buildWebm({});
    expect(
      validateAudioUpload({ bytes: noDuration, clientDurationMs: 3100 })
    ).toMatchObject({
      ok: true,
      mimeType: "audio/webm",
      durationMs: 3100,
      durationSource: "client",
    });
  });

  it("WebM thiếu Duration: ước lượng từ Cluster được ưu tiên hơn client_duration_ms", () => {
    const tooShort = buildWebm({
      unknownSizeSegment: true,
      clusters: [
        {
          timecode: 0,
          unknownSize: true,
          blocks: [
            { relativeTimecode: 0 },
            { relativeTimecode: 20 },
            { relativeTimecode: 40 },
            { relativeTimecode: 60 },
          ],
        },
      ],
    });
    expect(
      validateAudioUpload({ bytes: tooShort, clientDurationMs: 3000 })
    ).toMatchObject({ ok: false, code: "AUDIO_DURATION_INVALID" });

    const valid = buildWebm({
      unknownSizeSegment: true,
      clusters: [
        {
          timecode: 0,
          unknownSize: true,
          blocks: Array.from({ length: 175 }, (_, index) => ({
            relativeTimecode: index * 20,
          })),
        },
      ],
      trailingCues: true,
    });
    expect(
      validateAudioUpload({ bytes: valid, clientDurationMs: 500 })
    ).toMatchObject({
      ok: true,
      mimeType: "audio/webm",
      durationMs: 3500,
      durationSource: "server_webm",
    });
  });
});
