# `cardapio/contratos-calculo`: contratos da loja e cálculo do item

> Spec [013](../013-cardapio-unificado.md): seções 3.2 (decisões 170 e 175), 4.3 (ordem), 4.5 (grupos de um item), 4.6 e 6, e o critério C1. Para os casos de teste, a seção 5.2 da 001 e a 7.1 da 004.
> Depende de: nada · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/cardapio-contratos-calculo` · Commit: `feat(menu): contratos da loja e quoteItem (cardapio/contratos-calculo)`
> Escrita contra a `main` em `a1c1b9a`, junto com a spec.

## Objetivo

Criar o que as outras tarefas da 013 usam para cotar um item:
- os contratos da loja em `packages/contracts/src/menu.ts`;
- os códigos de erro novos;
- o pacote `packages/menu-pricing`, com `quoteItem` e `compareProducts`, e os casos de teste de hoje traduzidos.

Esta tarefa não mexe em banco, rota ou tela, e não tem consumidor ainda: a API passa a usar o pacote na `cardapio/api-publica`. Não apague nem altere `pizza-pricing`, `product-pricing`, `pizza.ts` ou `product.ts` (convivência, README).

## Arquivos

```
packages/contracts/src/menu.ts             novo
packages/contracts/src/index.ts            export * from './menu.js'
packages/contracts/src/errors.ts           códigos novos (abaixo)
packages/contracts/test/menu.test.ts       novo: forma dos schemas
packages/menu-pricing/package.json         molde do pizza-pricing
packages/menu-pricing/tsconfig.json        molde do pizza-pricing
packages/menu-pricing/src/index.ts
packages/menu-pricing/src/quote.ts         quoteItem
packages/menu-pricing/src/labels.ts        cópia de pizza-pricing/src/labels.ts, com "part" no lugar de "flavor"
packages/menu-pricing/src/math.ts          cópia do divHalfUp
packages/menu-pricing/src/order.ts         compareProducts
packages/menu-pricing/test/fixture.ts
packages/menu-pricing/test/quote.sized.test.ts
packages/menu-pricing/test/quote.variant.test.ts
packages/menu-pricing/test/labels.test.ts
packages/menu-pricing/test/order.test.ts
tsconfig.json                              referência ao pacote
vitest.config.ts                           projeto menu-pricing
.dependency-cruiser.cjs                    regra menu-pricing-only-contracts (molde da pizza-pricing-only-contracts)
package-lock.json                          o npm install liga o workspace
```

O código é copiado, não importado, do `pizza-pricing`, porque o pacote só pode importar `contracts` (depcruise). A tarefa `cardapio/remover-antigos` apaga os originais.

## Contrato (`menu.ts`)

`PricingRule`, `FractionOptionPricing` e `FlavorColor` vêm de `./pizza.js` (importe, não duplique: os nomes colidiriam no `index.ts`). A `remover-antigos` os move para cá.

```ts
const cents = z.number().int().min(0);
const position = z.number().int().min(0).max(3);
const SizePrice = z.object({ sizeId: z.uuid(), priceCents: cents });

// ── Cardápio público ─────────────────────────────────────────────
// Só o visível, com o esgotado efetivo. Listas já ordenadas (decisão 171; produtos pela 4.3).

const PublicSize = z.object({
  id: z.uuid(),
  name: z.string(),
  diameterCm: z.number().int().nullable(),
  slices: z.number().int().nullable(),
  maxParts: z.number().int().min(1).max(4),
});

const PublicGrid = z.object({
  id: z.uuid(),
  name: z.string(),
  partLabel: z.string(),        // "sabor"
  partLabelPlural: z.string(),  // "sabores"
  pricingRule: PricingRule,
  fractionOptionPricing: FractionOptionPricing,
  allowMixedCategories: z.boolean(),
  sizes: z.array(PublicSize),   // os ativos
});

const PublicVariant = z.object({ id: z.uuid(), name: z.string(), priceCents: cents, soldOut: z.boolean() });

