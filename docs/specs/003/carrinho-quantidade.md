# `carrinho/quantidade` — Quantidade no produto e no carrinho, remover com desfazer

> Spec [003](../003-loja-standard.md) v2: seção 6.6 · Decisões 76 e 102 · Depende de: nada · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/carrinho-quantidade` · Commit: `feat(store-core): quantidade no produto e no carrinho (carrinho/quantidade)`
> Escrita contra a `main` em `58ca270`, depois do merge da spec v2 (PR #102).

## Objetivo

Dar ao núcleo da loja as regras que as telas do Balcão vão usar: escolher a quantidade do produto simples antes de adicionar, mudar a quantidade de um item no carrinho (com o preço confirmado pelo servidor) e desfazer uma remoção. Só regra: nenhuma tela muda nesta tarefa.

## O que já existe

- O contrato aceita `quantity` de 1 a 50 em `PizzaItemInput` e `ProductItemInput` (`packages/contracts/src/pizza.ts` e `product.ts`). Os dois motores de preço já multiplicam (`totalCents = unitPriceCents * quantity`).
- Hoje a loja sempre envia 1: `usePizzaBuilder.ts` e `useProductBuilder.ts` escrevem `quantity: 1`.
- O checkout já recota cada item pelo servidor (`useCheckout.ts`, `requote`) e grava com `cart.updateQuote`.

## Arquivos

```
packages/store-core/src/cart/cart.ts                    remove devolve o removido; restore; replaceItem
packages/store-core/src/cart/useCartQuantity.ts         novo
packages/store-core/src/product/useProductBuilder.ts    quantity e setQuantity
packages/store-core/src/index.ts                        exporta useCartQuantity e MAX_ITEM_QUANTITY
packages/store-core/test/cart.test.ts                   casos novos (sem mudar os de hoje)
packages/store-core/test/useCartQuantity.test.ts        novo
packages/store-core/test/useProductBuilder.test.ts      casos novos (sem mudar os de hoje)
packages/store-core/test/index.test.ts                  a lista de exports
```

## Contrato

**`cart.ts`** (o resto fica como está):

```ts
/** Tira o item e devolve o que saiu, com a posição, para o Desfazer. */
function remove(id: string): { item: CartItem; index: number } | null;
/** Põe de volta na posição (ou no fim, se a lista encurtou). Não duplica: se o id já está, não faz nada. */
function restore(item: CartItem, index: number): void;
/** Troca a entrada e a cotação de um item, mantendo o id e a posição. */
function replaceItem(id: string, input: CartItem['input'], quote: CartItem['quote']): void;
```

O `kind` do item não muda no `replaceItem`. Se a entrada não combinar com o `kind`, é erro de quem chama: o TypeScript resolve com uma sobrecarga ou com um tipo genérico, do jeito mais simples que compile sem `as` fora do próprio `cart.ts`.

**`useCartQuantity.ts`**, no molde do `useAddProduct.ts` (`createApiClient()`, `useCartStore()`):

```ts
/** O limite do contrato (z.number().max(50) em PizzaItemInput e ProductItemInput). */
export const MAX_ITEM_QUANTITY = 50;

export type QuantityOutcome = 'changed' | 'unchanged' | 'unavailable' | 'failed';

