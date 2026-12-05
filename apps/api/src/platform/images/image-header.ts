// Formato e medidas pelos bytes iniciais (I3). Função pura: não confia em extensão nem em Content-Type.
import type { ImageFormat } from './keys.js';

export interface ImageHeader {
  format: ImageFormat;
  width: number;
  height: number;
}

const ascii = (bytes: Uint8Array, at: number, text: string): boolean =>
  bytes.length >= at + text.length &&
  [...text].every((ch, i) => bytes[at + i] === ch.charCodeAt(0));

/** Lê `size` bytes little-endian em `at`; undefined se passar do buffer. */
function le(bytes: Uint8Array, at: number, size: number): number | undefined {
  if (at + size > bytes.length) return undefined;
  let value = 0;
  for (let i = size - 1; i >= 0; i--) value = value * 256 + (bytes[at + i] ?? 0);
  return value;
}

function be16(bytes: Uint8Array, at: number): number | undefined {
  if (at + 2 > bytes.length) return undefined;
  return (bytes[at] ?? 0) * 256 + (bytes[at + 1] ?? 0);
}

function webp(bytes: Uint8Array): ImageHeader | null {
  if (!ascii(bytes, 0, 'RIFF') || !ascii(bytes, 8, 'WEBP')) return null;
  let width: number | undefined;
  let height: number | undefined;
  if (ascii(bytes, 12, 'VP8 ')) {
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    const w = le(bytes, 26, 2);
    const h = le(bytes, 28, 2);
    if (w === undefined || h === undefined) return null;
    width = w & 0x3fff;
    height = h & 0x3fff;
  } else if (ascii(bytes, 12, 'VP8L')) {
    if (bytes[20] !== 0x2f) return null;
    const bits = le(bytes, 21, 4);
    if (bits === undefined) return null;
    width = (bits & 0x3fff) + 1;
    height = (Math.floor(bits / 0x4000) & 0x3fff) + 1;
  } else if (ascii(bytes, 12, 'VP8X')) {
    const w = le(bytes, 24, 3);
    const h = le(bytes, 27, 3);
    if (w === undefined || h === undefined) return null;
    width = w + 1;
    height = h + 1;
  }
  if (width === undefined || height === undefined) return null;
  return { format: 'webp', width, height };
}

const isSof = (marker: number): boolean =>
  marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

function jpeg(bytes: Uint8Array): ImageHeader | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1] ?? 0;
    // Preenchimento de FF entre segmentos.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (isSof(marker)) {
      const height = be16(bytes, at + 5);
      const width = be16(bytes, at + 7);
      if (height === undefined || width === undefined) return null;
      return { format: 'jpeg', width, height };
    }
    const length = be16(bytes, at + 2);
    if (length === undefined || length < 2) return null;
    at += 2 + length;
  }
  return null;
}

export function readImageHeader(bytes: Uint8Array): ImageHeader | null {
  return webp(bytes) ?? jpeg(bytes);
}
