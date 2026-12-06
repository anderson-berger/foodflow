// Orçamento de tamanho da loja (spec 003, seção 9).
// Uso: node tools/perf/size.ts <pasta do build>
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export interface Manifest {
  [key: string]: {
    file: string;
    isEntry?: boolean;
    imports?: string[];
    dynamicImports?: string[];
  };
}

export interface Budget {
  loja: {
    firstLoadJsGzipBytes: { baseline: number; max: number };
    fonts: {
      /** Ids de `FONTS` (@foodflow/contracts). O node não importa o contracts; size.test.ts confere. */
      ids: string[];
      body: string;
      maxFilesPerStore: number;
      maxBytesPerStore: number;
    } | null;
  };
}

export interface SizeReport {
  firstLoadJsGzipBytes: number;
  firstLoadFiles: { file: string; gzipBytes: number }[];
  fonts: { file: string; bytes: number }[];
}

const ROUTE_KEY = 'src/pages/StorePage.vue';
const MANIFEST = '.vite/manifest.json';
const BUDGET_FILE = 'tools/perf/budget.json';

/** Os arquivos .js da primeira carga de `/`, sem repetição, na ordem em que foram achados. */
export function firstLoadFiles(manifest: Manifest, routeKey: string): string[] {
  const route = Object.keys(manifest).find((key) => key === routeKey || key.endsWith(routeKey));
  if (route === undefined) throw new Error(`Chave da rota não achada no manifesto: ${routeKey}`);
  const entry = Object.keys(manifest).find((key) => manifest[key]?.isEntry === true);
  if (entry === undefined) throw new Error('Entrada (isEntry) não achada no manifesto');

  const files = new Set<string>();
  const seen = new Set<string>();
  const visit = (key: string): void => {
    if (seen.has(key)) return;
    seen.add(key);
    const item = manifest[key];
    if (item === undefined) throw new Error(`Import fora do manifesto: ${key}`);
    if (item.file.endsWith('.js')) files.add(item.file);
    // Só imports estáticos: os dinâmicos são de outras rotas.
    for (const imported of item.imports ?? []) visit(imported);
  };
  visit(entry);
  visit(route);
  return [...files];
}

export function measure(distDir: string): SizeReport {
  const manifest = JSON.parse(readFileSync(join(distDir, MANIFEST), 'utf8')) as Manifest;
  const files = firstLoadFiles(manifest, ROUTE_KEY).map((file) => ({
    file,
    gzipBytes: gzipSync(readFileSync(join(distDir, file)), { level: 9 }).length,
  }));
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      return entry.isDirectory() ? walk(path) : [path];
    });
  const fonts = walk(distDir)
    .filter((path) => path.endsWith('.woff2'))
    .map((path) => ({
      file: relative(distDir, path).split(sep).join('/'),
      bytes: readFileSync(path).length,
    }))
    .sort((a, b) => a.file.localeCompare(b.file));
  return {
    firstLoadJsGzipBytes: files.reduce((sum, item) => sum + item.gzipBytes, 0),
    firstLoadFiles: files,
    fonts,
  };
}

type FontsBudget = NonNullable<Budget['loja']['fonts']>;

/** Fonte de cada .woff2 do build: `<id>-latin-wght-normal[-<hash>].woff2`. */
function fontId(file: string, ids: string[]): string | undefined {
  const name = file.split('/').pop() ?? file;
  return ids.find((id) => new RegExp(`^${id}-latin-wght-normal(-[\\w-]+)?\\.woff2$`).test(name));
}

/** O que uma loja baixa: o arquivo da fonte do tema mais o da `body`, para cada fonte. */
export function fontPairs(
  fonts: SizeReport['fonts'],
  budget: FontsBudget,
): { id: string; bytes: number }[] {
  const body = fonts.find((font) => fontId(font.file, [budget.body]) !== undefined);
  return fonts
    .map((font) => ({ id: fontId(font.file, budget.ids), bytes: font.bytes }))
    .filter((font): font is { id: string; bytes: number } => font.id !== undefined)
    .filter((font) => font.id !== budget.body)
    .map((font) => ({ id: font.id, bytes: font.bytes + (body?.bytes ?? 0) }));
}

function checkFonts(fonts: SizeReport['fonts'], budget: FontsBudget): string[] {
  const errors: string[] = [];
  for (const font of fonts) {
    if (fontId(font.file, budget.ids) === undefined) {
      errors.push(
        `Fonte fora do padrão: ${font.file}. Só <id>-latin-wght-normal*.woff2 das fontes da lista (Roboto e Material Icons não entram na loja).`,
      );
    }
  }
  if (!fonts.some((font) => fontId(font.file, [budget.body]) !== undefined)) {
    errors.push(`Fonte do corpo (${budget.body}) não está no build.`);
    return errors;
  }
  if (budget.maxFilesPerStore < 2) {
    errors.push(
      `Fontes: maxFilesPerStore ${budget.maxFilesPerStore} não comporta a fonte do tema e a do corpo.`,
    );
  }
  for (const { id, bytes } of fontPairs(fonts, budget)) {
    if (bytes > budget.maxBytesPerStore) {
      errors.push(
        `Fonte ${id} com ${budget.body}: ${bytes} bytes, acima do limite de ${budget.maxBytesPerStore}. Edite ${BUDGET_FILE} só com decisão no PR.`,
      );
    }
  }
  return errors;
}

/** Mensagens de erro; vazio quando passa. */
export function check(report: SizeReport, budget: Budget['loja']): string[] {
  const errors: string[] = [];
  const { max } = budget.firstLoadJsGzipBytes;
  if (report.firstLoadJsGzipBytes > max) {
    errors.push(
      `JS da primeira carga da loja: ${report.firstLoadJsGzipBytes} bytes gzip, acima do limite de ${max}. ` +
        `Se o aumento for intencional, edite ${BUDGET_FILE} e justifique no PR.`,
    );
  }
  if (budget.fonts !== null) errors.push(...checkFonts(report.fonts, budget.fonts));
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const distDir = process.argv[2];
  if (distDir === undefined) throw new Error('Informe a pasta do build');
  const budget = (JSON.parse(readFileSync(BUDGET_FILE, 'utf8')) as Budget).loja;
  const report = measure(distDir);
  const out = process.stdout;
  out.write('JS da primeira carga de / (gzip)\n');
  for (const { file, gzipBytes } of report.firstLoadFiles) out.write(`  ${gzipBytes}  ${file}\n`);
  out.write(
    `Total: ${report.firstLoadJsGzipBytes} bytes (linha de base ${budget.firstLoadJsGzipBytes.baseline}, limite ${budget.firstLoadJsGzipBytes.max})\n`,
  );
  out.write(`Fontes (${budget.fonts === null ? 'só relatório' : 'com limite'})\n`);
  for (const { file, bytes } of report.fonts) out.write(`  ${bytes}  ${file}\n`);
  if (budget.fonts !== null) {
    out.write(
      `Por loja (fonte do tema + ${budget.fonts.body}, limite ${budget.fonts.maxBytesPerStore})\n`,
    );
    for (const { id, bytes } of fontPairs(report.fonts, budget.fonts))
      out.write(`  ${bytes}  ${id}\n`);
  }
  const errors = check(report, budget);
  for (const error of errors) process.stderr.write(`${error}\n`);
  if (errors.length > 0) process.exitCode = 1;
}
