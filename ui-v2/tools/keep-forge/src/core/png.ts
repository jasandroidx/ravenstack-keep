import { crc32 } from "../vendor/zip";

/**
 * PNG encode/decode with no Node builtins, so the browser and the CLI share it.
 * Encoding writes 8-bit RGBA with filter 0. Decoding accepts non-interlaced
 * 8-bit grayscale, RGB, indexed, and RGBA.
 */

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out[4] = type.charCodeAt(0);
  out[5] = type.charCodeAt(1);
  out[6] = type.charCodeAt(2);
  out[7] = type.charCodeAt(3);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function encodePng(rgba: Uint8ClampedArray, width: number, height: number): Promise<Uint8Array> {
  if (rgba.length !== width * height * 4) {
    throw new Error(`PNG buffer is ${rgba.length} bytes, expected ${width * height * 4} for ${width}×${height}`);
  }
  const stride = width * 4 + 1;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * stride + 1);
  }
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = await deflate(raw);
  const parts = [new Uint8Array(SIGNATURE), chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array())];
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const pa = Math.abs(estimate - left);
  const pb = Math.abs(estimate - up);
  const pc = Math.abs(estimate - upLeft);
  if (pa <= pb && pa <= pc) return left;
  if (pb <= pc) return up;
  return upLeft;
}

function unfilter(raw: Uint8Array, width: number, height: number, bpp: number): Uint8Array {
  const stride = width * bpp;
  if (raw.length < height * (stride + 1)) throw new Error("PNG image data is shorter than its header");
  const out = new Uint8Array(height * stride);
  let src = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[src] ?? 0;
    src += 1;
    const rowStart = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[src + x] ?? 0;
      const left = x >= bpp ? out[rowStart + x - bpp]! : 0;
      const up = y > 0 ? out[rowStart - stride + x]! : 0;
      const upLeft = y > 0 && x >= bpp ? out[rowStart - stride + x - bpp]! : 0;
      let decoded = value;
      if (filter === 1) decoded = (value + left) & 255;
      else if (filter === 2) decoded = (value + up) & 255;
      else if (filter === 3) decoded = (value + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) decoded = (value + paeth(left, up, upLeft)) & 255;
      else if (filter !== 0) throw new Error(`PNG row uses filter ${filter}, which Keep Forge does not read`);
      out[rowStart + x] = decoded;
    }
    src += stride;
  }
  return out;
}

function toRgba(pixels: Uint8Array, width: number, height: number, colorType: number, palette: Uint8Array | null, transparency: Uint8Array | null): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  const count = width * height;
  if (colorType === 6) {
    rgba.set(pixels.subarray(0, count * 4));
    return rgba;
  }
  if (colorType === 2) {
    for (let i = 0; i < count; i += 1) {
      rgba[i * 4] = pixels[i * 3] ?? 0;
      rgba[i * 4 + 1] = pixels[i * 3 + 1] ?? 0;
      rgba[i * 4 + 2] = pixels[i * 3 + 2] ?? 0;
      rgba[i * 4 + 3] = 255;
    }
    return rgba;
  }
  if (colorType === 0) {
    for (let i = 0; i < count; i += 1) {
      const value = pixels[i] ?? 0;
      rgba[i * 4] = value;
      rgba[i * 4 + 1] = value;
      rgba[i * 4 + 2] = value;
      rgba[i * 4 + 3] = transparency && transparency[0] === value ? 0 : 255;
    }
    return rgba;
  }
  if (colorType === 4) {
    for (let i = 0; i < count; i += 1) {
      const value = pixels[i * 2] ?? 0;
      rgba[i * 4] = value;
      rgba[i * 4 + 1] = value;
      rgba[i * 4 + 2] = value;
      rgba[i * 4 + 3] = pixels[i * 2 + 1] ?? 255;
    }
    return rgba;
  }
  if (colorType === 3) {
    if (!palette) throw new Error("indexed PNG is missing its palette");
    for (let i = 0; i < count; i += 1) {
      const index = pixels[i] ?? 0;
      rgba[i * 4] = palette[index * 3] ?? 0;
      rgba[i * 4 + 1] = palette[index * 3 + 1] ?? 0;
      rgba[i * 4 + 2] = palette[index * 3 + 2] ?? 0;
      rgba[i * 4 + 3] = transparency && index < transparency.length ? transparency[index]! : 255;
    }
    return rgba;
  }
  throw new Error(`PNG color type ${colorType} is not supported`);
}

export async function decodePng(bytes: Uint8Array): Promise<{ width: number; height: number; rgba: Uint8ClampedArray }> {
  for (let i = 0; i < SIGNATURE.length; i += 1) {
    if (bytes[i] !== SIGNATURE[i]) throw new Error("file is not a PNG");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  let bitDepth = 8;
  const idat: Uint8Array[] = [];
  let palette: Uint8Array | null = null;
  let transparency: Uint8Array | null = null;
  while (at + 8 <= bytes.length) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(bytes[at + 4]!, bytes[at + 5]!, bytes[at + 6]!, bytes[at + 7]!);
    const data = bytes.subarray(at + 8, at + 8 + length);
    at += 12 + length;
    if (type === "IHDR") {
      width = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0);
      height = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(4);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? 6;
      if (data[12] !== 0) throw new Error("interlaced PNGs are not supported — re-export the sheet without interlacing");
      if (bitDepth !== 8) throw new Error(`PNG bit depth ${bitDepth} is not supported; Keep Forge reads 8-bit sheets`);
    } else if (type === "IDAT") idat.push(data);
    else if (type === "PLTE") palette = data;
    else if (type === "tRNS") transparency = data;
    else if (type === "IEND") break;
  }
  if (width < 1 || height < 1) throw new Error("PNG header did not include a size");
  const compressed = new Uint8Array(idat.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of idat) {
    compressed.set(part, offset);
    offset += part.length;
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
  const raw = unfilter(await inflate(compressed), width, height, bpp);
  return { width, height, rgba: toRgba(raw, width, height, colorType, palette, transparency) };
}
