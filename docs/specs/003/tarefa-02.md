# T02 — Apoio de testes compartilhado, `format.ts` e `menu.ts`

> Spec 003: seção 4.1 · README: ajustes 2 a 5 · Depende de: T01 · Modelo: Haiku

## Objetivo

O cardápio de teste e o fetch falso passam a morar em `@foodflow/store-core/testing`. As duas peças mais simples (`format.ts` e `menu.ts`) mudam para o pacote, com o teste do `menu`. É só mudança de lugar: **nenhuma linha de lógica e nenhuma asserção mudam.**

## Use `git mv`

Mova os arquivos com `git mv`, e não copiando e apagando. Assim o PR aparece como renomeação, e o revisor só lê os imports.

## Arquivos

| De | Para |
|---|---|
| `apps/loja/src/__tests__/catalog-fixture.ts` | `packages/store-core/testing/catalog-fixture.ts` |
| `apps/loja/src/modules/pizza-builder/format.ts` | `packages/store-core/src/format.ts` |
| `apps/loja/src/modules/pizza-builder/menu.ts` | `packages/store-core/src/pizza-builder/menu.ts` |
| `apps/loja/src/__tests__/menu.test.ts` | `packages/store-core/test/menu.test.ts` |

Novos:

```
packages/store-core/testing/fake-api.ts     o fetch falso, tirado de helpers.ts (abaixo)
packages/store-core/testing/index.ts        a entrada do /testing
```

Alterados: `packages/store-core/src/index.ts`, `packages/store-core/test/index.test.ts`, `apps/loja/src/__tests__/helpers.ts` e os arquivos da loja que importam o que mudou (lista abaixo).

## Passo a passo

### 1. `testing/fake-api.ts`

Tire de `apps/loja/src/__tests__/helpers.ts` estes quatro, **sem mudar uma linha deles**, com o comentário de cada um: `json`, `apiError`, `FakeRoutes` e `fakeApi`. Os imports que eles usam são `expect`, `onTestFinished` e `vi`, de `vitest`.

Primeira linha do arquivo:

```ts
// O fetch falso dos testes da loja e do store-core. Só o fetch é falso: o api-client é o de verdade.
```

### 2. `apps/loja/src/__tests__/helpers.ts`

Fica com o que monta tela: `settle`, `mountPage`, `all`, `get` e `text`. Para não mudar o import dos testes da loja, ele reexporta o fetch falso. Logo depois dos imports:

```ts
export { apiError, fakeApi, json, type FakeRoutes } from '@foodflow/store-core/testing';
```

Tire de lá os imports que deixaram de ser usados (o `vi` e o `onTestFinished`, se nada mais os usar). O lint reprova import sobrando.

### 3. `testing/index.ts`

```ts
// Apoio de testes compartilhado: só para arquivos de teste (regra store-core-public-entry).
export * from './catalog-fixture.js';
export * from './fake-api.js';
```

### 4. Imports com `.js` (ajuste 4)

Nos arquivos movidos para o pacote, todo import relativo ganha `.js`. Por exemplo, em `test/menu.test.ts`:

```ts
import { fromPriceCents, maxFlavorsOf, tierBadge } from '../src/index.js';
import { DEMO_CATALOG, TIER } from '../testing/index.js';
```

Os testes do pacote importam pela `src/index.js`, como os do `pizza-pricing`.

### 5. `src/index.ts`

```ts
// O comportamento da loja, sem visual (spec 003, seção 4; decisão 76). Um front da loja
// importa daqui e só daqui; nenhum .vue e nenhum CSS entram neste pacote.
export { formatCents } from './format.js';
export { fromPriceCents, maxFlavorsOf, tierBadge } from './pizza-builder/menu.js';
```

### 6. `test/index.test.ts`

Troque o teste da T01 por este. Ele falha quando alguém expõe algo sem querer:

```ts
import { describe, expect, it } from 'vitest';
import * as core from '../src/index.js';

describe('entrada pública do store-core', () => {
  it('expõe só o que a loja usa', () => {
    expect(Object.keys(core).sort()).toEqual(
      ['formatCents', 'fromPriceCents', 'maxFlavorsOf', 'tierBadge'].sort(),
    );
  });
});
```

As tarefas T03 e T04 acrescentam nomes a essa lista.

### 7. Imports na loja

Troque o import dos arquivos que mudaram. Em todos, o novo import é `@foodflow/store-core`, ou `@foodflow/store-core/testing` para o cardápio de teste:

| Arquivo | Antes | Depois |
|---|---|---|
| `modules/pizza-builder/components/BuilderFooter.vue` | `'../format'` | `'@foodflow/store-core'` |
| `modules/pizza-builder/components/CartBar.vue` | `'../format'` | `'@foodflow/store-core'` |
| `modules/pizza-builder/components/FlavorMenuList.vue` | `'../format'` e `'../menu'` | um import só de `'@foodflow/store-core'` |
| `modules/pizza-builder/components/FlavorPicker.vue` | `'../format'` e `'../menu'` | um import só de `'@foodflow/store-core'` |
| `modules/pizza-builder/components/OptionGroupPicker.vue` | `'../format'` | `'@foodflow/store-core'` |
| `pages/StorePage.vue` | `'../modules/pizza-builder/menu'` | `'@foodflow/store-core'` |
| `__tests__/*.test.ts` que importam `'./catalog-fixture'` | `'./catalog-fixture'` | `'@foodflow/store-core/testing'` |

Para achar todos: `grep -rn "catalog-fixture\|/format'\|/menu'" apps/loja/src`. No fim, esse grep não pode achar nada.

## Critérios de aceite

- `git diff --stat -M main` mostra os quatro arquivos como renomeação (`=>`).
- `npx vitest run --project store-core` passa, com o `menu.test.ts` e o `index.test.ts`.
- `npx vitest run --project loja` passa, com o mesmo número de testes de antes **menos** os do `menu.test.ts`. Anote os dois números no PR.
- `npm run depcruise` verde, e `npm run typecheck` verde (inclui o `vue-tsc` da loja).
- O diff de `menu.ts`, `format.ts`, `menu.test.ts` e `catalog-fixture.ts` só tem linhas de import.

## Fora do escopo

`usePizzaBuilder`, carrinho, `storefront` e `useAddToCart` (T03 e T04). `colors.ts` e `geometry.ts` ficam na loja: são visuais (spec 003, 4.1).
