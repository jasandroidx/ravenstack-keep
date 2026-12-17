/**
 * ZIP reader for Workbench sheet exports and ordinary deflated archives.
 *
 * The writer in `vendor/zip.ts` (raven-workbench `src/lib/zip.ts`, the one
 * SpriteTab.exportSheet calls) only stores. This reader accepts that store
 * method and deflate (method 8) so a zip made by the OS still opens.
 */

export type ZipReadEntry = { name: string; bytes: Uint8Array };

const MAX_ENTRY = 32 * 1024 * 1024;
const MAX_TOTAL = 64 * 1024 * 1024;

async function inflateRaw(payload: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("this environment has no DecompressionStream, so a deflated zip entry cannot be read");
  }
  const stream = new Blob([payload as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function findEocd(bytes: Uint8Array, view: DataView): number {
  const min = Math.max(0, bytes.length - 22 - 65535);
  for (let i = bytes.length - 22; i >= min; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) return i;
  }
  return -1;
}

/** Read a zip. Entry names containing `..` or starting with `/` are refused. */
export async function readZip(bytes: Uint8Array): Promise<ZipReadEntry[]> {
  if (bytes.length < 22) throw new Error("file is too small to be a zip");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEocd(bytes, view);
  if (eocd < 0) throw new Error("not a zip: missing the end of the central directory");
  const count = view.getUint16(eocd + 10, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  if (centralOffset >= bytes.length) throw new Error("zip central directory is outside the file");

  const entries: ZipReadEntry[] = [];
  let at = centralOffset;
  let total = 0;
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) {
      throw new Error("zip central directory is truncated");
    }
    const method = view.getUint16(at + 10, true);
    const compSize = view.getUint32(at + 20, true);
    const uncompSize = view.getUint32(at + 24, true);
    const nameLen = view.getUint16(at + 28, true);
    const extraLen = view.getUint16(at + 30, true);
    const commentLen = view.getUint16(at + 32, true);
    const localOffset = view.getUint32(at + 42, true);
    const nameStart = at + 46;
    const name = new TextDecoder().decode(bytes.subarray(nameStart, nameStart + nameLen));
    at = nameStart + nameLen + extraLen + commentLen;
    if (!name || name.endsWith("/")) continue;
    if (name.includes("..") || name.startsWith("/") || name.includes("\\")) {
      throw new Error(`unsafe zip entry name: ${name}`);
    }
    if (uncompSize > MAX_ENTRY) throw new Error(`zip entry ${name} is larger than ${MAX_ENTRY} bytes`);
    if (localOffset + 30 > bytes.length) throw new Error(`zip entry ${name} has a local header outside the file`);
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.length) throw new Error(`zip entry ${name} runs past the end of the file`);
    const compressed = bytes.subarray(dataStart, dataEnd);
    let data: Uint8Array;
    if (method === 0) data = compressed;
    else if (method === 8) data = await inflateRaw(compressed);
    else throw new Error(`zip entry ${name} uses compression method ${method}, which Keep Forge does not read`);
    if (data.length > MAX_ENTRY) throw new Error(`zip entry ${name} inflated past ${MAX_ENTRY} bytes`);
    total += data.length;
    if (total > MAX_TOTAL) throw new Error("zip is larger than Keep Forge will unpack");
    entries.push({ name, bytes: data });
  }
  return entries;
}
