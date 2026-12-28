/**
 * Bộ dựng file WebM mô phỏng MediaRecorder (EBML) dùng chung cho các unit/integration test.
 * Hỗ trợ Segment/Cluster kích thước rõ hoặc vô hạn (`0xff`), `BlockGroup/BlockDuration`,
 * và trường hợp thiếu `Info/Duration` để kiểm thử bộ quét Cluster.
 */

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

function uintBytes(value: number, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let remaining = value;
  for (let i = length - 1; i >= 0; i -= 1) {
    out[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  return out;
}

function float64(value: number): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setFloat64(0, value, false);
  return out;
}

function ebmlSize(value: number): Uint8Array {
  for (let length = 1; length <= 4; length += 1) {
    const max = 2 ** (7 * length) - 1;
    if (value < max) {
      const out = new Uint8Array(length);
      let remaining = value;
      for (let i = length - 1; i >= 0; i -= 1) {
        out[i] = remaining & 0xff;
        remaining = Math.floor(remaining / 256);
      }
      out[0] |= 1 << (8 - length);
      return out;
    }
  }
  throw new Error("EBML size quá lớn cho test");
}

function ebmlElement(id: readonly number[], body: Uint8Array): Uint8Array {
  return concatBytes(new Uint8Array(id), ebmlSize(body.length), body);
}

const EBML_HEADER_ID = [0x1a, 0x45, 0xdf, 0xa3] as const;
const SEGMENT_ID = [0x18, 0x53, 0x80, 0x67] as const;
const INFO_ID = [0x15, 0x49, 0xa9, 0x66] as const;
const TIMECODE_SCALE_ID = [0x2a, 0xd7, 0xb1] as const;
const DURATION_ID = [0x44, 0x89] as const;
const CLUSTER_ID = [0x1f, 0x43, 0xb6, 0x75] as const;
const TIMECODE_ID = [0xe7] as const;
const SIMPLE_BLOCK_ID = [0xa3] as const;
const BLOCK_GROUP_ID = [0xa0] as const;
const BLOCK_ID = [0xa1] as const;
const BLOCK_DURATION_ID = [0x9b] as const;
const CUES_ID = [0x1c, 0x53, 0xbb, 0x6b] as const;

export interface WebmTestBlock {
  relativeTimecode: number;
  /** Nếu có: bọc trong BlockGroup kèm BlockDuration (đơn vị TimecodeScale) */
  durationTicks?: number;
}

export interface WebmTestCluster {
  timecode: number;
  unknownSize?: boolean;
  blocks: WebmTestBlock[];
}

export interface WebmFixtureOptions {
  durationSeconds?: number;
  unknownSizeSegment?: boolean;
  includeTimecodeScale?: boolean;
  clusters?: WebmTestCluster[];
  trailingCues?: boolean;
}

function webmBlockElement(block: WebmTestBlock): Uint8Array {
  // track number 1 (VINT 0x81) + relative timecode int16 BE + flags + 8 byte payload
  const blockBody = new Uint8Array(4 + 8);
  blockBody[0] = 0x81;
  new DataView(blockBody.buffer).setInt16(1, block.relativeTimecode, false);
  blockBody[3] = 0x00;
  blockBody.fill(0xaa, 4);

  if (block.durationTicks === undefined) {
    return ebmlElement(SIMPLE_BLOCK_ID, blockBody);
  }
  return ebmlElement(
    BLOCK_GROUP_ID,
    concatBytes(
      ebmlElement(BLOCK_ID, blockBody),
      ebmlElement(BLOCK_DURATION_ID, uintBytes(block.durationTicks, 4))
    )
  );
}

export function buildWebm(options: WebmFixtureOptions): Uint8Array {
  const header = ebmlElement(EBML_HEADER_ID, new Uint8Array(0));
  const infoChildren: Uint8Array[] = [];
  if (options.includeTimecodeScale !== false) {
    infoChildren.push(
      ebmlElement(TIMECODE_SCALE_ID, uintBytes(1_000_000, 3))
    );
  }
  if (options.durationSeconds !== undefined) {
    infoChildren.push(
      ebmlElement(DURATION_ID, float64(options.durationSeconds * 1000))
    );
  }
  const info = ebmlElement(INFO_ID, concatBytes(...infoChildren));

  const segmentChildren: Uint8Array[] = [info];
  for (const cluster of options.clusters ?? []) {
    const clusterBody = concatBytes(
      ebmlElement(TIMECODE_ID, uintBytes(cluster.timecode, 4)),
      ...cluster.blocks.map(webmBlockElement)
    );
    segmentChildren.push(
      cluster.unknownSize
        ? concatBytes(new Uint8Array([...CLUSTER_ID, 0xff]), clusterBody)
        : ebmlElement(CLUSTER_ID, clusterBody)
    );
  }
  if (options.trailingCues) {
    segmentChildren.push(ebmlElement(CUES_ID, new Uint8Array(4)));
  }

  const segmentBody = concatBytes(...segmentChildren);
  const segment = options.unknownSizeSegment
    ? concatBytes(new Uint8Array([...SEGMENT_ID, 0xff]), segmentBody)
    : ebmlElement(SEGMENT_ID, segmentBody);
  return concatBytes(header, segment);
}

/** Tạo danh sách block Opus cách nhau 20 ms (mỗi block tương ứng một gói 20 ms). */
export function webmBlocks(count: number): WebmTestBlock[] {
  return Array.from({ length: count }, (_, index) => ({
    relativeTimecode: index * 20,
  }));
}