export function useCartQuantity(): {
  /** Ids dos itens com recotação em andamento. */
  pending: Readonly<Ref<ReadonlySet<string>>>;
  /** Mensagem do último erro, por id do item. Some na próxima mudança daquele item. */
  errors: Readonly<Ref<Readonly<Record<string, string>>>>;
  change(id: string, quantity: number): Promise<QuantityOutcome>;
};
```

`change`:

1. Limita a quantidade a `1..MAX_ITEM_QUANTITY`. Se o item não existe, se a quantidade limitada é igual à atual ou se já há recotação desse item em andamento: devolve `'unchanged'` sem chamar a API.
2. Marca o id em `pending`, apaga o erro dele e cota a entrada nova (`{ ...item.input, quantity }`) com `api.quotePizza` ou `api.quoteProduct`, pelo `location.hostname`, como o `useAddProduct`.
3. Deu certo: `cart.replaceItem(id, entradaNova, quote)` e `'changed'`. O preço é o do servidor, mesmo que tenha mudado.
4. `ApiError` 422: o carrinho não muda, a mensagem é "Este item mudou no cardápio. Remova e adicione de novo." e o desfecho é `'unavailable'`.
5. Outro erro: o carrinho não muda, a mensagem é "Não foi possível mudar a quantidade. Tente de novo." e o desfecho é `'failed'`.
6. Sempre: tira o id de `pending`.

Se o item sair do carrinho durante a recotação, o resultado é descartado (o `replaceItem` de um id que não existe não faz nada) e o desfecho é `'unchanged'`.

**`useProductBuilder.ts`**: `quantity` (somente leitura, começa em 1) e `setQuantity(n)`, que limita a `1..MAX_ITEM_QUANTITY`. O `input.quantity` passa a ser a `quantity`. Importe a constante de `../cart/useCartQuantity.js`.

O `usePizzaBuilder` **não** muda: a pizza entra com 1, e a quantidade dela muda no carrinho.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| Q1 | `remove` de um item no meio · de um id que não existe | `{ item, index: 1 }` e o carrinho sem ele · `null` |
| Q2 | `restore` depois do `remove` | O item volta na mesma posição, com o mesmo id, e o carrinho salvo no aparelho o tem de novo |
| Q3 | `restore` com o id já no carrinho · com um índice maior que a lista | Nada muda · o item vai para o fim |
| Q4 | `change(id, 3)` num produto de R$ 12,00 | Chamou `POST` de cotação com `quantity: 3`; o item tem `input.quantity` 3 e o `totalCents` do servidor; mesmo id e posição; `'changed'` |
| Q5 | `change` numa pizza | Usa a cotação de pizza; o `sizeName` continua o mesmo |
| Q6 | `change(id, 0)` · `change(id, 99)` | Cota com 1 · com 50 (ou `'unchanged'` se já era esse o valor) |
| Q7 | `change` com a mesma quantidade · com uma recotação do mesmo item em andamento | `'unchanged'`, sem chamada à API |
| Q8 | Durante a recotação | O id está em `pending`; depois, não está |
| Q9 | Servidor responde 422 · 500 | Carrinho igual ao de antes; `errors[id]` com a mensagem de cada caso; `'unavailable'` · `'failed'` |
| Q10 | Item removido enquanto a recotação está em andamento | O carrinho continua sem ele; `'unchanged'` |
| Q11 | `useProductBuilder`: `setQuantity(2)` · `setQuantity(0)` · `setQuantity(51)` | `input.quantity` 2 e `result.quote.totalCents` o dobro do unitário · 1 · 50 |
| Q12 | `MAX_ITEM_QUANTITY` contra o contrato | `ProductItemInput.safeParse` e `PizzaItemInput.safeParse` aceitam 50 e recusam 51 |
| Q13 | `npm run e2e` | Passa sem mudança |

Use o `fakeApi` de `@foodflow/store-core/testing`, como o `useAddProduct.test.ts`. Para "em andamento", a rota falsa devolve uma promessa que o teste resolve depois.

### Testes que mudam

- `packages/store-core/test/index.test.ts`: acrescentar `useCartQuantity` e `MAX_ITEM_QUANTITY` à lista (e, se a `loja/tema` já estiver na `main`, manter o que ela acrescentou).

Nenhum outro. Quem chama `cart.remove` hoje (`CartBar.vue` e `useCheckout.ts`) ignora o retorno; confira que continuam compilando sem mudança. Se outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- Mostrar a quantidade e os botões nas telas (`loja/produto` e `loja/carrinho`).
- O toast com Desfazer (`loja/componentes-camadas` e `loja/carrinho`).
- Quantidade no montador.

## Ao terminar

Relatório da etapa 5: Q1 a Q13, um a um. Commit local, sem push.
