# T07 — `store-core`: carrinho misto, produtos, esgotado no montador e destaques

> Spec [004](../004-catalogo-geral.md): seção 10.1, D6, D9, D12, decisão 91 · Depende de: T06b · Modelo: Sonnet · **Revisão Opus: sim**

## Objetivo

O núcleo da loja passa a:

- carregar o catálogo de produtos;
- montar a escolha de um produto;
- confirmar o preço com o servidor antes de pôr o produto no carrinho;
- guardar pizzas e produtos no mesmo carrinho;
- impedir sabor e opção esgotados no montador;
- listar os destaques.

As telas que usam isso são da T08. Nesta tarefa, a loja só muda numa linha do `CartBar`, para continuar compilando.

## Arquivos

```
packages/api-client/src/public.ts                     + getProductCatalog, quoteProduct
packages/api-client/__tests__/endpoints.test.ts       + os dois endpoints
packages/store-core/package.json                      + "@foodflow/product-pricing": "*"
packages/store-core/tsconfig.json                     + referência ao product-pricing
.dependency-cruiser.cjs                               store-core-only-allowed aceita product-pricing
tools/depcruise/fixtures/packages/store-core/src/imports-allowed.ts   + um import do product-pricing
packages/store-core/src/cart/cart.ts                  CartItem com kind; addProduct
packages/store-core/src/cart/storage.ts               schema com os dois tipos
packages/store-core/src/storefront/storefront.ts      + products, reloadProducts
packages/store-core/src/pizza-builder/usePizzaBuilder.ts   esgotado
packages/store-core/src/product/useProductBuilder.ts  novo
packages/store-core/src/product/useAddProduct.ts      novo
packages/store-core/src/menu/featured.ts              novo: featuredItems
packages/store-core/src/index.ts                      + exports
packages/store-core/testing/product-fixture.ts        novo: DEMO_PRODUCT_CATALOG
packages/store-core/testing/fake-api.ts               rota padrão do catálogo de produtos
packages/store-core/testing/index.ts                  + export
packages/store-core/test/useProductBuilder.test.ts    novo
packages/store-core/test/useAddProduct.test.ts        novo
packages/store-core/test/cart.mixed.test.ts           novo
packages/store-core/test/featured.test.ts             novo
packages/store-core/test/usePizzaBuilder.soldout.test.ts   novo
packages/store-core/test/storefront.test.ts           (ver "Testes que mudam")
packages/store-core/test/useAddToCart.test.ts         (ver "Testes que mudam")
apps/loja/src/modules/pizza-builder/components/CartBar.vue   uma linha
```

## `api-client`

```ts
getProductCatalog: (host: string) =>
  request(`${storePath(host)}/products/catalog`, PublicProductCatalog),
quoteProduct: (host: string, input: ProductItemInput) =>
  request(`${storePath(host)}/products/quote`, ProductQuote, { method: 'POST', body: input }),
```

## Carrinho (decisão 91)

```ts
export type CartItem =
  | { id: string; kind: 'pizza'; sizeName: string; quote: PizzaQuote }
  | { id: string; kind: 'product'; quote: ProductQuote };
```

- O `add(sizeName, quote)` continua sendo o da pizza, com o mesmo nome e os mesmos argumentos, e grava `kind: 'pizza'`.
- `addProduct(quote: ProductQuote)` é novo.
- O `count`, o `totalCents` e o `remove` valem para os dois tipos.

**`storage.ts`:** o schema salvo aceita os dois tipos. Um item **sem `kind`** é pizza, o formato da 003-T05:

```ts
const PizzaItem = z.object({
  id: z.string().min(1),
  kind: z.literal('pizza').default('pizza'),
  sizeName: z.string(),
  quote: PizzaQuote,
});
const ProductItem = z.object({ id: z.string().min(1), kind: z.literal('product'), quote: ProductQuote });
// items: z.array(z.union([ProductItem, PizzaItem]))
```

A chave continua `ff.cart.v1`, e as regras da 003-T05 (24 h, descarte do que não presta, falha silenciosa) não mudam.

**`CartBar.vue`:** a linha `<p class="cart__size">{{ item.sizeName }}</p>` ganha `v-if="item.kind === 'pizza'"`. É a única mudança na loja. O `summary` do produto já traz a variação.

## `storefront`

