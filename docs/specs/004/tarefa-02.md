# T02 — Contratos públicos de produto e o pacote `product-pricing`

> Spec [004](../004-catalogo-geral.md): seções 7, 8 (a parte da loja) e 9.5 · Depende de: nada · Modelo: Sonnet · **Revisão Opus: sim**
> Pode correr em paralelo com a T01: não mexem nos mesmos arquivos.

## Objetivo

Criar os contratos que a loja e a API vão usar para produtos e o cálculo do preço como função pura (decisão 87). O molde é o `pizza-pricing` (decisão 58). Esta tarefa não tem banco nem API, e nenhum app importa o pacote novo ainda.

Os contratos do **admin** (`StaffProductCatalog`, `Create*Input` e o resto) **não** entram aqui. Cada um chega com a tarefa da API que o usa: a T04, a T05 e a T06.

## Arquivos

```
packages/contracts/src/product.ts                novo: contratos públicos e PRODUCT_ERROR_CODES
packages/contracts/src/errors.ts                 + 10 códigos (spec 9.5)
packages/contracts/src/index.ts                  + export * from './product.js'
packages/contracts/test/product.test.ts          novo
packages/product-pricing/package.json            novo
packages/product-pricing/tsconfig.json           novo
packages/product-pricing/src/index.ts            novo
packages/product-pricing/src/quote.ts            novo: quoteProduct, findProduct, groupsOf
packages/product-pricing/src/menu.ts             novo: isOrderable, fromPriceCents
packages/product-pricing/test/fixture.ts         novo
packages/product-pricing/test/quote.test.ts      novo: Q1–Q13
packages/product-pricing/test/menu.test.ts       novo: Q14 e fromPriceCents
tsconfig.json                                    + referência ao pacote
vitest.config.ts                                 + projeto product-pricing
.dependency-cruiser.cjs                          + regra product-pricing-only-contracts
tools/depcruise/rules.test.ts                    + casos da regra nova
tools/depcruise/fixtures/packages/product-pricing/src/*   novos (cópia dos do pizza-pricing)
package-lock.json                                pelo npm install
```

Molde: [`pizza.ts`](../../../packages/contracts/src/pizza.ts) e [`packages/pizza-pricing`](../../../packages/pizza-pricing/src/quote.ts). Leia o `quote.ts` da pizza antes de começar: o `quoteProduct` segue a mesma forma (`fail`, `details` e os passos numerados em comentário).

## Código

### `contracts/src/product.ts`

```ts
// Contratos do catálogo geral (spec 004, seção 8): a parte pública, usada pela loja e pela cotação.
// Os do admin chegam com as tarefas da API (T04 a T06).
import { z } from 'zod';
import type { ErrorCode } from './errors.js';

const cents = z.number().int().min(0);

// ── Entrada da loja ────────────────────────────────────────────────

export const ProductItemInput = z.object({
  productId: z.uuid(),
  variantId: z.uuid(),
  options: z.array(z.object({ itemId: z.uuid() })).max(20).default([]),
  quantity: z.number().int().min(1).max(50), // a loja envia 1 nesta spec (seção 16)
  notes: z.string().trim().max(140).optional(),
});
export type ProductItemInput = z.infer<typeof ProductItemInput>;

export const ProductQuote = z.object({
  productId: z.uuid(),
  productName: z.string(),
  variantId: z.uuid(),
  variantName: z.string().nullable(), // null quando o produto tem uma variação ativa só (7.2)
  options: z.array(
    z.object({ itemId: z.uuid(), name: z.string(), groupId: z.uuid(), priceCents: cents }),
  ),
  unitPriceCents: cents,
  totalCents: cents,
  summary: z.string(), // "Coca-Cola · 2 L", "X-Bacon + Cheddar, Ovo"
});
export type ProductQuote = z.infer<typeof ProductQuote>;

// ── Catálogo público ───────────────────────────────────────────────
// Só o que é visível (D1), com o esgotado efetivo (D7). Listas já ordenadas.

const PublicVariant = z.object({
  id: z.uuid(),
  name: z.string(),
  priceCents: cents,
  soldOut: z.boolean(),
});

const PublicProduct = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  featured: z.boolean(),
  soldOut: z.boolean(),
  variants: z.array(PublicVariant), // as ativas, esgotadas inclusive; nunca vazia
  optionGroupIds: z.array(z.uuid()), // na ordem do produto; só grupos visíveis
});

export const PublicProductCatalog = z.object({
  categories: z.array(z.object({ id: z.uuid(), name: z.string(), products: z.array(PublicProduct) })),
  optionGroups: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      minSelect: z.number().int(),
      maxSelect: z.number().int(),
      items: z.array(PublicVariant), // mesma forma: id, name, priceCents, soldOut
    }),
  ),
});
export type PublicProductCatalog = z.infer<typeof PublicProductCatalog>;

// ── Erros do cálculo ───────────────────────────────────────────────

/** Os códigos que o quoteProduct pode devolver, na ordem da 7.1. Todos existem em ERRORS, com 422. */
export const PRODUCT_ERROR_CODES = [
  'product_not_found',
  'product_sold_out',
  'variant_not_found',
  'variant_sold_out',
  'option_not_found',
  'option_duplicated',
  'option_sold_out',
  'option_group_min_not_met',
  'option_group_max_exceeded',
] as const satisfies readonly ErrorCode[];
export type ProductErrorCode = (typeof PRODUCT_ERROR_CODES)[number];
```

