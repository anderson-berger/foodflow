// H1 a H4 (spec 007, I3): formato e medidas pelos bytes.
import { describe, expect, it } from 'vitest';
import { readImageHeader } from '../image-header.js';
import { fixture } from './helpers.js';

const FIXTURES = ['logo-512.webp', 'lossless-16.webp', 'cover-1600.jpg'];

describe('H1. fixtures reais', () => {
  it.each([
    ['logo-512.webp', { format: 'webp', width: 512, height: 512 }],
    ['lossless-16.webp', { format: 'webp', width: 16, height: 16 }],
    ['cover-1600.jpg', { format: 'jpeg', width: 1600, height: 600 }],
  ])('%s', (name, expected) => {
    expect(readImageHeader(fixture(name))).toEqual(expected);
  });
});

describe('H2. WebP VP8X', () => {
  it('800 × 800, montado à mão', () => {
    const bytes = new Uint8Array(30);
    bytes.set(new TextEncoder().encode('RIFF'), 0);
    bytes.set(new TextEncoder().encode('WEBPVP8X'), 8);
    // largura − 1 e altura − 1, 24 bits little-endian
    bytes.set([799 & 255, 799 >> 8, 0], 24);
    bytes.set([799 & 255, 799 >> 8, 0], 27);
    expect(readImageHeader(bytes)).toEqual({ format: 'webp', width: 800, height: 800 });
  });
});

describe('H3. o que não é WebP nem JPEG', () => {
  it.each([
    ['PNG real', fixture('logo-512.png')],
    ['GIF', new TextEncoder().encode('GIF89a\x01\x00\x01\x00')],
    ['texto', new TextEncoder().encode('isto não é uma imagem, é só um texto qualquer')],
    ['buffer vazio', new Uint8Array(0)],
  ])('%s', (_name, bytes) => {
    expect(readImageHeader(bytes)).toBeNull();
  });

  it.each(FIXTURES)('os 10 primeiros bytes de %s', (name) => {
    expect(readImageHeader(fixture(name).subarray(0, 10))).toBeNull();
  });

  it.each(FIXTURES)('%s cortado em qualquer ponto antes das medidas não lança', (name) => {
    const bytes = fixture(name);
    for (let n = 0; n < 40; n++) expect(() => readImageHeader(bytes.subarray(0, n))).not.toThrow();
  });
});

describe('H4. JPEG com APP1 antes do SOF', () => {
  it('acha as medidas depois do APP1 de 2 KB', () => {
    const jpg = fixture('cover-1600.jpg');
    const app1 = new Uint8Array(2 + 2048);
    app1.set([0xff, 0xe1, 2048 >> 8, 2048 & 255], 0);
    const bytes = new Uint8Array([...jpg.subarray(0, 2), ...app1, ...jpg.subarray(2)]);
    expect(readImageHeader(bytes)).toEqual({ format: 'jpeg', width: 1600, height: 600 });
  });
});
