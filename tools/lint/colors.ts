// Nenhuma cor literal fora do arquivo de tokens (spec 000, 10.7).
// Uso: node tools/lint/colors.ts <pasta do app>
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// #rgb, #rgba, #rrggbb ou #rrggbbaa. O que vem depois impede que um slot como #action
// conte; o & antes é uma entidade HTML (&#233;), e não uma cor.
const HEX = String.raw`(?<!&)#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])`;
const FUNCTIONS = String.raw`\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(`;
const COLOR = new RegExp(`${HEX}|${FUNCTIONS}`, 'gi');

const CHECKED = /\.(vue|ts|js|css|scss|html)$/;
const TOKENS = 'src/css/tokens.css';
// Pastas geradas e os testes, que não vão para o navegador.
const SKIPPED = new Set(['node_modules', 'dist', '.quasar', '__tests__']);

export interface Violation {
  file: string;
  line: number;
  color: string;
}

export const findColors = (source: string, file: string): Violation[] =>
  source
    .split('\n')
    .flatMap((text, index) =>
      [...text.matchAll(COLOR)].map(([color]) => ({ file, line: index + 1, color })),
    );

// O prefixo dos apelidos que saíram na 003c (spec 003, 6.5). O nome novo é `--ff-<nome>` (6.1).
const LEGACY_TOKEN = /--ff-color-[\w-]*/g;

export const findLegacyTokens = (source: string, file: string): Violation[] =>
  source
    .split('\n')
    .flatMap((text, index) =>
      [...text.matchAll(LEGACY_TOKEN)].map(([color]) => ({ file, line: index + 1, color })),
    );

/** Os arquivos checados do app, com o caminho relativo à pasta do app. */
function checkedFiles(appDir: string): { path: string; file: string }[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      if (SKIPPED.has(entry.name)) return [];
      const path = join(dir, entry.name);
      return entry.isDirectory() ? walk(path) : [path];
    });
  return walk(appDir)
    .map((path) => ({ path, file: relative(appDir, path).split(sep).join('/') }))
    .filter(({ file }) => CHECKED.test(file));
}

export function checkColors(appDir: string): Violation[] {
  return checkedFiles(appDir).flatMap(({ path, file }) =>
    file === TOKENS ? [] : findColors(readFileSync(path, 'utf8'), file),
  );
}

/** Ao contrário das cores, o nome antigo também é proibido no arquivo de tokens. */
export function checkLegacyTokens(appDir: string): Violation[] {
  return checkedFiles(appDir).flatMap(({ path, file }) =>
    findLegacyTokens(readFileSync(path, 'utf8'), file),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const appDir = process.argv[2];
  if (appDir === undefined) throw new Error('Informe a pasta do app');
  const violations = checkColors(appDir);
  for (const { file, line, color } of violations) {
    process.stderr.write(`${appDir}/${file}:${line}  cor literal "${color}": use ${TOKENS}\n`);
  }
  const legacy = checkLegacyTokens(appDir);
  for (const { file, line, color } of legacy) {
    process.stderr.write(
      `${appDir}/${file}:${line}  nome antigo de token "${color}": use --ff-<nome> (spec 003, 6.1)\n`,
    );
  }
  if (violations.length > 0 || legacy.length > 0) process.exitCode = 1;
}