### `contracts/src/errors.ts`

Acrescente depois de `option_group_unsatisfiable`, num bloco com o comentário `// Catálogo geral (spec 004, 9.5).`:

```ts
product_not_found: { status: 422, message: 'Produto indisponível' },
product_sold_out: { status: 422, message: 'Produto esgotado hoje' },
variant_not_found: { status: 422, message: 'Variação indisponível' },
variant_sold_out: { status: 422, message: 'Esta opção do produto esgotou' },
option_sold_out: { status: 422, message: 'Um adicional esgotou' },
flavor_sold_out: { status: 422, message: 'Sabor esgotado hoje' },
category_not_found: { status: 422, message: 'Categoria não encontrada' },
option_group_not_found: { status: 422, message: 'Grupo de adicionais não encontrado' },
product_without_variant: {
  status: 422,
  message: 'O produto precisa de pelo menos uma variação ativa',
},
order_mismatch: { status: 422, message: 'A lista mudou. Recarregue e tente de novo' },
```

O `flavor_sold_out` só é registrado aqui. O `quotePizza` passa a usá-lo na T06. O teste "os 15 códigos novos (6.5)" do `pizza.test.ts` **não muda**.

### `product-pricing/src/quote.ts`

```ts
// quoteProduct (spec 004, seção 7; decisão 87). Função pura: erro de regra é retorno, nunca exceção.
import type {
  ProductErrorCode,
  ProductItemInput,
  ProductQuote,
  PublicProductCatalog,
} from '@foodflow/contracts';

export type ProductQuoteResult =
  | { ok: true; quote: ProductQuote }
  | { ok: false; error: ProductErrorCode; details?: Record<string, unknown> };

export type CatalogProduct = PublicProductCatalog['categories'][number]['products'][number];
export type CatalogGroup = PublicProductCatalog['optionGroups'][number];

function fail(error: ProductErrorCode, details?: Record<string, unknown>): ProductQuoteResult {
  return details ? { ok: false, error, details } : { ok: false, error };
}

/** O catálogo só tem o que é visível (D1): o que não está nele não existe. */
export function findProduct(
  catalog: PublicProductCatalog,
  productId: string,
): CatalogProduct | undefined {
  for (const category of catalog.categories) {
    const product = category.products.find((candidate) => candidate.id === productId);
    if (product) return product;
  }
  return undefined;
}

/** Os grupos do produto, na ordem dele (D4). */
export function groupsOf(catalog: PublicProductCatalog, product: CatalogProduct): CatalogGroup[] {
  return product.optionGroupIds.flatMap((id) =>
    catalog.optionGroups.filter((group) => group.id === id),
  );
}

export function quoteProduct(
  catalog: PublicProductCatalog,
  input: ProductItemInput,
): ProductQuoteResult {
  // 1. O produto existe.
  const product = findProduct(catalog, input.productId);
  if (!product) return fail('product_not_found');

  // 2. O produto não está esgotado.
  if (product.soldOut) return fail('product_sold_out');

  // 3. A variação é deste produto.
  const variant = product.variants.find((candidate) => candidate.id === input.variantId);
  if (!variant) return fail('variant_not_found', { variantId: input.variantId });

  // 4. A variação não está esgotada.
  if (variant.soldOut) return fail('variant_sold_out', { variantId: variant.id });

  // 5. Toda opção está num grupo ligado a este produto.
  const groups = groupsOf(catalog, product);
  const itemsById = new Map(
    groups.flatMap((group) => group.items.map((item) => [item.id, { group, item }] as const)),
  );
  const selected: { group: CatalogGroup; item: CatalogGroup['items'][number] }[] = [];
  for (const { itemId } of input.options) {
    const found = itemsById.get(itemId);
    if (!found) return fail('option_not_found', { itemId });
    selected.push(found);
  }

  // 6. Nenhuma opção repete.
  const seen = new Set<string>();
  for (const { item } of selected) {
    if (seen.has(item.id)) return fail('option_duplicated', { itemId: item.id });
    seen.add(item.id);
  }

  // 7. Nenhuma opção está esgotada.
  for (const { item } of selected) {
    if (item.soldOut) return fail('option_sold_out', { itemId: item.id });
  }

  // 8 e 9. Grupo a grupo, na ordem do produto: primeiro o mínimo, depois o máximo (como na 001).
  for (const group of groups) {
    const count = selected.filter((option) => option.group.id === group.id).length;
    if (count < group.minSelect) return fail('option_group_min_not_met', { groupId: group.id });
    if (count > group.maxSelect) return fail('option_group_max_exceeded', { groupId: group.id });
  }

  // As opções saem na ordem dos grupos e, dentro de cada um, na do grupo (7.2).
  const options: ProductQuote['options'] = groups.flatMap((group) =>
    group.items
      .filter((item) => seen.has(item.id))
      .map((item) => ({
        itemId: item.id,
        name: item.name,
        groupId: group.id,
        priceCents: item.priceCents,
      })),
  );
  const unitPriceCents =
    variant.priceCents + options.reduce((sum, option) => sum + option.priceCents, 0);
  const variantName = product.variants.length === 1 ? null : variant.name;
  const head = variantName ? `${product.name} · ${variantName}` : product.name;
  const summary =
    options.length > 0 ? `${head} + ${options.map((option) => option.name).join(', ')}` : head;

  return {
    ok: true,
    quote: {
      productId: product.id,
      productName: product.name,
      variantId: variant.id,
      variantName,
      options,
      unitPriceCents,
      totalCents: unitPriceCents * input.quantity,
      summary,
    },
  };
}
```

