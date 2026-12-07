// O script inline do index.html, que pré-carrega a capa (spec 003, seção 9; loja/desempenho-capa: D3).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const html = readFileSync(join(import.meta.dirname, '../../index.html'), 'utf8');
const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';

/** Roda o script com o fetch dado e espera as promessas dele terminarem. */
async function run(fetchImpl: () => Promise<unknown>) {
  vi.stubGlobal('fetch', fetchImpl);
  // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call -- roda o script inline do index.html, como o navegador
  new Function(script)();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

const reply = (status: number, body: unknown) => () =>
  Promise.resolve({ ok: status === 200, status, json: () => Promise.resolve(body) });

const links = () => document.head.querySelectorAll('link[rel="preload"]');

describe('script inline da capa', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('existe no index.html', () => {
    expect(script).toContain('coverUrl');
  });

  it('com capa: preload da imagem com prioridade alta', async () => {
    await run(reply(200, { appearance: { coverUrl: '/img/t/x/cover.webp' } }));
    expect(links()).toHaveLength(1);
    const link = links()[0]!;
    expect(link.getAttribute('as')).toBe('image');
    expect(link.getAttribute('href')).toBe('/img/t/x/cover.webp');
    expect(link.getAttribute('fetchpriority')).toBe('high');
  });

  it('pede a loja pelo host, como o api-client', async () => {
    const fetchSpy = vi.fn(reply(200, {}));
    await run(fetchSpy);
    expect(fetchSpy).toHaveBeenCalledWith('/api/public/stores/by-host/forno-alto.loja.localhost');
  });

  it('sem capa: nada', async () => {
    await run(reply(200, { appearance: { coverUrl: null } }));
    expect(links()).toHaveLength(0);
  });

  it('404: nada e sem erro', async () => {
    await run(reply(404, { error: 'x' }));
    expect(links()).toHaveLength(0);
  });

  it('fetch rejeitado: nada e sem erro', async () => {
    await run(() => Promise.reject(new Error('rede')));
    expect(links()).toHaveLength(0);
  });

  it('fetch que lança: nada e sem erro', async () => {
    await run(() => {
      throw new Error('sem fetch');
    });
    expect(links()).toHaveLength(0);
  });
});