export const PublicMenuProduct = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  ingredients: z.array(z.string()),     // nomes, na ordem do produto
  color: FlavorColor.nullable(),
  featured: z.boolean(),
  photoUrl: z.string().nullable(),
  soldOut: z.boolean(),
  prices: z.array(SizePrice),           // com grade: preço efetivo por tamanho ativo (decisão 175); sem grade: []
  variants: z.array(PublicVariant),     // sem grade: as ativas, esgotadas inclusive, nunca vazia; com grade: []
  optionGroupIds: z.array(z.uuid()),    // os ligados ao produto, na ordem da ligação
});

const PublicMenuCategory = z.object({
  id: z.uuid(),
  name: z.string(),
  gridId: z.uuid().nullable(),
  optionGroupIds: z.array(z.uuid()),    // os ligados à categoria
  products: z.array(PublicMenuProduct),
});

const PublicOptionItem = z.object({
  id: z.uuid(),
  name: z.string(),                     // no combo, o servidor compõe "Coca-Cola 350 ml"
  priceCents: cents.nullable(),         // grupo sem grade: o preço (no combo, o acréscimo); grupo de grade: null
  prices: z.array(SizePrice),           // grupo de grade: por tamanho; sem grade: []
  productId: z.uuid().nullable(),       // só no combo
  variantId: z.uuid().nullable(),       // só no combo
  soldOut: z.boolean(),                 // no combo, já inclui produto ou variação esgotados
});

const PublicOptionGroup = z.object({
  id: z.uuid(),
  name: z.string(),
  minSelect: z.number().int(),
  maxSelect: z.number().int(),
  gridId: z.uuid().nullable(),
  allowPerPart: z.boolean(),
  items: z.array(PublicOptionItem),
});

export const PublicMenu = z.object({
  grids: z.array(PublicGrid),
  categories: z.array(PublicMenuCategory),
  optionGroups: z.array(PublicOptionGroup),
});

// ── Entrada da loja ──────────────────────────────────────────────

const quantity = z.number().int().min(1).max(50);
const notes = z.string().trim().max(140).refine(isWellFormed).optional();

export const SizedItemInput = z.object({
  kind: z.literal('sized'),
  sizeId: z.uuid(),
  parts: z.array(z.object({ position, productId: z.uuid() })).max(4), // vazio passa no Zod e vira no_parts
  options: z.array(z.object({ itemId: z.uuid(), parts: z.array(position).max(4).optional() })).max(20).default([]),
  quantity,
  notes,
});

export const VariantItemInput = z.object({
  kind: z.literal('variant'),
  productId: z.uuid(),
  variantId: z.uuid(),
  options: z.array(z.object({ itemId: z.uuid() })).max(20).default([]),
  quantity,
  notes,
});

export const MenuItemInput = z.discriminatedUnion('kind', [SizedItemInput, VariantItemInput]);

// ── Cotação ──────────────────────────────────────────────────────

export const MenuQuote = z.object({
  kind: z.enum(['sized', 'variant']),
  productId: z.uuid().nullable(),        // variant: o produto; sized: null
  sizeId: z.uuid().nullable(),
  variantId: z.uuid().nullable(),
  label: z.string().nullable(),          // "Grande", "2 L"; null na variação única
  pricingRule: PricingRule.nullable(),   // só sized
  parts: z.array(z.object({ position, productId: z.uuid(), productName: z.string(), label: z.string() })), // [] em variant
  options: z.array(z.object({
    itemId: z.uuid(),
    name: z.string(),
    groupId: z.uuid(),
    parts: z.array(position).nullable(), // null = item inteiro
    priceCents: cents,                   // já com full/proportional
  })),
  baseCents: cents,
  optionsCents: cents,
  unitPriceCents: cents,
  totalCents: cents,
  summary: z.string(),
});

