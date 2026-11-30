# T02 — Contratos e erros do catálogo de pizza

> Spec 001: seções 8 (só os contratos públicos), 5.2, 6.5 · Spec 000: 9, 10.2 · Depende de: 000/T03 · Revisão Opus: não

## Objetivo

Os schemas Zod de entrada, quote e catálogo público existem em `packages/contracts`, e os 15 códigos de erro novos existem com HTTP `422`.

## Arquivos

```
packages/contracts/src/pizza.ts        bloco "Entrada da loja", PizzaQuote e PublicPizzaCatalog da seção 8, literal
                                       + PIZZA_ERROR_CODES e PizzaErrorCode (abaixo)
packages/contracts/src/errors.ts       + os 15 códigos de 6.5, todos com status 422
packages/contracts/src/index.ts        exporta pizza.ts
packages/contracts/test/pizza.test.ts
```

## `PIZZA_ERROR_CODES`

Os 12 códigos que o `quotePizza` pode devolver (coluna "Código" de 5.2):

```ts
export const PIZZA_ERROR_CODES = [
  'size_not_found', 'no_flavors', 'too_many_flavors', 'invalid_fraction_positions',
  'flavor_not_found', 'mixed_categories_not_allowed', 'price_not_configured',
  'option_not_found', 'option_duplicated', 'option_not_allowed_per_fraction',
  'option_group_min_not_met', 'option_group_max_exceeded',
] as const;
export type PizzaErrorCode = (typeof PIZZA_ERROR_CODES)[number];
```

Os outros três (`prices_incomplete`, `tier_not_found` e `catalog_limit_reached`) são do admin (001b), mas entram no `errors.ts` já agora para fechar a lista da 6.5.

Um teste de tipo garante que todo `PizzaErrorCode` é um código de `errors.ts`: se faltar algum, o teste não compila.

## Detalhes

- Zod 4: `z.uuid()`, nunca `z.string().uuid()`.
- `PizzaItemInput.fractions` **não** tem `.min(1)`: lista vazia passa no Zod e vira `422 no_flavors` no cálculo (5.2, item 2).
- `FlavorColor` (exportado) e o campo `color: FlavorColor.nullable()` nos sabores do `PublicPizzaCatalog` (seção 8, decisão 63). O regex é o mesmo do check do banco da T01.
- Siga o formato de `units.ts`: cada schema com `export type X = z.infer<typeof X>` ao lado.

## Critérios de aceite (`pizza.test.ts`)

- `PizzaItemInput` com `fractions: []` passa; com 5 frações falha.
- Um campo extra (`unitPriceCents: 1`) some no `parse` (Q4 da spec depende disso).
- `options` ausente vira `[]`.
- `position: 4` falha; `quantity: 0` e `quantity: 51` falham.
- `PizzaOptionInput` sem `fractions` passa (pizza inteira).
- `FlavorColor`: `'#b45309'` passa; `'#B45309'`, `'red'` e `'#abc'` falham. Um sabor do `PublicPizzaCatalog` com `color: null` passa; sem o campo `color`, falha.
- `errors.ts`: os 15 códigos novos mapeiam para 422.

## Fora do escopo

Contratos do admin (001b), a função de cálculo (T03).
