export interface ZipSummary {
  readonly entries: number;
  readonly uncompressedBytes: number;
  readonly names: readonly string[];
}

const EOCD_SIGNATURE = 0x06054b50;
const ENTRY_SIGNATURE = 0x02014b50;
const EOCD_SEARCH_SPAN = 65_557;
const ZIP64_MARKER = 0xffffffff;

function findEndRecord(view: DataView): number {
  const lowest = Math.max(0, view.byteLength - EOCD_SEARCH_SPAN);
  for (let at = view.byteLength - 22; at >= lowest; at -= 1) {
    if (view.getUint32(at, true) === EOCD_SIGNATURE) {
      return at;
    }
  }
  return -1;
}

function readName(bytes: Uint8Array, start: number, length: number): string {
  return new TextDecoder().decode(bytes.subarray(start, start + length));
}

interface EntryRecord {
  readonly size: number;
  readonly name: string;
  readonly next: number;
}

function readEntry(bytes: Uint8Array, view: DataView, at: number): EntryRecord | null {
  if (at + 46 > bytes.length || view.getUint32(at, true) !== ENTRY_SIGNATURE) {
    return null;
  }
  const size = view.getUint32(at + 24, true);
  const nameLength = view.getUint16(at + 28, true);
  if (size === ZIP64_MARKER) {
    return null;
  }
  const extra = view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  return { size, name: readName(bytes, at + 46, nameLength), next: at + 46 + nameLength + extra };
}

function walkEntries(bytes: Uint8Array, view: DataView, start: number, count: number) {
  const names: string[] = [];
  let total = 0;
  let at = start;
  for (let index = 0; index < count; index += 1) {
    const entry = readEntry(bytes, view, at);
    if (!entry) {
      return null;
    }
    total += entry.size;
    names.push(entry.name);
    at = entry.next;
  }
  return { entries: count, uncompressedBytes: total, names };
}

export function inspectZip(bytes: Uint8Array): ZipSummary | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = findEndRecord(view);
  if (end < 0) {
    return null;
  }
  return walkEntries(bytes, view, view.getUint32(end + 16, true), view.getUint16(end + 10, true));
}
