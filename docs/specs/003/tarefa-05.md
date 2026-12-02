# T05 — Carrinho persistente no aparelho

> `produto-v1.md`: seção 5.1, linha "Carrinho"; `ROADMAP.md`, Marco 1 · Depende de: T04 · Modelo: Sonnet · **Revisão Opus: sim**

## Objetivo

Fechar a aba, recarregar a página ou voltar mais tarde não esvazia o carrinho. Ele fica salvo no `localStorage` do aparelho e vale por 24 horas desde a última mudança.

## Regras

1. **Onde:** `localStorage`, chave `ff.cart.v1`. Cada loja mora num subdomínio próprio (`forno-alto.<domínio>`), e o `localStorage` é separado por origem. Por isso o carrinho de uma loja nunca aparece em outra, sem precisar pôr o tenant na chave.
2. **O que se salva:** `{ savedAt, items }`, onde `savedAt` é `Date.now()` em milissegundos e `items` é a lista de `CartItem` (`id`, `sizeName`, `quote`).
3. **Quando se salva:** a cada `add` e `remove`. Se o carrinho fica vazio, a chave é apagada.
4. **Quando se lê:** uma vez, quando o store é criado.
5. **Validade:** 24 horas desde o `savedAt`. Vencido, o carrinho começa vazio e a chave é apagada.
6. **O que não presta é descartado, sem erro na tela:** JSON inválido, formato diferente do schema ou um `quote` que não passa no `PizzaQuote` do `contracts`. O carrinho começa vazio e a chave é apagada.
7. **Sem `localStorage`** (navegação privada antiga, cota cheia, acesso negado): o carrinho funciona só em memória, como hoje. Qualquer exceção ao ler ou gravar é engolida.
8. **Preço salvo:** o item guarda o `quote` que o servidor confirmou na hora do "Adicionar". Se o preço mudar depois, o carrinho mostra o valor salvo até o checkout. **O checkout (spec 006) recalcula tudo no servidor** (decisão 14). Esta tarefa não revalida nada.
9. **Abas abertas ao mesmo tempo:** não sincronizam. Vale a última que gravou.

## Arquivos

```
packages/store-core/src/cart/cart.ts            persistência
packages/store-core/src/cart/storage.ts         novo: leitura e gravação seguras
packages/store-core/package.json                + zod
packages/store-core/test/cart.persist.test.ts   novo
packages/store-core/test/setup.ts               novo: limpa o localStorage entre testes
apps/loja/src/__tests__/setup.ts                novo: idem, para os testes de tela
vitest.config.ts                                + setupFiles nos projetos store-core e loja
e2e/tests/montador.spec.ts                      + um caso
docs/domains/catalogo.md                        o carrinho deixa de ser "só em memória"
```

E acrescente `zod` à lista de `.dependency-cruiser.cjs`? **Não é preciso:** a regra `store-core-only-allowed` da T01 já permite `zod`.

## Código

### `package.json` do pacote

Acrescente `"zod": "^4.6.7"` em `dependencies` (a mesma versão do `contracts`) e rode `npm install`.

### `src/cart/storage.ts`

```ts
// O carrinho salvo no aparelho (tarefa 003/T05). Nada aqui lança: sem localStorage, o
// carrinho continua só em memória.
import { PizzaQuote } from '@foodflow/contracts';
import { z } from 'zod';

export const CART_STORAGE_KEY = 'ff.cart.v1';
export const CART_TTL_MS = 24 * 60 * 60 * 1000;

const SavedCart = z.object({
  savedAt: z.number().int().nonnegative(),
  items: z.array(z.object({ id: z.string().min(1), sizeName: z.string(), quote: PizzaQuote })),
});
export type SavedItem = z.infer<typeof SavedCart>['items'][number];

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function forget() {
  try {
    storage()?.removeItem(CART_STORAGE_KEY);
  } catch {
    // Sem acesso: não há o que apagar.
  }
}

/** Os itens salvos, ou [] se não houver, não prestar ou estiver vencido (e aí apaga). */
export function loadCart(now = Date.now()): SavedItem[] {
  let raw: string | null;
  try {
    raw = storage()?.getItem(CART_STORAGE_KEY) ?? null;
  } catch {
    return [];
  }
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    forget();
    return [];
  }
  const result = SavedCart.safeParse(parsed);
  if (!result.success || now - result.data.savedAt > CART_TTL_MS) {
    forget();
    return [];
  }
  return result.data.items;
}

/** Grava os itens; com a lista vazia, apaga a chave. */
export function saveCart(items: readonly SavedItem[], now = Date.now()) {
  if (items.length === 0) return forget();
  try {
    storage()?.setItem(CART_STORAGE_KEY, JSON.stringify({ savedAt: now, items }));
  } catch {
    // Cota cheia ou acesso negado: o carrinho segue só em memória.
  }
}
```

