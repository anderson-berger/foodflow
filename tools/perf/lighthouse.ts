// Lighthouse local da loja (decisão 126; spec 003, seção 9).
// Uso: node tools/perf/lighthouse.ts [url]
// Não sobe servidor: mede o build servido pelo e2e/serve.ts, com a API no ar
// (passo a passo em docs/guides/demo-montador.md, "Medir o Lighthouse").
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';

const DEFAULT_URL = 'http://forno-alto.loja.localhost:9002/';

/** Os limites do aceite (spec 003, 9). */
export const LIMITS = { performance: 85, lcpMs: 2500, cls: 0.1 };

export interface Result {
  performance: number;
  lcpMs: number;
  cls: number;
}

/** Devolve o que passou do limite, em texto; vazio se tudo passou. */
export function failures({ performance, lcpMs, cls }: Result): string[] {
  const failed: string[] = [];
  if (performance < LIMITS.performance) {
    failed.push(`Performance ${performance} < ${LIMITS.performance}`);
  }
  if (lcpMs > LIMITS.lcpMs) failed.push(`LCP ${Math.round(lcpMs)} ms > ${LIMITS.lcpMs} ms`);
  if (cls > LIMITS.cls) failed.push(`CLS ${cls.toFixed(3)} > ${LIMITS.cls}`);
  return failed;
}

async function measure(url: string): Promise<Result> {
  // O Chromium do Playwright: o mesmo que o e2e usa, sem depender de um Chrome instalado.
  const chrome = await launch({
    chromePath: chromium.executablePath(),
    chromeFlags: ['--headless=new', '--no-sandbox'],
  });
  try {
    // Sem opções de perfil: o padrão do Lighthouse é celular, CPU 4x e rede lenta simulada.
    const run = await lighthouse(url, {
      port: chrome.port,
      output: 'json',
      onlyCategories: ['performance'],
      logLevel: 'error',
    });
    if (!run) throw new Error('O Lighthouse não devolveu resultado');
    const { categories, audits } = run.lhr;
    return {
      performance: Math.round((categories.performance?.score ?? 0) * 100),
      lcpMs: audits['largest-contentful-paint']?.numericValue ?? Number.POSITIVE_INFINITY,
      cls: audits['cumulative-layout-shift']?.numericValue ?? Number.POSITIVE_INFINITY,
    };
  } finally {
    chrome.kill();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.argv[2] ?? DEFAULT_URL;
  const result = await measure(url);
  process.stdout.write(
    [
      `Lighthouse (celular, CPU 4x, rede lenta simulada): ${url}`,
      `  Performance  ${result.performance}  (mínimo ${LIMITS.performance})`,
      `  LCP          ${Math.round(result.lcpMs)} ms  (máximo ${LIMITS.lcpMs} ms)`,
      `  CLS          ${result.cls.toFixed(3)}  (máximo ${LIMITS.cls})`,
      '',
    ].join('\n'),
  );
  const failed = failures(result);
  for (const message of failed) process.stderr.write(`Reprovado: ${message}\n`);
  if (failed.length > 0) process.exitCode = 1;
}
