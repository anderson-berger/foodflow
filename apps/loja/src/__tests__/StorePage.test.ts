// A página da loja, montada com o Quasar. Só o fetch é falso: o api-client é o de verdade.
import type { PublicStore } from '@foodflow/contracts';
import { Quasar } from 'quasar';
import { createApp, nextTick, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StorePage from '../pages/StorePage.vue';

const store: PublicStore = {
  storeName: 'Forno Alto',
  units: [
    {
      id: '01a227dd-5ac1-7f50-8e7d-ff8cacfb1150',
      name: 'Aeroporto',
      phone: '11987654321',
      addressLine: 'Rua A, 1',
      isOpen: true,
    },
    {
      id: '01a227dd-5ac1-7f50-8e7d-ff8cacfb1151',
      name: 'Centro',
      phone: null,
      addressLine: null,
      isOpen: false,
    },
  ],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const apiError = (status: number, code: string) =>
  json({ error: { code, message: code }, requestId: 'req-1' }, status);

/** Espera as promessas pendentes (o fetch e a leitura do corpo) e a tela ser redesenhada. */
async function settle() {
  await new Promise((resolve) => setTimeout(resolve));
  await nextTick();
}

let app: App | undefined;

const all = (selector: string, root: ParentNode = document.body) => [
  ...root.querySelectorAll<HTMLElement>(selector),
];
/** O único elemento do seletor; falha se houver nenhum ou mais de um. */
function get(selector: string, root?: ParentNode): HTMLElement {
  const found = all(selector, root);
  expect({ selector, found: found.length }).toEqual({ selector, found: 1 });
  return found[0]!;
}
const text = (element: Element = document.body) => element.textContent.replace(/\s+/g, ' ').trim();

async function openStore(...responses: (() => Promise<Response>)[]) {
  const fetch = vi.fn();
  for (const response of responses) fetch.mockImplementationOnce(response);
  vi.stubGlobal('fetch', fetch);
  const root = document.body.appendChild(document.createElement('div'));
  app = createApp(StorePage).use(Quasar);
  app.mount(root);
  await settle();
  return { fetch };
}

const reply = (response: () => Response) => () => Promise.resolve(response());

// Um componente não registrado só gera aviso: sem isto, o teste passaria sem montá-lo.
let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warnings = vi.spyOn(console, 'warn');
});
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  expect(warnings).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('endereço da loja', () => {
  it('chama a API com o hostname, sem a porta', async () => {
    // O ambiente do teste é http://forno-alto.loja.localhost:9002 (vitest.config.ts).
    expect(location.host).toBe('forno-alto.loja.localhost:9002');

    const { fetch } = await openStore(reply(() => json(store)));

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]![0]).toBe('/api/public/stores/by-host/forno-alto.loja.localhost');
  });
});

describe('loja encontrada', () => {
  it('mostra o nome da loja e cada unidade com o selo certo', async () => {
    await openStore(reply(() => json(store)));

    expect(text(get('h1'))).toBe('Forno Alto');
    const units = all('li');
    expect(units.map((unit) => text(get('h2', unit)))).toEqual(['Aeroporto', 'Centro']);
    expect(text(units[0])).toContain('Aberta agora');
    expect(text(units[0])).not.toContain('Fechada');
    expect(text(units[1])).toContain('Fechada');
    expect(text(units[1])).not.toContain('Aberta agora');
  });

  it('endereço e telefone só aparecem quando existem', async () => {
    await openStore(reply(() => json(store)));
    const [withContact, without] = all('li');

    expect(text(withContact)).toContain('Rua A, 1');
    expect(text(get('a', withContact))).toBe('(11) 98765-4321');
    expect(get('a', withContact).getAttribute('href')).toBe('tel:+5511987654321');
    expect(all('p', without)).toHaveLength(0);
    expect(all('a', without)).toHaveLength(0);
  });

  it('formata telefone fixo', async () => {
    const [unit] = store.units;
    await openStore(reply(() => json({ ...store, units: [{ ...unit!, phone: '1133334444' }] })));

    expect(text(get('li a'))).toBe('(11) 3333-4444');
  });

  it('sem unidades, avisa', async () => {
    await openStore(reply(() => json({ ...store, units: [] })));

    expect(text()).toContain('Nenhuma unidade disponível no momento.');
  });
});

describe('erros', () => {
  it('404 → "Loja não encontrada", sem botão de tentar de novo', async () => {
    await openStore(reply(() => apiError(404, 'not_found')));

    expect(text(get('h1'))).toBe('Loja não encontrada');
    expect(all('button')).toHaveLength(0);
  });

  it.each<[string, () => Promise<Response>]>([
    ['falha de rede', () => Promise.reject(new TypeError('sem rede'))],
    ['erro da API', reply(() => apiError(500, 'internal_error'))],
    ['HTML de um 502', reply(() => new Response('<h1>Bad Gateway</h1>', { status: 502 }))],
  ])('%s → mensagem genérica, e "Tentar de novo" recarrega', async (_name, failure) => {
    const { fetch } = await openStore(
      failure,
      reply(() => json(store)),
    );

    expect(text()).toContain('Não foi possível carregar a loja.');
    expect(text()).not.toContain('Loja não encontrada');

    get('button').click();
    await settle();

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(text(get('h1'))).toBe('Forno Alto');
  });
});