- Ganha `products` (`shallowRef<PublicProductCatalog | null>`).
- O `load()` busca loja, pizza e produtos no mesmo `Promise.allSettled`. Só fica `ready` com os três, e um `404` em qualquer um dá `not-found`.
- `reloadProducts()` espelha o `reloadCatalog()`.

**`fake-api.ts`:** quando nenhuma rota do teste casa com uma URL terminada em `/products/catalog`, o `fakeApi` responde `json({ categories: [], optionGroups: [] })` em vez de reprovar. As rotas do teste continuam tendo precedência. Assim os testes atuais da loja e do `store-core`, que não conhecem produtos, continuam valendo. Escreva o porquê num comentário.

## `useProductBuilder(catalog: Ref<PublicProductCatalog>, productId: string)`

| Membro | O que faz |
|---|---|
| `product`, `groups` | `findProduct` e `groupsOf` do `product-pricing` |
| `variantId` | Começa na **primeira variação não esgotada**, ou `''` se não houver |
| `selectVariant(id)` | Ignora uma variação inexistente ou esgotada |
| `options` | `ReadonlySet<string>` das opções escolhidas |
| `toggleOption(itemId)` | Liga ou desliga. Ignora uma opção inexistente ou esgotada ao ligar. Num grupo com `maxSelect = 1`, troca a anterior. Com o máximo atingido, não liga. Desligar sempre pode. Grupo obrigatório **não** é pré-selecionado |
| `input` | `ProductItemInput`, com as opções **na ordem do catálogo** (grupos do produto e, dentro, a ordem do grupo) e `quantity: 1` |
| `result` | `quoteProduct(catalog, input)`: só para exibir |
| `orderable` | `isOrderable(catalog, productId)` (D6) |
| `pruneUnavailable()` | Depois de recarregar: se a variação sumiu ou esgotou, vai para a primeira disponível. Tira as opções que sumiram ou esgotaram |

## `useAddProduct(builder)`

O molde é o [`useAddToCart`](../../../packages/store-core/src/pizza-builder/useAddToCart.ts), com as mesmas mensagens e os mesmos desfechos (`added`, `price-changed`, `catalog-changed`, `failed`):

- cota no servidor com `api.quoteProduct(location.hostname, input)`;
- se o `unitPriceCents` bate com o local, faz `cart.addProduct(quote)` com o quote **do servidor**;
- se o preço é diferente, `reloadProducts()` e `pruneUnavailable()`, e o desfecho é `price-changed`;
- um `422`, qualquer código, inclusive os `*_sold_out`, dá recarregar, podar e `catalog-changed`.

Não extraia código comum com o `useAddToCart`: os dois ficam lado a lado, como estão.

## Esgotado no montador de pizza (D9)

No `usePizzaBuilder`:

- `canAddFlavor(flavorId): boolean`, novo e exportado no retorno: `false` se o sabor não existe ou está esgotado. O `addFlavor` não faz nada quando ele é `false`.
- O `initialFlavorId` (`?sabor=`) de um sabor esgotado não entra.
- O `toggleOption` não **liga** uma opção esgotada.
- O `withRequiredDefaults` não escolhe uma opção esgotada como padrão grátis.
- O `pruneMissing` também tira os sabores esgotados e as opções esgotadas.

O `useAddToCart` não muda: um `422 flavor_sold_out` já cai em `catalog-changed`, recarrega e chama o `pruneMissing`.

## `featuredItems(pizza, products)` (D12)

```ts
export type FeaturedItem =
  | { kind: 'flavor'; flavor: PublicPizzaCatalog['flavors'][number] }
  | { kind: 'product'; product: CatalogProduct };
export function featuredItems(pizza: PublicPizzaCatalog | null, products: PublicProductCatalog | null): FeaturedItem[];
```

Primeiro os sabores com `featured`, na ordem do catálogo de pizza. Depois os produtos com `featured`, na ordem das categorias e, dentro delas, na dos produtos. Os esgotados continuam na lista (a T08 mostra o selo).

## Exports novos no `index.ts`

`useProductBuilder`, `ProductBuilder`, `useAddProduct`, `AddProduct`, `featuredItems`, `FeaturedItem` e o tipo `CartItem` novo. Do `product-pricing`, reexporte `isOrderable` e `fromPriceCents as productFromPriceCents`, porque o `fromPriceCents` da pizza já existe com esse nome.

## Testes que mudam

Só estes podem mudar de asserção:

