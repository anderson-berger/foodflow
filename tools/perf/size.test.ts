import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { check, firstLoadFiles, measure, type Manifest, type SizeReport } from './size.js';

const fixture = fileURLToPath(new URL('./fixtures/build', import.meta.url));
const manifest = JSON.parse(readFileSync(join(fixture, '.vite/manifest.json'), 'utf8')) as Manifest;
const ROUTE = 'src/pages/StorePage.vue';

describe('firstLoadFiles', () => {
  it('traz entrada, rota e imports estáticos, cada um uma vez', () => {
    const files = firstLoadFiles(manifest, ROUTE);
    expect([...files].sort()).toEqual(
      [
        'assets/a.js',
        'assets/b.js',
        'assets/index.js',
        'assets/shared.js',
        'assets/store.js',
      ].sort(),
    );
    expect(new Set(files).size).toBe(files.length);
  });

  it('não traz o chunk de outra rota', () => {
    expect(firstLoadFiles(manifest, ROUTE)).not.toContain('assets/other.js');
  });

  it('acha a rota por chave com prefixo', () => {
    const prefixed: Manifest = { ...manifest, [`apps/loja/${ROUTE}`]: manifest[ROUTE]! };
    delete prefixed[ROUTE];
    expect(firstLoadFiles(prefixed, ROUTE)).toContain('assets/store.js');
  });

  it('erra dizendo a chave procurada quando a rota não existe', () => {
    expect(() => firstLoadFiles(manifest, 'src/pages/Nada.vue')).toThrow(/src\/pages\/Nada\.vue/);
  });
});

describe('measure', () => {
  const report = measure(fixture);

  it('soma o gzip de cada arquivo da primeira carga', () => {
    const expected = report.firstLoadFiles.map(
      ({ file }) => gzipSync(readFileSync(join(fixture, file)), { level: 9 }).length,
    );
    expect(report.firstLoadFiles).toHaveLength(5);
    expect(report.firstLoadJsGzipBytes).toBe(expected.reduce((a, b) => a + b, 0));
  });

  it('lista as fontes woff2', () => {
    expect(report.fonts).toEqual([{ file: 'assets/font.woff2', bytes: 19 }]);
  });
});

describe('check', () => {
  const budget = {
    firstLoadJsGzipBytes: { baseline: 80, max: 100 },
    fonts: null,
  };
  const report = (total: number): SizeReport => ({
    firstLoadJsGzipBytes: total,
    firstLoadFiles: [],
    fonts: [],
  });

  it('passa no limite e reprova um byte acima', () => {
    expect(check(report(100), budget)).toEqual([]);
    const errors = check(report(101), budget);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/101/);
    expect(errors[0]).toMatch(/100/);
    expect(errors[0]).toMatch(/tools\/perf\/budget\.json/);
  });

  it('só relata as fontes quando fonts é null', () => {
    const withFonts = { ...report(10), fonts: [{ file: 'a.woff2', bytes: 9_999_999 }] };
    expect(check(withFonts, budget)).toEqual([]);
  });

  it('confere as fontes quando há limite', () => {
    const withLimit = { ...budget, fonts: { maxFiles: 1, maxBytes: 10 } };
    const fonts = [
      { file: 'a.woff2', bytes: 8 },
      { file: 'b.woff2', bytes: 8 },
    ];
    expect(check({ ...report(10), fonts }, withLimit)).toHaveLength(2);
  });
});
