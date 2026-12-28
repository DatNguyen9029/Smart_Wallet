/**
 * Đọc thời lượng audio phía server trực tiếp từ container (không giải mã mẫu âm thanh):
 * - WAV PCM: chunk `fmt ` + `data`.
 * - MP4/M4A: atom `moov/mvhd` (hoặc `moov/mvex/mehd` khi mvhd duration = 0, ví dụ file ghi phân mảnh).
 * - OGG (Opus/Vorbis): granule position của trang cuối + sample rate trong header.
 * - WebM: EBML `Info/Duration` + `TimecodeScale`; nếu file không ghi `Duration`
 *   (MediaRecorder thường bỏ trống), quét `Cluster/Timecode/SimpleBlock` (và
 *   `BlockGroup/BlockDuration`) để ước lượng thời lượng theo mốc block cuối.
 *
 * Mọi hàm đều trả về `null` khi không đọc được (file cắt cụt, container lạ, thiếu metadata)
 * để lớp gọi fallback an toàn; không ném lỗi ra ngoài và luôn kiểm tra biên mảng.
 */

function matchesBytes(
  bytes: Uint8Array,
  offset: number,
  expected: readonly number[]
): boolean {
  if (offset < 0 || offset + expected.length > bytes.length) return false;
  for (let i = 0; i < expected.length; i += 1) {
    if (bytes[offset + i] !== expected[i]) return false;
  }
  return true;
}

