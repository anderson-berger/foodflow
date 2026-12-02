# T04 — `storefront`, `useAddToCart`, docs e o aceite da 003a

> Spec 003: seções 4.1 e 4.4 · README: ajustes 2 e 4 · Depende de: T03 · Modelo: Sonnet

## Objetivo

As duas últimas peças (o carregamento da loja e o "Adicionar") mudam para o `store-core`. Os docs que apontam para os caminhos antigos são corrigidos, e a 003a é aceita: a loja continua idêntica, e o e2e passa sem mudança.

## Arquivos

| De | Para |
|---|---|
| `apps/loja/src/stores/storefront.ts` | `packages/store-core/src/storefront/storefront.ts` |
| `apps/loja/src/modules/pizza-builder/useAddToCart.ts` | `packages/store-core/src/pizza-builder/useAddToCart.ts` |
| `apps/loja/src/__tests__/storefront.test.ts` | `packages/store-core/test/storefront.test.ts` |
| `apps/loja/src/__tests__/useAddToCart.test.ts` | `packages/store-core/test/useAddToCart.test.ts` |

Alterados: `packages/store-core/src/index.ts`, `packages/store-core/test/index.test.ts`, os arquivos da loja da tabela do passo 3, `docs/domains/catalogo.md`, `docs/guides/novo-modulo.md` e `docs/specs/002-hardening-sessao-isolamento.md`.

## Passo a passo

### 1. Mover

Com `git mv`. Imports relativos ganham `.js`. Dentro do pacote, o `useAddToCart.ts` importa os vizinhos pelo caminho relativo, e não pelo `index`:

```ts
import { useCartStore } from '../cart/cart.js';
import { useStorefrontStore } from '../storefront/storefront.js';
import type { PizzaBuilder } from './usePizzaBuilder.js';
```

Nos testes, como na T03: `'../src/index.js'` e `'../testing/index.js'`. O `useAddToCart.test.ts` e o `storefront.test.ts` usam `fakeApi`, `json` e `apiError`, que vêm de `'../testing/index.js'` (e não mais de `'./helpers'`).

### 2. `src/index.ts`

Acrescente:

```ts
export { useAddToCart, type AddOutcome, type AddToCart } from './pizza-builder/useAddToCart.js';
export { useStorefrontStore, type StorefrontStatus } from './storefront/storefront.js';
```

O arquivo final, em ordem alfabética do caminho: `cart`, `format`, `pizza-builder/menu`, `pizza-builder/useAddToCart`, `pizza-builder/usePizzaBuilder`, `storefront`. Em `test/index.test.ts`, a lista final é:

```ts
[
  'formatCents',
  'fromPriceCents',
  'maxFlavorsOf',
  'tierBadge',
  'useAddToCart',
  'useCartStore',
  'usePizzaBuilder',
  'useStorefrontStore',
]
```

### 3. Imports na loja

| Arquivo | Antes | Depois |
|---|---|---|
| `modules/pizza-builder/pages/BuilderPage.vue` | `'../../../stores/storefront'` e `'../useAddToCart'` | `'@foodflow/store-core'` |
| `pages/StorePage.vue` | `'../stores/storefront'` | `'@foodflow/store-core'` |
| outros `.vue` que importem `stores/storefront` | — | `'@foodflow/store-core'` |

Para conferir: `grep -rn "stores/storefront\|useAddToCart'\|stores/cart\|usePizzaBuilder'" apps/loja/src` não pode achar nada. Em `apps/loja/src/stores/`, só sobra o `index.ts`.

### 4. Docs

O `npm run lint` confere os caminhos de `docs/guides/novo-modulo.md` e falha se um deles não existir:

- **`docs/guides/novo-modulo.md`**, na linha que diz "Na loja, o modelo é `apps/loja/src/stores/storefront.ts`": troque por "Na loja, o comportamento sem visual fica em `packages/store-core` (modelo: `packages/store-core/src/storefront/storefront.ts`); o app só tem telas."
- **`docs/domains/catalogo.md`**: corrija os quatro links que apontam para `apps/loja/src/stores/...`, `apps/loja/src/modules/pizza-builder/usePizzaBuilder.ts`, `.../useAddToCart.ts` e `apps/loja/src/__tests__/usePizzaBuilder.test.ts`, para os caminhos novos em `packages/store-core`. Na tabela de testes, a linha "Loja: montador e telas" vira duas: "Loja: regras do montador, carrinho e Adicionar" → `packages/store-core/test`, e "Loja: telas" → `apps/loja/src/__tests__`.
- **`docs/specs/002-hardening-sessao-isolamento.md`**, linha 45: troque `apps/loja/src/stores/storefront.ts` por `packages/store-core/src/storefront/storefront.ts`.

Para achar sobras: `grep -rn "apps/loja/src/stores/\(cart\|storefront\)\|pizza-builder/use" docs --include=*.md | grep -v "docs/specs/00[01]/"`. As tarefas das specs 000 e 001 são histórico e ficam como estão.

## Critérios de aceite (aceite da 003a, spec 003, 4.4)

- `git diff --stat -M main` mostra os quatro arquivos como renomeação.
- Todos os testes passam. A soma dos projetos `store-core` e `loja` é igual ao total da loja antes da T02. Anote os números no PR.
- `npm run e2e` passa **sem mudar nenhum arquivo em `e2e/`**.
- `npm run lint`, `npm run typecheck`, `npm run depcruise` e `npm run build` verdes.
- Nenhum arquivo `.css`, nenhum `<style>` e nenhum `<template>` mudaram: `git diff main --stat -- apps/loja/src/css` vazio, e nos `.vue` o diff só tem linhas de `import`.
- O roteiro de [`guides/demo-montador.md`](../../guides/demo-montador.md) funciona à mão, com os mesmos valores. Diga no PR que você o seguiu.

## Fora do escopo

Persistir o carrinho (T05). Mudar o `storefront` para receber o host em vez de ler `location.hostname`: o comportamento fica igual.
