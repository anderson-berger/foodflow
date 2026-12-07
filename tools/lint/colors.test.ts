import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkColors, checkLegacyTokens, findColors, findLegacyTokens } from './colors.js';

const TOKENS_FILE = 'src/css/tokens.css';
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

describe('cor literal', () => {
  it.each([
    'color: #fff;',
    'color: #FFFF;',
    'border: 1px solid #b23a1e;',
    'background: #b23a1eff;',
    'color: rgb(0, 0, 0);',
    'color: RGBA(0 0 0 / 50%);',
    'color: hsl(10 20% 30%);',
    'color: hsla(10, 20%, 30%, 1);',
    'color: oklch(0.5 0.1 20);',
    `<div style="color: #000">`,
  ])('é encontrada em %s', (line) => {
    expect(findColors(line, 'x.vue')).toHaveLength(1);
  });

  it.each([
    'color: var(--ff-color-text);',
    '<template #action>',
    '<template #default="{ item }">',
    '<a href="#contato">',
    'caf&#233;',
    'pedido #12',
    'const rgbValues = toRgb(value);',
  ])('não aparece em %s', (line) => {
    expect(findColors(line, 'x.vue')).toEqual([]);
  });

  it('informa arquivo e linha', () => {
    expect(findColors('a {\n  color: #fff;\n}', 'src/x.css')).toEqual([
      { file: 'src/x.css', line: 2, color: '#fff' },
    ]);
  });
});

describe('nome antigo de token', () => {
  it('é encontrado, com arquivo e linha', () => {
    expect(findLegacyTokens('a {\n  color: var(--ff-color-text);\n}', 'src/x.css')).toEqual([
      { file: 'src/x.css', line: 2, color: '--ff-color-text' },
    ]);
  });

  it.each(['color: var(--ff-ink);', '--ff-crust: #f2d9a8;', '/* o --ff-primary vem do tema */'])(
    'não aparece em %s',
    (line) => {
      expect(findLegacyTokens(line, 'x.css')).toEqual([]);
    },
  );

  it('vale também no arquivo de tokens', () => {
    const app = mkdtempSync(join(tmpdir(), 'legado-'));
    try {
      mkdirSync(join(app, 'src/css'), { recursive: true });
      writeFileSync(join(app, TOKENS_FILE), ':root { --ff-color-x: var(--ff-ink); }');
      expect(checkLegacyTokens(app).map((v) => v.file)).toEqual([TOKENS_FILE]);
    } finally {
      rmSync(app, { recursive: true, force: true });
    }
  });
});

describe('numa pasta de app', () => {
  let app: string;
  const write = (file: string, content: string) => {
    mkdirSync(dirname(join(app, file)), { recursive: true });
    writeFileSync(join(app, file), content);
  };
  beforeAll(() => {
    app = mkdtempSync(join(tmpdir(), 'cores-'));
    write('src/css/tokens.css', ':root { --a: #fff; }');
    write('src/css/app.css', 'a { color: #000; }');
    write('src/pages/Page.vue', '<style>a { color: rgb(0 0 0) }</style>');
    write('index.html', '<meta name="theme-color" content="#123456">');
    write('src/__tests__/x.test.ts', "const color = '#000';");
    write('dist/spa/app.css', 'a { color: #000; }');
    write('.quasar/x.ts', "const color = '#000';");
  });
  afterAll(() => {
    rmSync(app, { recursive: true, force: true });
  });

  it('acusa tudo, menos o arquivo de tokens, os testes e o que é gerado', () => {
    expect(
      checkColors(app)
        .map((v) => v.file)
        .sort(),
    ).toEqual(['index.html', 'src/css/app.css', 'src/pages/Page.vue']);
  });

  it('o comando falha com cor literal e passa na loja', () => {
    const run = (dir: string) =>
      execFileSync(process.execPath, [join(repoRoot, 'tools/lint/colors.ts'), dir], {
        cwd: repoRoot,
        stdio: 'pipe',
      });

    expect(() => run(app)).toThrow(/cor literal/);
    expect(() => run('apps/loja')).not.toThrow();
  });
});