### `product-pricing/src/menu.ts`

```ts
// Ajudas de leitura do catálogo de produtos (spec 004, D6). A loja e a API usam as mesmas.
import type { PublicProductCatalog } from '@foodflow/contracts';
import { findProduct, groupsOf, type CatalogProduct } from './quote.js';

/** D6: dá para pedir agora. Um produto fora do catálogo não é pedível. */
export function isOrderable(catalog: PublicProductCatalog, productId: string): boolean {
  const product = findProduct(catalog, productId);
  if (!product || product.soldOut) return false;
  if (!product.variants.some((variant) => !variant.soldOut)) return false;
  return groupsOf(catalog, product).every(
    (group) => group.items.filter((item) => !item.soldOut).length >= group.minSelect,
  );
}

/** O menor preço entre as variações disponíveis; null se todas esgotaram. */
export function fromPriceCents(product: CatalogProduct): number | null {
  const prices = product.variants
    .filter((variant) => !variant.soldOut)
    .map((variant) => variant.priceCents);
  return prices.length > 0 ? Math.min(...prices) : null;
}
```

### `product-pricing/src/index.ts`

```ts
// Cálculo do preço do produto (spec 004, seção 7; decisão 87). A API e a loja usam este código.
export { fromPriceCents, isOrderable } from './menu.js';
export {
  findProduct,
  groupsOf,
  quoteProduct,
  type CatalogGroup,
  type CatalogProduct,
  type ProductQuoteResult,
} from './quote.js';
```

### `package.json` e `tsconfig.json` do pacote

Cópia dos do `pizza-pricing`, com `"name": "@foodflow/product-pricing"`. Depois, rode `npm install` na raiz para o workspace enxergar o pacote.

### Ligações

- `tsconfig.json` da raiz: `{ "path": "packages/product-pricing" }` logo depois do `pizza-pricing`.
- `vitest.config.ts`: um projeto `product-pricing`, igual ao do `pizza-pricing` (`root: 'packages/product-pricing'`, `include: ['test/**/*.test.ts']`).
- `.dependency-cruiser.cjs`: a regra `product-pricing-only-contracts`, cópia da `pizza-pricing-only-contracts` com o caminho trocado. O comentário diz: "O product-pricing roda no navegador: só contracts e zod (os testes do pacote ficam de fora)."
- `tools/depcruise`:
  - copie os 5 arquivos de `fixtures/packages/pizza-pricing/src/` para `fixtures/packages/product-pricing/src/`;
  - no `rules.test.ts`, acrescente os três casos de `product-pricing-only-contracts` (`imports-db.ts`, `imports-db-package.ts` e `imports-library.ts`) e `packages/product-pricing/src/imports-allowed.ts` na lista do que é permitido.