1. `storefront.test.ts`:
   - "chama as duas rotas…": passa a esperar as três URLs, com a de produtos;
   - "não chama de novo…": `toHaveBeenCalledTimes(3)`.
2. `useAddToCart.test.ts`, "mesmo preço…": a linha `cart.items.map((item) => [item.sizeName, item.quote])` não compila com a união. Ela vira `expect(cart.items).toEqual([{ id: expect.any(String), kind: 'pizza', sizeName: 'Média', quote }])`.

Se outro teste precisar mudar de asserção, **pare e relate**.

## Critérios de aceite

Os critérios S1 a S12 estão na [seção 14.3 da spec](../004-catalogo-geral.md). O fixture `DEMO_PRODUCT_CATALOG` tem o mesmo cardápio do seed (seção 12 da spec), mais um X-Bacon com Ponto (1–1) e Adicionais (0–2), como o fixture da T02. Use os mesmos nomes e preços.

| # | Caso | Esperado | Arquivo |
|---|---|---|---|
| S1 | Builder do X-Bacon | Variação única escolhida, grupo Ponto vazio, `result.ok` falso. Com a Lata esgotada, o builder da Coca-Cola começa no 2 L | `useProductBuilder` |
| S2 | Escolher "Ao ponto" depois de "Mal passado" | Só "Ao ponto" | `useProductBuilder` |
| S3 | Adicionais (0–2) com Cheddar e Ovo: ligar Bacon | Não entra | `useProductBuilder` |
| S3b | Ligar uma opção esgotada · escolher uma variação esgotada | Ignorado nos dois | `useProductBuilder` |
| S3c | `input` depois de tocar Ovo, Cheddar e Ao ponto | As opções na ordem do catálogo | `useProductBuilder` |
| S4 | "Adicionar" com o mesmo preço | `added`. O carrinho guarda o quote do servidor (um `summary` diferente prova a origem) com `kind: 'product'` | `useAddProduct` |
| S5 | Preço diferente | `price-changed`, `reloadProducts` chamado (`products/catalog` nas URLs), e o carrinho vazio | `useAddProduct` |
| S6 | `422 variant_sold_out`, e o recarregado com a Lata esgotada | `catalog-changed`, e a variação passa para o 2 L | `useAddProduct` |
| S6b | Falha de rede | `failed`, com a mensagem de falha, e o carrinho vazio | `useAddProduct` |
| S7 | Uma pizza e um produto; recarregar (Pinia novo) | Os dois voltam, com o `kind` certo, e o `totalCents` é a soma | `cart.mixed` |
| S8 | `ff.cart.v1` com um item no formato da 003-T05 (sem `kind`) | Lido como pizza | `cart.mixed` |
| S9 | Calabresa esgotada | `canAddFlavor` falso, e o `addFlavor` não a põe | `usePizzaBuilder.soldout` |
| S9b | `?sabor=` da Calabresa esgotada · opção grátis esgotada num grupo obrigatório | Não entra · não é pré-selecionada | `usePizzaBuilder.soldout` |
| S10 | Sabor esgota entre o carregamento e o "Adicionar": `422 flavor_sold_out` e o recarregado com a Calabresa esgotada | `catalog-changed`, e a Calabresa sai da pizza | `usePizzaBuilder.soldout` |
| S11 | `featuredItems` com a Calabresa e a Coca-Cola em destaque | `[flavor Calabresa, product Coca-Cola]`. Com `null` em um dos dois, só o outro | `featured` |
| S12 | `storefront` com `404` no catálogo de produtos | `not-found` | `storefront` |
| S13 | `storefront.load()` | `products` preenchido. `reloadProducts()` troca só os produtos | `storefront` |

**Mais:**

- O `depcruise` passa, com o `product-pricing` aceito no `store-core` e o fixture da regra atualizado.
- Todos os testes atuais passam, fora os dois listados acima. Inclui os testes de tela da loja, que dependem da rota padrão do `fakeApi`.
- `npm run e2e` verde, com o montador sem mudança.

## Fora do escopo

- As telas (destaques, categorias, diálogo, selos): T08.
- Quantidade, edição no carrinho, checkout: depois (seção 16 da spec).

## Ao terminar

Relatório da etapa 5, com:

- os critérios S1 a S13 (com os casos b e c), um a um;
- os dois testes que mudaram, com o antes e o depois;
- a saída do e2e;
- qualquer desvio, com o motivo.

Commit local, sem push.
