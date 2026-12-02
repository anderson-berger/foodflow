// O nome do produto não é escrito à mão nos apps: vem de BRAND.name (decisão 82).
// Uso: node tools/lint/brand.ts <pasta> [<pasta>...]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Diferencia maiúsculas: @foodflow/*, foodflow_app e FOODFLOW_* não contam.
const NAME = /FoodFlow/g;
const CHECKED = /\.(vue|ts|js|html)$/;
const SKIPPED = new Set(['node_modules', 'dist', '.quasar', '__tests__']);
const SOURCE = 'packages/contracts/src/brand.ts';

export interface Violation {
  file: string;
  line: number;
}

export const findBrand = (source: string, file: string): Violation[] =>
  source
    .split('\n')
    .flatMap((text, index) => [...text.matchAll(NAME)].map(() => ({ file, line: index + 1 })));

export function checkBrand(dir: string): Violation[] {
  const walk = (current: string): string[] =>
    readdirSync(current, { withFileTypes: true }).flatMap((entry) => {
      if (SKIPPED.has(entry.name)) return [];
      const path = join(current, entry.name);
      return entry.isDirectory() ? walk(path) : [path];
    });
  if (!statSync(dir).isDirectory()) return [];
  return walk(dir).flatMap((path) => {
    const file = relative(dir, path).split(sep).join('/');
    if (!CHECKED.test(file)) return [];
    return findBrand(readFileSync(path, 'utf8'), file);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dirs = process.argv.slice(2);
  if (dirs.length === 0) throw new Error('Informe ao menos uma pasta');
  for (const dir of dirs) {
    for (const { file, line } of checkBrand(dir)) {
      process.stderr.write(
        `${dir}/${file}:${line}  nome do produto escrito à mão: use BRAND.name (${SOURCE})\n`,
      );
      process.exitCode = 1;
    }
  }
}