**O `store-core` ainda não pode importar o pacote novo.** A regra `store-core-only-allowed` ganha o `product-pricing` na T07, quando ele passa a ser usado.

### `test/fixture.ts`

Um catálogo de teste com ids no molde do fixture da pizza (`uuid(n)`), com os valores da seção 12 da spec, mais um lanche para os casos de grupo:

| Categoria | Produto | Variações | Grupos ligados (na ordem) |
|---|---|---|---|
| Refrigerantes | Coca-Cola | Lata 350 ml 600 · 2 L 1400 | — |
| Sobremesas | Pudim | Fatia 1200 | Calda extra (0–1): Chocolate 200, Caramelo 200 |
| Lanches | X-Bacon | Único 3200 | Ponto (1–1): Mal passado 0, Ao ponto 0 · Adicionais (0–2): Cheddar 400, Ovo 300, Bacon 500 |

Todos com `soldOut: false`. Os testes que precisam de esgotado alteram uma cópia com `structuredClone`, como o `catalogWith` do teste da pizza.

## Critérios de aceite

Os critérios Q1 a Q14 estão na [seção 14.1 da spec](../004-catalogo-geral.md). Cada um vira um `it` com o ID no nome. Q13 se divide em três casos:

- Q13a: produto esgotado com variação inexistente → `product_sold_out`.
- Q13b: opção inexistente e opção esgotada → `option_not_found`.
- Q13c: numa cópia do catálogo, o X-Bacon com `optionGroupIds` invertido (Adicionais antes de Ponto). Escolher Cheddar, Ovo e Bacon, sem o ponto → `option_group_max_exceeded` do grupo Adicionais. Isso prova a ordem do produto e a checagem grupo a grupo: conferir todos os mínimos antes daria `option_group_min_not_met` do Ponto.

**Mais estes, no `quote.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| Q15 | X-Bacon com Ovo, Cheddar e Ao ponto, nessa ordem no input | `options` = Ao ponto, Cheddar, Ovo (ordem dos grupos e, dentro deles, a do grupo); `variantName` `null`; `summary` "X-Bacon + Ao ponto, Cheddar, Ovo"; `unitPriceCents` 3900 |
| Q16 | O resultado de um caso válido passa no `ProductQuote.parse` | Sem erro |
| Q17 | Erro com `details`: `option_not_found` traz o `itemId` | `details` igual a `{ itemId }` |

**No `menu.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| Q14a | `isOrderable` com o Pudim | `true` |
| Q14b | Coca-Cola com as duas variações esgotadas | `false` |
| Q14c | X-Bacon com Mal passado e Ao ponto esgotados | `false` |
| Q14d | X-Bacon com só o Bacon esgotado | `true` (o grupo não é obrigatório) |
| Q14e | Produto fora do catálogo | `false` |
| F1 | `fromPriceCents(Coca-Cola)` | 600; com a lata esgotada, 1400; com as duas esgotadas, `null` |

**No `contracts/test/product.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| C1 | `ProductErrorCode` estende `ErrorCode` (`expectTypeOf`) | Compila |
| C2 | Os 10 códigos da 9.5 respondem 422 | `ERRORS[code].status` é 422 em cada um |
| C3 | `ProductItemInput` sem `options` | `options` vira `[]` |
| C4 | `ProductItemInput` com `quantity` 0 e 51 | Recusado |
| C5 | `ProductQuote` com `variantName` ausente (e não `null`) | Recusado |

**Gerais:**

- `npm run depcruise` passa, e o `rules.test.ts` cobre a regra nova.
- Todos os testes atuais passam sem mudança.
- Nenhum app (`api`, `loja`, `admin`) e nenhum outro pacote importa `@foodflow/product-pricing` nesta tarefa.

## Fora do escopo

- Contratos do admin, do esgotado e das configurações: T04, T05 e T06.
- Uso do `flavor_sold_out` no `quotePizza`: T06.
- Rotas da API e o `store-core`: T03 e T07.

## Ao terminar

Relatório da etapa 5:
- Q1 a Q17, F1 e C1 a C5, um a um;
- a saída do `depcruise`;
- qualquer desvio do código desta tarefa, com o motivo.

Commit local, sem push.