export const MENU_ERROR_CODES = [
  'size_not_found', 'no_parts', 'too_many_parts', 'invalid_part_positions',
  'product_not_found', 'grid_mismatch', 'product_sold_out', 'mixed_categories_not_allowed',
  'price_not_configured', 'variant_not_found', 'variant_sold_out',
  'option_not_found', 'option_duplicated', 'option_sold_out', 'option_not_allowed_per_part',
  'option_group_min_not_met', 'option_group_max_exceeded',
] as const satisfies readonly ErrorCode[];
```

Exporte também os `type` inferidos de cada schema exportado.

## Códigos novos em `errors.ts` (todos `422`)

| Código | Mensagem |
|---|---|
| `no_parts` | Escolha pelo menos um item para montar |
| `too_many_parts` | Este tamanho não aceita tantas partes |
| `invalid_part_positions` | Partes inválidas |
| `grid_mismatch` | Este produto não tem este tamanho |
| `option_not_allowed_per_part` | Esta opção vale para o item inteiro |

Os outros códigos da lista já existem.

## Cálculo (`quoteItem`)

```ts
export type MenuQuoteResult =
  | { ok: true; quote: MenuQuote }
  | { ok: false; error: MenuErrorCode; details?: Record<string, unknown> };

export function quoteItem(menu: PublicMenu, input: MenuItemInput): MenuQuoteResult;
```

Erro de regra é retorno, nunca exceção (decisão 58). O primeiro erro na ordem vence.

**Grupos de um item (4.5):**
- variant: os da categoria do produto, depois os do produto;
- sized: para cada parte, na ordem das posições, os da categoria e depois os do produto, sem repetir.

Um `groupId` que não está em `menu.optionGroups` é ignorado.

**Forma `sized`** (molde dos passos 1 a 13 de `pizza-pricing/src/quote.ts`):

| Passo | Regra | Erro e `details` |
|---|---|---|
| 1 | O tamanho existe em alguma grade; essa é a grade do item | `size_not_found` |
| 2 | k ≥ 1 | `no_parts` |
| 3 | k ≤ `maxParts` | `too_many_parts` `{ maxParts }` |
| 4 | Posições exatamente 0..k−1 | `invalid_part_positions` |
| 5 | Toda parte existe em alguma categoria | `product_not_found` `{ productId }` |
| 5a | A categoria de toda parte tem a grade do item | `grid_mismatch` `{ productId }` |
| 5b | Nenhuma parte esgotada | `product_sold_out` `{ productId }` |
| 6 | Sem `allowMixedCategories`, todas as partes da mesma categoria | `mixed_categories_not_allowed` |
| 7 | Toda parte tem preço no tamanho (`prices`) | `price_not_configured` `{ productId }` |
| 8 | Toda opção está num grupo do item | `option_not_found` `{ itemId }` |
| 9 | Nenhum `itemId` repete | `option_duplicated` `{ itemId }` |
| 9b | Nenhuma opção esgotada | `option_sold_out` `{ itemId }` |
| 10 | `parts` da opção, quando há, não vazio, sem repetir, todos < k | `invalid_part_positions` `{ itemId }` |
| 11 | `parts` só em grupo com `allowPerPart` | `option_not_allowed_per_part` `{ itemId }` |
| 12 | Preço da opção: grupo com grade usa `prices` no tamanho; sem grade, `priceCents`. Faltando, `price_not_configured` | `price_not_configured` `{ itemId }` |
| 13 | Por grupo do item com opções: distintas entre `minSelect` e `maxSelect` | `option_group_min_not_met` / `option_group_max_exceeded` `{ groupId }` |

- **Base:** `highest` ou `average` (`divHalfUp`), como hoje.
- **Opção por parte:** cheia ou proporcional, pela grade.
- **Resumo:** o `summary` de `labels.ts` sobre as partes, igual ao de hoje.
- **`label`:** o nome do tamanho.

**Forma `variant`** (molde de `product-pricing/src/quote.ts`):

| Passo | Regra | Erro |
|---|---|---|
| 1 | O produto existe | `product_not_found` |
| 2 | Não está esgotado | `product_sold_out` |
| 3 | A variação é dele | `variant_not_found` `{ variantId }` |
| 4 | A variação não está esgotada | `variant_sold_out` `{ variantId }` |
| 5 | Toda opção está num grupo do item | `option_not_found` `{ itemId }` |
| 6 | Nenhuma repete | `option_duplicated` |
| 7 | Nenhuma esgotada (no combo, o `soldOut` já vem pronto do servidor) | `option_sold_out` |
| 8 | Toda opção tem `priceCents` | `price_not_configured` `{ itemId }` |
| 9 | Mínimo e máximo por grupo | `option_group_min_not_met` / `option_group_max_exceeded` |

- **Preço:** o da variação mais as opções.
- **`label`:** o nome da variação, ou `null` com uma variação só (004).
- **Resumo:** o de hoje ("Coca-Cola · 2 L", "X-Bacon + Cheddar, Ovo"). O combo sai como "Combo X-Burger + Coca-Cola 350 ml".
- Um produto de grade não tem variações; a forma `variant` com ele dá `variant_not_found`.

## Ordem dos produtos (`order.ts`)

```ts
/** 4.3 e decisão 167: destaques primeiro, depois pelo nome no pt-BR. */
export function compareProducts(a: { featured: boolean; name: string }, b: { featured: boolean; name: string }): number;
```

Use um `Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })` criado uma vez no módulo.

## Testes

**Fixture** (`test/fixture.ts`), num `PublicMenu`:
- grade Pizza (Média 2 partes, Grande 3);
- Salgadas, com Calabresa e Margherita a 4990/6490 e 4 Queijos a 5790/7490;
- Doces, com Chocolate a 4990/6490;
- grupo Borda (de grade, ligado às duas categorias, com Sem borda e Catupiry);
- grupo Extras (de grade, `allowPerPart`, com Bacon);
- Bebidas, com Coca-Cola (350 ml e 2 L);
- Lanches, com X-Bacon e o grupo Adicionais (sem grade: Cheddar, Ovo);
- Combos, com Combo X-Burger e o grupo "Escolha a bebida" (Coca 350 ml com acréscimo 0, Coca 2 L com acréscimo 800).

Siga o molde dos ids de `pizza-pricing/test/fixture.ts`.

**`quote.sized.test.ts`:**
- Todos os casos de `pizza-pricing/test/quote.test.ts` traduzidos, **com os mesmos valores esperados** (C1).
- Só mudam:
  - os nomes (`fractions` → `parts`, `flavorId` → `productId`);
  - os códigos com `fraction` → `part`, e `no_flavors` → `no_parts`;
  - no `price_not_configured` de uma parte, o `details`, que passa a ser `{ productId }`.
- Casos novos:
  - meio a meio Salgadas e Doces com mistura permitida e proibida (C2);
  - Calabresa com preço próprio diferente da faixa;
  - parte de Bebidas num tamanho da grade (`grid_mismatch`);
  - grupo de uma categoria que não é de nenhuma parte (`option_not_found`).

**`quote.variant.test.ts`:**
- Os casos de `product-pricing/test/quote.test.ts` traduzidos, com os mesmos valores.
- Casos novos:
  - combo com a Coca 350 ml (acréscimo 0) e com a 2 L (+800);
  - opção de combo esgotada;
  - forma `variant` com um produto de grade (`variant_not_found`).

**`labels.test.ts`:** os de `pizza-pricing/test/labels.test.ts`.

**`order.test.ts`:**
- destaque antes de nome;
- "Água" entre "Abacaxi" e "Banana";
- "açaí" e "Açaí" juntos;
- "Pizza 2" antes de "Pizza 10".

**`contracts/test/menu.test.ts`:**
- `MenuItemInput` aceita as duas formas e recusa um `kind` desconhecido;
- `options` vazio vira `[]`;
- `parts` com 5 itens é recusado.

## Não fazer

- Não mexer em `pizza-pricing`, `product-pricing`, `pizza.ts` ou `product.ts`, nem nos testes deles.
- Nenhum consumidor novo (API, loja ou admin). A dependência do pacote entra nas tarefas seguintes.
- Nada de schema do admin: é da `cardapio/api-admin`.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Sem e2e: nada roda no navegador ainda.

## Pronto quando

- Os casos traduzidos do `pizza-pricing` e do `product-pricing` passam com os mesmos valores (C1).
- Os casos novos listados acima passam.
- O depcruise recusa uma importação de fora de `contracts` no `menu-pricing` (confira pondo e tirando uma de propósito).
- Nenhum arquivo dos motores antigos mudou (`git diff --stat origin/main` só mostra os arquivos da lista).
