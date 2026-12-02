# T03 — `usePizzaBuilder` e o carrinho

> Spec 003: seção 4.1 · README: ajustes 1, 2 e 4 · Depende de: T02 · Modelo: Haiku ou Sonnet

## Objetivo

As regras do montador e o carrinho mudam para o `store-core`, com os testes deles. Mesma regra da T02: `git mv`, **nenhuma linha de lógica e nenhuma asserção mudam**.

## Arquivos

| De | Para |
|---|---|
| `apps/loja/src/modules/pizza-builder/usePizzaBuilder.ts` | `packages/store-core/src/pizza-builder/usePizzaBuilder.ts` |
| `apps/loja/src/stores/cart.ts` | `packages/store-core/src/cart/cart.ts` |
| `apps/loja/src/__tests__/usePizzaBuilder.test.ts` | `packages/store-core/test/usePizzaBuilder.test.ts` |
| `apps/loja/src/__tests__/cart.test.ts` | `packages/store-core/test/cart.test.ts` |

`apps/loja/src/stores/index.ts` **fica**: é o boot do Pinia no Quasar.

## Passo a passo

### 1. Mover e ajustar os imports dos arquivos movidos

Imports relativos ganham `.js` (README, ajuste 4). Nos testes:

```ts
// test/usePizzaBuilder.test.ts
import { usePizzaBuilder } from '../src/index.js';
import { DEMO_CATALOG, FLAVOR, GROUP, ITEM, SIZE } from '../testing/index.js';

// test/cart.test.ts
import { useCartStore } from '../src/index.js';
import { DEMO_CATALOG, FLAVOR, ITEM, SIZE } from '../testing/index.js';
```

O comentário da primeira linha do `usePizzaBuilder.test.ts` diz "(tarefa 001/T08)". Mantenha.

### 2. `src/index.ts`

Acrescente, em ordem alfabética do caminho:

```ts
export { useCartStore, type CartItem } from './cart/cart.js';
export {
  usePizzaBuilder,
  type Breakdown,
  type GroupCost,
  type PizzaBuilder,
} from './pizza-builder/usePizzaBuilder.js';
```

E em `test/index.test.ts` acrescente `'useCartStore'` e `'usePizzaBuilder'` à lista (os `type` não aparecem em `Object.keys`).

### 3. Imports na loja

| Arquivo | Antes | Depois |
|---|---|---|
| `modules/pizza-builder/components/BuilderFooter.vue` | `type Breakdown` de `'../usePizzaBuilder'` | junto ao import de `'@foodflow/store-core'` que já existe |
| `modules/pizza-builder/components/BuilderSummary.vue` | `type PizzaBuilder` de `'../usePizzaBuilder'` | `'@foodflow/store-core'` |
| `modules/pizza-builder/components/FlavorPicker.vue` | `type PizzaBuilder` de `'../usePizzaBuilder'` | junto ao import de `'@foodflow/store-core'` |
| `modules/pizza-builder/components/OptionGroupPicker.vue` | `type PizzaBuilder` de `'../usePizzaBuilder'` | junto ao import de `'@foodflow/store-core'` |
| `modules/pizza-builder/components/CartBar.vue` | `'../../../stores/cart'` | junto ao import de `'@foodflow/store-core'` |
| `modules/pizza-builder/pages/BuilderPage.vue` | `'../usePizzaBuilder'` | `'@foodflow/store-core'` |
| `modules/pizza-builder/useAddToCart.ts` | `'../../stores/cart'` e `'./usePizzaBuilder'` | `'@foodflow/store-core'` (a T04 move este arquivo) |
| `__tests__/BuilderSummary.test.ts` | `'../modules/pizza-builder/usePizzaBuilder'` | `'@foodflow/store-core'` |
| `__tests__/StorePage.test.ts` | `'../stores/cart'` | `'@foodflow/store-core'` |
| `__tests__/useAddToCart.test.ts` | `'../modules/pizza-builder/usePizzaBuilder'` e `'../stores/cart'` | `'@foodflow/store-core'` |

Para conferir: `grep -rn "usePizzaBuilder'\|stores/cart" apps/loja/src` não pode achar nada.

**Cuidado com o Pinia:** a loja e os testes precisam usar o mesmo `useCartStore`, o do pacote. Se sobrar um import do caminho antigo, o build quebra, porque o arquivo não existe mais. Não recrie o arquivo na loja.

### 4. Uma desconfiança que vale conferir

O `vue` e o `pinia` precisam ser a mesma cópia para a loja e para o pacote: um store definido com outra cópia do Pinia não enxerga o Pinia instalado pelo app. Confira:

```
ls node_modules/pinia node_modules/vue                       # existem na raiz
ls apps/loja/node_modules/pinia packages/store-core/node_modules/pinia 2>/dev/null   # não podem existir
```

Se existirem cópias locais, alinhe as versões no `package.json` do pacote com as da loja e rode `npm install` de novo.

## Critérios de aceite

- `git diff --stat -M main` mostra os quatro arquivos como renomeação.
- `npx vitest run --project store-core` passa, com os testes do montador e do carrinho.
- `npx vitest run --project loja` passa. O total dos dois projetos é igual ao da loja antes da T02. Anote os números no PR.
- `npm run typecheck` e `npm run depcruise` verdes.
- `npm run build` verde (o Vite resolve o pacote e os imports com `.js`).
- O diff dos quatro arquivos movidos só tem linhas de import.

## Fora do escopo

`storefront.ts` e `useAddToCart.ts` (T04). Persistir o carrinho (T05): o comentário "Carrinho só em memória" continua valendo e não muda aqui.
