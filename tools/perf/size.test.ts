import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { FONTS } from '@foodflow/contracts';
import {
  check,
  firstLoadFiles,
  measure,
  type Budget,
  type Manifest,
  type SizeReport,
} from './size.js';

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

  describe('com o limite de fontes', () => {
    const withLimit = {
      ...budget,
      fonts: {
        ids: ['dm-sans', 'fraunces', 'outfit'],
        body: 'dm-sans',
        maxFilesPerStore: 2,
        maxBytesPerStore: 100,
      },
    };
    const font = (name: string, bytes: number) => ({
      file: `assets/${name}-latin-wght-normal-Ab1_c.woff2`,
      bytes,
    });

    it('passa com a body e duas fontes dentro do limite', () => {
      const fonts = [font('dm-sans', 40), font('fraunces', 50), font('outfit', 30)];
      expect(check({ ...report(10), fonts }, withLimit)).toEqual([]);
    });

    it('erra com a fonte e a soma quando uma passa do limite', () => {
      const fonts = [font('dm-sans', 40), font('fraunces', 61), font('outfit', 30)];
      const errors = check({ ...report(10), fonts }, withLimit);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toMatch(/fraunces/);
      expect(errors[0]).toMatch(/101/);
    });

    it('erra com o nome do arquivo que não é uma fonte da lista', () => {
      const fonts = [
        font('dm-sans', 40),
        { file: 'assets/roboto-latin-400-normal.woff2', bytes: 5 },
      ];
      const errors = check({ ...report(10), fonts }, withLimit);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toMatch(/roboto-latin-400-normal\.woff2/);
    });

    it('erra quando falta a body', () => {
      const errors = check({ ...report(10), fonts: [font('fraunces', 50)] }, withLimit);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toMatch(/dm-sans/);
    });
  });

  it('o budget.json lista os mesmos ids de FONTS', () => {
    const file = fileURLToPath(new URL('./budget.json', import.meta.url));
    const { loja } = JSON.parse(readFileSync(file, 'utf8')) as Budget;
    expect(loja.fonts?.ids).toEqual(FONTS.map((item) => item.id));
    expect(loja.fonts?.body).toBe('dm-sans');
  });
});