function matchesAscii(
  bytes: Uint8Array,
  offset: number,
  text: string
): boolean {
  if (offset < 0 || offset + text.length > bytes.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function toPositiveMs(durationMs: number): number | null {
  return Number.isFinite(durationMs) && durationMs > 0 ? durationMs : null;
}

/* -------------------------------------------------------------------------- */
/* WAV (RIFF/WAVE PCM)                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Đọc thời lượng thực (ms) từ các chunk `fmt ` và `data` của file WAV PCM.
 * Trả về null nếu file không phải WAV PCM hợp lệ hoặc chunk bị cắt cụt.
 */
export function parseWavDurationMs(bytes: Uint8Array): number | null {
  if (
    bytes.length < 44 ||
    !matchesBytes(bytes, 0, [0x52, 0x49, 0x46, 0x46]) ||
    !matchesBytes(bytes, 8, [0x57, 0x41, 0x56, 0x45])
  ) {
    return null;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  let audioFormat: number | null = null;
  let byteRate: number | null = null;
  let dataSize: number | null = null;

  while (offset + 8 <= bytes.length) {
    const chunkId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const chunkSize = view.getUint32(offset + 4, true);
    const bodyOffset = offset + 8;
    const bodyEnd = bodyOffset + chunkSize;
    if (bodyEnd > bytes.length) {
      break; // chunk bị cắt cụt hoặc header sai
    }

    if (chunkId === "fmt ") {
      if (chunkSize < 16) return null;
      audioFormat = view.getUint16(bodyOffset, true);
      byteRate = view.getUint32(bodyOffset + 8, true);
    } else if (chunkId === "data") {
      dataSize = chunkSize;
    }

    if (audioFormat !== null && dataSize !== null) break;
    offset = bodyEnd + (chunkSize % 2);
  }

  // Chỉ chấp nhận PCM không nén (AudioFormat = 1) có header hợp lệ.
  if (audioFormat !== 1 || !byteRate || !dataSize) {
    return null;
  }
  return toPositiveMs((dataSize / byteRate) * 1000);
}

/* -------------------------------------------------------------------------- */
/* MP4 / M4A (ISO BMFF atoms)                                                 */
/* -------------------------------------------------------------------------- */

interface Mp4Atom {
  type: string;
  bodyOffset: number;
  bodyEnd: number;
  end: number;
}

function readMp4Atom(
  view: DataView,
  bytes: Uint8Array,
  offset: number,
  end: number
): Mp4Atom | null {
  if (offset + 8 > end) return null;
  let size = view.getUint32(offset, false);
  const type = String.fromCharCode(
    bytes[offset + 4],
    bytes[offset + 5],
    bytes[offset + 6],
    bytes[offset + 7]
  );
  let headerSize = 8;
  if (size === 1) {
    if (offset + 16 > end) return null;
    const large = view.getBigUint64(offset + 8, false);
    if (large > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    size = Number(large);
    headerSize = 16;
  } else if (size === 0) {
    size = end - offset;
  }
  if (size < headerSize) return null;
  const bodyOffset = offset + headerSize;
  const bodyEnd = offset + size;
  if (bodyEnd > end) return null;
  return { type, bodyOffset, bodyEnd, end: bodyEnd };
}

function parseMvhd(
  view: DataView,
  bytes: Uint8Array,
  bodyOffset: number,
  bodyEnd: number
): { timescale: number; duration: number } | null {
  if (bodyOffset + 4 > bodyEnd) return null;
  const version = bytes[bodyOffset];
  if (version === 0) {
    if (bodyOffset + 20 > bodyEnd) return null;
    return {
      timescale: view.getUint32(bodyOffset + 12, false),
      duration: view.getUint32(bodyOffset + 16, false),
    };
  }
  if (version === 1) {
    if (bodyOffset + 32 > bodyEnd) return null;
    return {
      timescale: view.getUint32(bodyOffset + 20, false),
      duration: Number(view.getBigUint64(bodyOffset + 24, false)),
    };
  }
  return null;
}

function parseMehd(
  view: DataView,
  bytes: Uint8Array,
  bodyOffset: number,
  bodyEnd: number
): number | null {
  if (bodyOffset + 4 > bodyEnd) return null;
  const version = bytes[bodyOffset];
  if (version === 0) {
    if (bodyOffset + 8 > bodyEnd) return null;
    return view.getUint32(bodyOffset + 4, false);
  }
  if (version === 1) {
    if (bodyOffset + 12 > bodyEnd) return null;
    return Number(view.getBigUint64(bodyOffset + 4, false));
  }
  return null;
}

export function parseMp4DurationMs(bytes: Uint8Array): number | null {
  if (bytes.length < 16) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let offset = 0;
  while (offset + 8 <= bytes.length) {
    const atom = readMp4Atom(view, bytes, offset, bytes.length);
    if (!atom) break;

    if (atom.type === "moov") {
      let timescale: number | null = null;
      let mvhdDuration: number | null = null;
      let mehdDuration: number | null = null;

      let inner = atom.bodyOffset;
      while (inner + 8 <= atom.bodyEnd) {
        const child = readMp4Atom(view, bytes, inner, atom.bodyEnd);
        if (!child) break;
        if (child.type === "mvhd") {
          const parsed = parseMvhd(view, bytes, child.bodyOffset, child.bodyEnd);
          if (parsed) {
            timescale = parsed.timescale;
            mvhdDuration = parsed.duration;
          }
        } else if (child.type === "mvex") {
          let mvexInner = child.bodyOffset;
          while (mvexInner + 8 <= child.bodyEnd) {
            const sub = readMp4Atom(view, bytes, mvexInner, child.bodyEnd);
            if (!sub) break;
            if (sub.type === "mehd") {
              mehdDuration = parseMehd(view, bytes, sub.bodyOffset, sub.bodyEnd);
            }
            mvexInner = sub.end;
          }
        }
        inner = child.end;
      }

      if (!timescale || timescale <= 0) return null;
      const hasMvhdDuration =
        mvhdDuration !== null &&
        mvhdDuration > 0 &&
        mvhdDuration !== 0xffffffff;
      const units = hasMvhdDuration ? mvhdDuration : mehdDuration;
      if (!units || units <= 0) return null;
      return toPositiveMs((units / timescale) * 1000);
    }

    offset = atom.end;
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* OGG (Opus / Vorbis)                                                        */
/* -------------------------------------------------------------------------- */

const OGG_UNKNOWN_GRANULE = 0xffffffffffffffffn;

export function parseOggDurationMs(bytes: Uint8Array): number | null {
  if (bytes.length < 27) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let offset = 0;
  let pages = 0;
  let sampleRate = 0;
  let preSkip = 0;
  let codec: "opus" | "vorbis" | null = null;
  let lastGranule = 0n;

  while (offset + 27 <= bytes.length) {
    if (!matchesAscii(bytes, offset, "OggS")) break;
    const granule = view.getBigUint64(offset + 6, true);
    const pageSegments = bytes[offset + 26];
    const segmentTableOffset = offset + 27;
    const payloadOffset = segmentTableOffset + pageSegments;
    if (payloadOffset > bytes.length) break;

    let payloadSize = 0;
    for (let i = 0; i < pageSegments; i += 1) {
      payloadSize += bytes[segmentTableOffset + i];
    }
    const pageEnd = payloadOffset + payloadSize;
    if (pageEnd > bytes.length) break;

    if (granule !== OGG_UNKNOWN_GRANULE && granule > lastGranule) {
      lastGranule = granule;
    }

    if (codec === null && payloadSize >= 8) {
      if (matchesAscii(bytes, payloadOffset, "OpusHead")) {
        codec = "opus";
        sampleRate = 48_000; // granule của Opus luôn tính theo 48 kHz
        if (payloadSize >= 12) {
          preSkip = bytes[payloadOffset + 10] | (bytes[payloadOffset + 11] << 8);
        }
      } else if (
        bytes[payloadOffset] === 0x01 &&
        matchesAscii(bytes, payloadOffset + 1, "vorbis") &&
        payloadSize >= 16
      ) {
        codec = "vorbis";
        sampleRate = view.getUint32(payloadOffset + 12, true);
      }
    }

    pages += 1;
    offset = pageEnd;
  }

  if (pages === 0 || sampleRate <= 0 || lastGranule <= 0n) return null;

  const effectiveGranule =
    codec === "opus" && lastGranule > BigInt(preSkip)
      ? lastGranule - BigInt(preSkip)
      : codec === "opus"
        ? 0n
        : lastGranule;
  if (effectiveGranule <= 0n) return null;
  if (effectiveGranule > BigInt(Number.MAX_SAFE_INTEGER)) return null;

  return toPositiveMs((Number(effectiveGranule) / sampleRate) * 1000);
}

/* -------------------------------------------------------------------------- */
/* WebM / Matroska (EBML)                                                     */
/* -------------------------------------------------------------------------- */

function readEbmlId(
  bytes: Uint8Array,
  offset: number,
  end: number
): { id: number; length: number } | null {
  if (offset >= end) return null;
  const first = bytes[offset];
  if (first === 0) return null;
  let length = 1;
  let mask = 0x80;
  while (length <= 4 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 4 || offset + length > end) return null;
  let id = 0;
  for (let i = 0; i < length; i += 1) {
    id = id * 256 + bytes[offset + i];
  }
  return { id, length };
}

function readEbmlSize(
  bytes: Uint8Array,
  offset: number,
  end: number
): { value: number | null; length: number } | null {
  if (offset >= end) return null;
  const first = bytes[offset];
  if (first === 0) return null;
  let length = 1;
  let mask = 0x80;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 8 || offset + length > end) return null;

  let value = first & (mask - 1);
  let allOnes = value === mask - 1;
  for (let i = 1; i < length; i += 1) {
    const b = bytes[offset + i];
    if (b !== 0xff) allOnes = false;
    value = value * 256 + b;
    if (value > Number.MAX_SAFE_INTEGER) return null;
  }
  return { value: allOnes ? null : value, length };
}

function readBigEndianUint(
  bytes: Uint8Array,
  start: number,
  end: number
): number | null {
  const length = end - start;
  if (length <= 0 || length > 8) return null;
  let value = 0;
  for (let i = start; i < end; i += 1) {
    value = value * 256 + bytes[i];
    if (value > Number.MAX_SAFE_INTEGER) return null;
  }
  return value;
}

function readEbmlFloat(
  view: DataView,
  bytes: Uint8Array,
  start: number,
  end: number
): number | null {
  const length = end - start;
  if (length === 4) return view.getFloat32(start, false);
  if (length === 8) return view.getFloat64(start, false);
  return null;
}

const EBML_ID_SEGMENT = 0x18538067;
const EBML_ID_INFO = 0x1549a966;
const EBML_ID_TRACKS = 0x1654ae6b;
const EBML_ID_CLUSTER = 0x1f43b675;
const EBML_ID_CUES = 0x1c53bb6b;
const EBML_ID_SEEK_HEAD = 0x114d9b74;
const EBML_ID_CHAPTERS = 0x1043a770;
const EBML_ID_ATTACHMENTS = 0x1941a469;
const EBML_ID_TAGS = 0x1254c367;

/** Các phần tử cấp Segment — dùng để nhận ra Cluster kích thước vô hạn đã kết thúc. */
const WEBM_SEGMENT_LEVEL_IDS = new Set<number>([
  EBML_ID_INFO,
  EBML_ID_TRACKS,
  EBML_ID_CLUSTER,
  EBML_ID_CUES,
  EBML_ID_SEEK_HEAD,
  EBML_ID_CHAPTERS,
  EBML_ID_ATTACHMENTS,
  EBML_ID_TAGS,
]);

const WEBM_ID_TIMECODE = 0xe7;
const WEBM_ID_SIMPLE_BLOCK = 0xa3;
const WEBM_ID_BLOCK_GROUP = 0xa0;
const WEBM_ID_BLOCK = 0xa1;
const WEBM_ID_BLOCK_DURATION = 0x9b;

const WEBM_DEFAULT_TIMECODE_SCALE_NS = 1_000_000; // 1 ms/tick
const WEBM_DEFAULT_TAIL_MS = 20; // độ dài gói Opus điển hình khi chỉ có 1 block
const WEBM_MAX_TAIL_MS = 1_000; // chặn ước lượng đuôi bất thường

interface WebmInfo {
  durationTicks: number | null;
  timecodeScaleNs: number;
}

function parseWebmInfo(
  view: DataView,
  bytes: Uint8Array,
  infoStart: number,
  infoEnd: number
): WebmInfo {
  let offset = infoStart;
  let durationTicks: number | null = null;
  let timecodeScaleNs = WEBM_DEFAULT_TIMECODE_SCALE_NS;

  while (offset < infoEnd) {
    const idInfo = readEbmlId(bytes, offset, infoEnd);
    if (!idInfo) break;
    const sizeInfo = readEbmlSize(bytes, offset + idInfo.length, infoEnd);
    if (!sizeInfo || sizeInfo.value === null) break;
    const bodyOffset = offset + idInfo.length + sizeInfo.length;
    const bodyEnd = bodyOffset + sizeInfo.value;
    if (bodyEnd > infoEnd) break;

    if (idInfo.id === 0x2ad7b1) {
      // TimecodeScale (nanosecond)
      const scale = readBigEndianUint(bytes, bodyOffset, bodyEnd);
      if (scale && scale > 0) timecodeScaleNs = scale;
    } else if (idInfo.id === 0x4489) {
      // Duration (float, đơn vị TimecodeScale)
      durationTicks = readEbmlFloat(view, bytes, bodyOffset, bodyEnd);
    }
    offset = bodyEnd;
  }

  return { durationTicks, timecodeScaleNs };
}

interface WebmBlockTiming {
  firstTs: number | null;
  prevTs: number | null;
  lastTs: number | null;
  lastDurationTicks: number | null;
}

function registerWebmBlock(
  timing: WebmBlockTiming,
  absoluteTicks: number,
  durationTicks: number | null
): void {
  if (!Number.isFinite(absoluteTicks) || absoluteTicks < 0) return;
  if (timing.firstTs === null || absoluteTicks < timing.firstTs) {
    timing.firstTs = absoluteTicks;
  }
  const validDuration =
    durationTicks !== null && durationTicks > 0 ? durationTicks : null;
  if (timing.lastTs === null || absoluteTicks > timing.lastTs) {
    timing.prevTs = timing.lastTs;
    timing.lastTs = absoluteTicks;
    timing.lastDurationTicks = validDuration;
  } else if (absoluteTicks === timing.lastTs && validDuration !== null) {
    timing.lastDurationTicks = validDuration;
  }
}

/** Đọc track number (EBML VINT) + relative timecode (int16 BE) của SimpleBlock/Block. */
function readWebmBlockTimecode(
  bytes: Uint8Array,
  view: DataView,
  blockStart: number,
  blockEnd: number
): number | null {
  const track = readEbmlSize(bytes, blockStart, blockEnd);
  if (!track) return null;
  const timecodeOffset = blockStart + track.length;
  if (timecodeOffset + 2 > blockEnd) return null;
  return view.getInt16(timecodeOffset, false);
}

function recordWebmBlock(
  bytes: Uint8Array,
  view: DataView,
  blockStart: number,
  blockEnd: number,
  clusterTimecode: number,
  durationTicks: number | null,
  timing: WebmBlockTiming
): void {
  const relativeTimecode = readWebmBlockTimecode(
    bytes,
    view,
    blockStart,
    blockEnd
  );
  if (relativeTimecode === null) return;
  registerWebmBlock(
    timing,
    clusterTimecode + relativeTimecode,
    durationTicks
  );
}

/**
 * Quét một Cluster (kích thước rõ hoặc vô hạn) và trả về vị trí byte kết thúc
 * để lớp gọi tiếp tục duyệt các phần tử cấp Segment tiếp theo.
 */
function scanWebmCluster(
  view: DataView,
  bytes: Uint8Array,
  clusterStart: number,
  clusterLimit: number,
  timing: WebmBlockTiming
): number {
  let cursor = clusterStart;
  let clusterTimecode = 0;

  while (cursor < clusterLimit) {
    const idInfo = readEbmlId(bytes, cursor, clusterLimit);
    if (!idInfo) break;
    // Cluster vô hạn (MediaRecorder): kết thúc ngay khi gặp phần tử cấp Segment.
    if (WEBM_SEGMENT_LEVEL_IDS.has(idInfo.id)) break;

    const sizeInfo = readEbmlSize(
      bytes,
      cursor + idInfo.length,
      clusterLimit
    );
    if (!sizeInfo || sizeInfo.value === null) break;
    const bodyStart = cursor + idInfo.length + sizeInfo.length;
    const bodyEnd = bodyStart + sizeInfo.value;
    if (bodyEnd > clusterLimit) break;

    if (idInfo.id === WEBM_ID_TIMECODE) {
      const parsed = readBigEndianUint(bytes, bodyStart, bodyEnd);
      if (parsed !== null) clusterTimecode = parsed;
    } else if (idInfo.id === WEBM_ID_SIMPLE_BLOCK) {
      recordWebmBlock(
        bytes,
        view,
        bodyStart,
        bodyEnd,
        clusterTimecode,
        null,
        timing
      );
    } else if (idInfo.id === WEBM_ID_BLOCK_GROUP) {
      let groupCursor = bodyStart;
      let blockStart: number | null = null;
      let blockEnd: number | null = null;
      let blockDuration: number | null = null;
      while (groupCursor < bodyEnd) {
        const subId = readEbmlId(bytes, groupCursor, bodyEnd);
        if (!subId) break;
        const subSize = readEbmlSize(
          bytes,
          groupCursor + subId.length,
          bodyEnd
        );
        if (!subSize || subSize.value === null) break;
        const subBody = groupCursor + subId.length + subSize.length;
        const subEnd = subBody + subSize.value;
        if (subEnd > bodyEnd) break;
        if (subId.id === WEBM_ID_BLOCK) {
          blockStart = subBody;
          blockEnd = subEnd;
        } else if (subId.id === WEBM_ID_BLOCK_DURATION) {
          blockDuration = readBigEndianUint(bytes, subBody, subEnd);
        }
        groupCursor = subEnd;
      }
      if (blockStart !== null && blockEnd !== null) {
        recordWebmBlock(
          bytes,
          view,
          blockStart,
          blockEnd,
          clusterTimecode,
          blockDuration,
          timing
        );
      }
    }

    cursor = bodyEnd;
  }

  return cursor;
}

function estimateWebmDurationMs(
  timing: WebmBlockTiming,
  timecodeScaleNs: number
): number | null {
  if (
    timing.firstTs === null ||
    timing.lastTs === null ||
    !Number.isFinite(timecodeScaleNs) ||
    timecodeScaleNs <= 0
  ) {
    return null;
  }

  const msPerTick = timecodeScaleNs / 1_000_000;
  const spanTicks = timing.lastTs - timing.firstTs;

  let tailTicks: number;
  if (timing.lastDurationTicks !== null && timing.lastDurationTicks > 0) {
    tailTicks = timing.lastDurationTicks;
  } else if (timing.prevTs !== null && timing.lastTs > timing.prevTs) {
    // Khoảng cách 2 block cuối xấp xỉ độ dài gói audio cuối (thường 20ms với Opus).
    tailTicks = timing.lastTs - timing.prevTs;
  } else {
    tailTicks = WEBM_DEFAULT_TAIL_MS / msPerTick;
  }

  const maxTailTicks = WEBM_MAX_TAIL_MS / msPerTick;
  if (!Number.isFinite(tailTicks) || tailTicks <= 0) {
    tailTicks = WEBM_DEFAULT_TAIL_MS / msPerTick;
  } else if (tailTicks > maxTailTicks) {
    tailTicks = maxTailTicks;
  }

  return toPositiveMs((spanTicks + tailTicks) * msPerTick);
}

export function parseWebmDurationMs(bytes: Uint8Array): number | null {
  if (bytes.length < 12) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let timecodeScaleNs = WEBM_DEFAULT_TIMECODE_SCALE_NS;
  const timing: WebmBlockTiming = {
    firstTs: null,
    prevTs: null,
    lastTs: null,
    lastDurationTicks: null,
  };

  let offset = 0;
  while (offset + 2 <= bytes.length) {
    const idInfo = readEbmlId(bytes, offset, bytes.length);
    if (!idInfo) break;
    const sizeInfo = readEbmlSize(bytes, offset + idInfo.length, bytes.length);
    if (!sizeInfo) break;
    const bodyOffset = offset + idInfo.length + sizeInfo.length;

    if (idInfo.id === EBML_ID_SEGMENT) {
      const segmentEnd =
        sizeInfo.value === null
          ? bytes.length
          : Math.min(bytes.length, bodyOffset + sizeInfo.value);
      let inner = bodyOffset;
      while (inner < segmentEnd) {
        const childId = readEbmlId(bytes, inner, segmentEnd);
        if (!childId) break;
        const childSize = readEbmlSize(
          bytes,
          inner + childId.length,
          segmentEnd
        );
        if (!childSize) break;
        const childBody = inner + childId.length + childSize.length;

        if (childId.id === EBML_ID_INFO) {
          const infoEnd =
            childSize.value === null
              ? segmentEnd
              : Math.min(segmentEnd, childBody + childSize.value);
          const info = parseWebmInfo(view, bytes, childBody, infoEnd);
          timecodeScaleNs = info.timecodeScaleNs;
          if (
            info.durationTicks !== null &&
            Number.isFinite(info.durationTicks) &&
            info.durationTicks > 0
          ) {
            return toPositiveMs(
              (info.durationTicks * info.timecodeScaleNs) / 1_000_000
            );
          }
        } else if (childId.id === EBML_ID_CLUSTER) {
          if (childSize.value === null) {
            // Cluster vô hạn: scanner dừng ở phần tử cấp Segment kế tiếp.
            inner = scanWebmCluster(
              view,
              bytes,
              childBody,
              segmentEnd,
              timing
            );
          } else {
            const clusterEnd = Math.min(
              segmentEnd,
              childBody + childSize.value
            );
            scanWebmCluster(view, bytes, childBody, clusterEnd, timing);
            inner = clusterEnd;
          }
          continue;
        }

        // Container không rõ kích thước khác không thể bỏ qua an toàn
        if (childSize.value === null) break;
        inner = childBody + childSize.value;
      }
      break;
    }

    if (sizeInfo.value === null) break;
    offset = bodyOffset + sizeInfo.value;
  }

  return estimateWebmDurationMs(timing, timecodeScaleNs);
}
