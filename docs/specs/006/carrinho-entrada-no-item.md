# `carrinho/entrada-no-item` — O item do carrinho guarda o que o cliente escolheu

> Spec [006](../006-pedido.md): seção 10.1, decisão 102 (ajusta a 91) · Depende de: nada · Modelo: Haiku · Revisão Opus: não
> Branch: `feat/carrinho-entrada-no-item` · Commit: `feat(carrinho): item guarda a entrada; chave ff.cart.v2 (carrinho/entrada-no-item)`
> Pode correr em paralelo com `pedidos/migration` e `pedidos/contratos`: não mexem nos mesmos arquivos.

## Objetivo

Hoje o item do carrinho guarda só a cotação (`PizzaQuote` ou `ProductQuote`), e o `PizzaQuote` não tem `sizeId`. Sem isso, o checkout não consegue mandar ao servidor o que o cliente escolheu. O item passa a guardar também a **entrada** que gerou a cotação, e o carrinho muda de chave: `ff.cart.v2`. O `ff.cart.v1` é apagado sem migrar (não há cliente real).

A loja fica igual para quem usa: nenhuma tela muda.

## Arquivos

```
packages/store-core/src/cart/cart.ts                  item com input; add e addProduct recebem a entrada
packages/store-core/src/cart/storage.ts               ff.cart.v2, input no schema, apaga o v1
packages/store-core/src/pizza-builder/useAddToCart.ts passa a entrada ao carrinho
packages/store-core/src/product/useAddProduct.ts      passa a entrada ao carrinho
packages/store-core/test/cart.test.ts                 muda (ver "Testes que mudam")
packages/store-core/test/cart.persist.test.ts         muda
packages/store-core/test/cart.mixed.test.ts           muda
packages/store-core/test/useAddToCart.test.ts         muda
packages/store-core/test/useAddProduct.test.ts        muda, se conferir o item salvo
```

## O que muda

### `cart.ts`

```ts
import type { PizzaItemInput, PizzaQuote, ProductItemInput, ProductQuote } from '@foodflow/contracts';

export type CartItem =
  | { id: string; kind: 'pizza'; sizeName: string; input: PizzaItemInput; quote: PizzaQuote }
  | { id: string; kind: 'product'; input: ProductItemInput; quote: ProductQuote };

function add(sizeName: string, input: PizzaItemInput, quote: PizzaQuote) { … }
function addProduct(input: ProductItemInput, quote: ProductQuote) { … }
```

`count`, `totalCents` e `remove` não mudam.

### `storage.ts`

- `CART_STORAGE_KEY = 'ff.cart.v2'`.
- Nova constante `LEGACY_CART_KEYS = ['ff.cart.v1']`. O `loadCart` apaga essas chaves **sempre**, antes de ler a v2, com o mesmo `try/catch` do `forget`.
- `PizzaItem` ganha `input: PizzaItemInput` e passa a exigir `kind: z.literal('pizza')`, **sem** o `.default('pizza')`: o item sem `kind` era do formato da 003-T05, que só existe na chave v1.
- `ProductItem` ganha `input: ProductItemInput`.
- O resto (validade de 24 h, descartar tudo se um item não prestar, `saveCart` apagando a chave com a lista vazia) fica igual.

### `useAddToCart.ts` e `useAddProduct.ts`

A entrada já é lida antes do envio (`const input = builder.input.value`). Ela é a que vai para o carrinho:

```ts
cart.add(sizeName, input, quote);   // useAddToCart
cart.addProduct(input, quote);      // useAddProduct
```

É a mesma entrada enviada à cotação, e não a do construtor depois da resposta: o cliente pode mexer na escolha enquanto espera.

## Testes que mudam

Só estes podem mudar de asserção. Se outro precisar, pare e relate.

| Arquivo | Mudança |
|---|---|
| `cart.test.ts` | As chamadas a `add` passam a entrada. As asserções de contagem e total ficam iguais |
| `cart.persist.test.ts` | `KEY = 'ff.cart.v2'`; as chamadas passam a entrada; o item malformado salvo ganha `kind` e `input` para continuar testando o que testava |
| `cart.mixed.test.ts` | `KEY = 'ff.cart.v2'`; as chamadas passam a entrada. O **S8** (item sem `kind` lido como pizza) sai e dá lugar ao K1 abaixo |
| `useAddToCart.test.ts` | O item esperado no carrinho ganha `input` (linha 79 hoje) |
| `useAddProduct.test.ts` | O mesmo, se conferir o item salvo |

## Critérios

| # | Caso | Esperado |
|---|---|---|
| K1 | `ff.cart.v1` salvo (com um item válido no formato antigo) e nada na v2 | O carrinho abre vazio, e a chave v1 foi apagada |
| K2 | Adicionar uma pizza e um produto pelos composables | O item salvo tem `input` igual ao enviado à cotação (o `body` do `fetch` falso) |
| K3 | Recarregar a página (novo `loadCart`) com os dois itens | Os dois voltam iguais, com `input` |
| K4 | Item salvo na v2 sem `input` | Descarta o carrinho inteiro, como hoje com item malformado |
| K5 | O carrinho do e2e do montador e o E5 | Passam sem mudança (`npm run e2e`) |

**Mais:** a loja fica idêntica. `CartBar.vue` não muda, porque continua lendo `sizeName` e `quote`.

## Fora do escopo

Checkout, quantidade e edição no carrinho, e qualquer tela.

## Ao terminar

Relatório da etapa 5: K1 a K5, um a um, e a saída do `npm run e2e`. Commit local, sem push.
