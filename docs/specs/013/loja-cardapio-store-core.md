# `loja/cardapio-store-core`: o `store-core` lendo o cardápio novo

> Spec [013](../013-cardapio-unificado.md): seções 4.3, 4.5, 4.6, 9 e as decisões 175 e 176. Critérios: C5, C6 e C9 na parte do `store-core`.
> Depende de: `cardapio/api-publica` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/loja-cardapio-store-core` · Commit: `feat(store-core): cardápio novo, montadores e carrinho com o item novo (loja/cardapio-store-core)`
> Primeira metade da tarefa 9 do README (`loja/cardapio-unificado`), que virou 9a (esta) e 9b (`loja/cardapio-telas`).

## Objetivo

O `store-core` ganha o que a loja precisa para vender pelo cardápio novo:
- a leitura do `PublicMenu`;
- os dois montadores: o de tamanho e partes, e o de variação e combo;
- o "adicionar ao carrinho" do item novo;
- o carrinho e o checkout com o `kind: 'item'`.

As telas da loja **não mudam** nesta tarefa: elas trocam na 9b. O que existe hoje para pizza e produto continua funcionando (convivência). Os montadores novos são **novos arquivos**, sem mexer nos de hoje. A `cardapio/remover-antigos` apaga os antigos.

## Moldes

Copie a regra, troque os tipos:

| Novo | Molde |
|---|---|
| `menu-builder/useSizedBuilder.ts` | `pizza-builder/usePizzaBuilder.ts` (tamanho padrão, partes, troca de tamanho com `mustRemove`, opções por parte, prévia, `prune` depois de recarregar) |
| `menu-builder/useVariantBuilder.ts` | `product/useProductBuilder.ts` |
| `menu-builder/useAddMenuItem.ts` | `pizza-builder/useAddToCart.ts` e `product/useAddProduct.ts` (cotação no servidor, recarregar o cardápio no `422` de esgotado, mensagens) |
| `menu-builder/menu.ts` | `pizza-builder/menu.ts` e `menu/featured.ts` |
| testes | `usePizzaBuilder.test.ts`, `usePizzaBuilder.soldout.test.ts`, `useProductBuilder.test.ts`, `useAddToCart.test.ts`, `useAddProduct.test.ts`, `featured.test.ts` e `menu.test.ts` |

## Arquivos

```
packages/store-core/package.json                        "@foodflow/menu-pricing": "*"
packages/store-core/src/storefront/storefront.ts        menu + reloadMenu
packages/store-core/src/menu-builder/menu.ts            novo
packages/store-core/src/menu-builder/useSizedBuilder.ts novo
packages/store-core/src/menu-builder/useVariantBuilder.ts novo
packages/store-core/src/menu-builder/useAddMenuItem.ts  novo
packages/store-core/src/cart/cart.ts                    kind 'item'
packages/store-core/src/cart/storage.ts                 kind 'item' e chave v3
packages/store-core/src/cart/useCartQuantity.ts         kind 'item'
packages/store-core/src/checkout/form.ts                kind 'item'
packages/store-core/src/checkout/useCheckout.ts         kind 'item'
packages/store-core/src/index.ts                        exports novos
packages/store-core/testing/catalog-fixture.ts          um PublicMenu de apoio (ou testing/menu-fixture.ts)
packages/store-core/test/*.test.ts                      novos (abaixo)
.dependency-cruiser.cjs                                 o store-core pode importar menu-pricing
apps/loja/src/modules/checkout/components/OrderSummary.vue  só o necessário para o typecheck (abaixo)
```

## Regras

**`storefront.ts`:**
- `menu = shallowRef<PublicMenu | null>(null)`, carregado junto com o que existe hoje, por `api.getMenu(host)`.
- Uma falha no cardápio novo **não** derruba a loja nesta tarefa, porque as telas ainda leem o antigo. Guarde `null` e siga.
- `reloadMenu()`, como o `reloadProducts()`.

**`menu.ts`:**
- `productOf(menu, productId)`: devolve `{ category, product, grid }`, com `grid` nulo sem grade.
- `isDivisible(grid)`: algum tamanho com `maxParts > 1`.
- `fromPriceCents(product)`: o menor preço entre `prices` ou `variants` não esgotadas. `null` se não houver.
- `featuredProducts(menu)`: os produtos com `featured` de todas as categorias, na ordem das categorias e depois na do `compareProducts`.
- `groupsOfItem(menu, owners)`: os grupos na ordem do `quoteItem` (4.5). Exporte do `menu-pricing` a função que o `quoteItem` já usa, em vez de copiar; ajuste o `index.ts` dele.

**`useSizedBuilder(menu, productId)`:**
- A grade é a da categoria do produto. O tamanho padrão segue a regra do `usePizzaBuilder`.
- As partes começam com o produto na posição 0.
- `addPart(productId)` e `removePart(position)`: só com produtos de categorias da mesma grade, e respeitando "misturar categorias" (a regra do `quoteItem`).
- Trocar de tamanho com mais partes que o novo máximo devolve `mustRemove`, como hoje.
- Opções: os grupos do item. Escolha por parte só em grupo com `allowPerPart`.
- Prévia com o `quoteItem` local. `input()` devolve um `SizedItemInput`, com `quantity: 1`.
- `prune()` depois de recarregar o cardápio, como hoje.
- `partLabel` e `partLabelPlural` da grade expostos, para as telas.

**`useVariantBuilder(menu, productId)`:**
- Variação padrão: a primeira não esgotada. Com uma variação só, ela já vem escolhida.
- Grupos e escolhas como no `useProductBuilder`. A opção de combo vem pronta do servidor: o nome composto, o `soldOut` e o acréscimo em `priceCents`.
- Prévia com o `quoteItem`. `input()` devolve um `VariantItemInput`.

**`useAddMenuItem(builder)`:**
- Molde dos dois de hoje.
- Cota no servidor (`api.quoteMenuItem`) e adiciona ao carrinho com a cotação do servidor.
- Num `422` de esgotado (`product_sold_out`, `variant_sold_out` ou `option_sold_out`): recarrega o cardápio, chama o `prune` do montador e mostra a mensagem, como hoje.

**Carrinho** (decisão 176):
- O `CartItem` ganha `{ id, kind: 'item', input: MenuItemInput, quote: MenuQuote }`, com `addItem(input, quote)`.
- O `replace` existente aceita o item novo, e o `kind` não muda.
- `storage.ts` ganha o item novo no schema. A chave passa a **`ff.cart.v3`**, porque a v2 já existe hoje. A v2 entra nas `LEGACY_CART_KEYS`, com a v1. O carrinho salvo nas chaves antigas é descartado (decisão 176: não há cliente real).
- `useCartQuantity`: o item novo segue a regra do produto.

**Checkout:** `form.ts` e `useCheckout.ts` mandam o item novo como `{ kind: 'item', input }`. O rótulo do item no resumo é o `quote.label`, como o `sizeName` da pizza.

**`OrderSummary.vue`:** só o necessário para o typecheck passar com o tipo novo. Mostre `quote.label` quando o item for `'item'` e tiver rótulo. Nada de layout novo.

## Testes

- **`useSizedBuilder.test.ts`:** os casos do `usePizzaBuilder.test.ts` e do `usePizzaBuilder.soldout.test.ts`, traduzidos para o cardápio novo, com os mesmos resultados. Casos novos:
  - parte de outra categoria da mesma grade, com mistura permitida e proibida;
  - produto de outra grade recusado;
  - `partLabel` da grade.
- **`useVariantBuilder.test.ts`:** os casos do `useProductBuilder.test.ts`, traduzidos. Casos novos:
  - combo: escolher a bebida soma o acréscimo;
  - opção de combo esgotada não pode ser escolhida.
- **`useAddMenuItem.test.ts`:**
  - sucesso;
  - `422 option_sold_out`, que recarrega e faz o `prune`.
- **`menu.test.ts` novo (ou um arquivo `menu-builder.test.ts`):**
  - `fromPriceCents`;
  - `featuredProducts` na ordem certa (C6);
  - `isDivisible`.
- **Carrinho:**
  - item novo adicionado, trocado e salvo;
  - carrinho na chave v2 descartado;
  - um carrinho misto (pizza antiga, produto antigo e item novo) se mantém.
- **Checkout:** o pedido sai com `kind: 'item'` e o `input` do item (C9, `store-core`).
- **`storefront.test.ts`:** o `menu` é carregado, e uma falha nele não derruba a loja.

Os testes existentes do `store-core` **não mudam de asserção**. Se algum precisar mudar, pare e relate.

## Não fazer

- Mudar as telas da loja (fica para a 9b), além do mínimo do `OrderSummary.vue`.
- Apagar ou mudar `usePizzaBuilder`, `useProductBuilder` e os outros de hoje.
- Mexer na API ou no admin.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Rode também `npm run e2e`, com o dev do usuário parado e as portas 3000, 9000, 9002 e 9100 livres. Confira com `ss -ltnp`. Se estiverem ocupadas, não mate nada: espere ou relate. A loja ainda usa o cardápio antigo, então o e2e precisa passar igual.

## Pronto quando

- Os montadores novos cobrem os casos traduzidos e os novos.
- O carrinho e o checkout aceitam o item novo, e um pedido com ele é enviado com `kind: 'item'`.
- A loja continua igual para o cliente: o e2e passa.
- Nenhum composable antigo mudou.