Se o tipo `SavedItem` e o `CartItem` não forem compatíveis no `tsc` (por exemplo, por `exactOptionalPropertyTypes` dentro do `PizzaQuote`), **ajuste o tipo, não a regra**, e descreva no PR.

### `src/cart/cart.ts`

Troque o comentário da primeira linha por:

```ts
// Carrinho, salvo no aparelho por 24 h desde a última mudança (tarefa 003/T05).
```

E o store passa a ser:

```ts
export const useCartStore = defineStore('cart', () => {
  const items = shallowRef<CartItem[]>(loadCart());
  const count = computed(() => items.value.length);
  const totalCents = computed(() =>
    items.value.reduce((sum, item) => sum + item.quote.totalCents, 0),
  );

  function set(next: CartItem[]) {
    items.value = next;
    saveCart(next);
  }

  function add(sizeName: string, quote: PizzaQuote) {
    set([...items.value, { id: crypto.randomUUID(), sizeName, quote }]);
  }

  function remove(id: string) {
    set(items.value.filter((item) => item.id !== id));
  }

  return { items, count, totalCents, add, remove };
});
```

Sem `watch`: a gravação acontece nas duas ações, e só nelas.

### `test/setup.ts` e `apps/loja/src/__tests__/setup.ts`

```ts
// Cada teste começa sem carrinho salvo (tarefa 003/T05).
import { beforeEach } from 'vitest';

beforeEach(() => localStorage.clear());
```

Em `vitest.config.ts`, acrescente `setupFiles: ['test/setup.ts']` ao projeto `store-core` e `setupFiles: ['src/__tests__/setup.ts']` ao projeto `loja`. O `include` da loja (`src/__tests__/*.test.ts`) não pega o `setup.ts` como teste.

Sem isso, um teste de tela que adiciona um item deixaria o carrinho salvo para o próximo, e os testes atuais passariam a falhar dependendo da ordem.

## Critérios de aceite

Em `packages/store-core/test/cart.persist.test.ts`. Para "recarregar a página", crie um Pinia novo (`setActivePinia(createPinia())`) e chame `useCartStore()` de novo. Para o relógio, use `vi.useFakeTimers()` e `vi.setSystemTime(...)`, com `vi.useRealTimers()` no `afterEach`.

| # | Caso | Esperado |
|---|---|---|
| C1 | Adiciona dois itens; recarrega | Os mesmos dois itens, na mesma ordem, com os mesmos `id`; `count` 2; `totalCents` igual |
| C2 | Adiciona um item e o remove | A chave `ff.cart.v1` não existe no `localStorage` |
| C3 | Adiciona; avança 24 h + 1 ms; recarrega | Carrinho vazio; a chave foi apagada |
| C4 | Adiciona; avança 24 h − 1 min; recarrega | O item continua |
| C5 | Adiciona; avança 23 h; adiciona outro; avança mais 23 h; recarrega | Os dois continuam (a validade conta da última mudança) |
| C6 | `localStorage` com `'{não é json'` na chave; cria o store | Vazio, sem exceção; a chave foi apagada |
| C7 | JSON válido, mas com um item sem `quote.totalCents` | Vazio; a chave foi apagada |
| C8 | `setItem` lança (`vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); })`) | `add` funciona: `count` 1, sem exceção |
| C9 | `getItem` lança | O store nasce vazio, sem exceção |

Os testes de `test/cart.test.ts` (que vieram na T03) continuam passando sem mudança.

No e2e, em `e2e/tests/montador.spec.ts`, um caso novo logo depois do E2, no mesmo estilo e com o mesmo caminho até o "Adicionar":

- **E4: o carrinho sobrevive a recarregar a página.** Monta a meio a meio do E2 e adiciona; `page.reload()`; o botão "Ver carrinho" mostra `1` e `R$ 49,90`, com a mesma expressão do E2.

Em `docs/domains/catalogo.md`, onde o carrinho é descrito, diga que ele fica salvo no aparelho por 24 h desde a última mudança, que o preço salvo é o confirmado no "Adicionar" e que o checkout recalcula.

`npm run e2e` verde, e todo o resto como no README.

## Fora do escopo

Revalidar os preços do carrinho com o servidor (spec 006). Mudar a quantidade de um item, desfazer a remoção (003c). Sincronizar abas. Esvaziar o carrinho depois do pedido (spec 006 acrescenta um `clear`).
