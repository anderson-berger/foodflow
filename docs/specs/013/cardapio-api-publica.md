# `cardapio/api-publica`: cardápio e cotação públicos, item novo no pedido e seed

> Spec [013](../013-cardapio-unificado.md): seções 4.3, 4.5, 4.6, 6, 7, 9 (o que a loja recebe) e 10, e as decisões 175 e 176. Critérios: C2, C5 e C9 na parte da API.
> Depende de: `cardapio/migration` (corre junto com a `cardapio/api-admin-base`) · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/cardapio-api-publica` · Commit: `feat(menu): cardápio público, cotação e item novo no pedido (cardapio/api-publica)`
> Escrita em 10/12/2026, empilhada sobre a `feat/cardapio-migration`.

## Objetivo

A API passa a servir o cardápio novo à loja e a aceitar o item novo no pedido:
- `GET /menu` e `POST /menu/quote` públicos, com o `PublicMenu` da tarefa 1;
- `kind: 'item'` no `placeOrder`, no painel e no acompanhamento;
- o seed de demonstração do cardápio novo para o Forno Alto.

A loja ainda não usa nada disso: ela troca na `loja/cardapio-unificado`. O cardápio antigo não muda.

## Convivência com a `cardapio/api-admin-base`

Outro agente cria, ao mesmo tempo, o módulo `apps/api/src/modules/menu/`, com `menu.routes.ts`, `menu.service.ts`, `menu.repository.ts`, `menu.mapper.ts`, `menu.lock.ts`, `menu.prices.ts` e `index.ts`. Para os PRs conflitarem o mínimo:
- Crie **só** os arquivos `menu.public.*` e `menu.seed.ts`, abaixo. Não crie nem altere os nomes da outra tarefa.
- O seu `index.ts` exporta só o que esta tarefa cria. O conflito no `index.ts` e no `app.ts` é esperado, e o Opus resolve no merge.
- Leitura própria: o `menu.public.repository.ts` faz as consultas da loja, sem depender do repositório do admin.

## Arquivos

```
apps/api/src/modules/menu/index.ts                     registerMenuPublicRoutes, loadPublicMenu, DEMO_MENU_SEED, seedMenu
apps/api/src/modules/menu/menu.public.routes.ts
apps/api/src/modules/menu/menu.public.service.ts
apps/api/src/modules/menu/menu.public.repository.ts
apps/api/src/modules/menu/menu.public.mapper.ts
apps/api/src/modules/menu/menu.seed.ts
apps/api/src/modules/menu/__tests__/menu.public.test.ts
apps/api/src/modules/menu/__tests__/menu.seed.test.ts
apps/api/src/app.ts                                    registerMenuPublicRoutes(app), ao lado das públicas de hoje
apps/api/package.json                                  "@foodflow/menu-pricing": "*"
apps/api/src/modules/orders/orders.service.ts          kind 'item' no priceItems
apps/api/src/modules/orders/orders.staff.mapper.ts     kind 'item'
apps/api/src/modules/orders/__tests__/...              pedido com itens novos
apps/api/src/cli/dev-seed.ts                           seedMenu na criação e no seedMissing
packages/contracts/src/orders.ts                       OrderItemInput e StaffOrderItem com 'item'
packages/api-client/src/public.ts                      menu e quoteMenuItem
apps/admin/src/modules/orders/order-items.ts           as linhas do item novo
apps/admin/src/modules/orders/__tests__/... ou o teste que cobre o order-items.ts
package-lock.json
```

Confira onde as rotas públicas de hoje são registradas (`app.ts` ou outro arquivo) e siga o mesmo lugar.

## Moldes

- `product-catalog.public.routes.ts`: o `cache-control`, `public: true` e a cotação sem gravar (decisão 60).
- `product-catalog.service.ts` (`getPublicProductCatalog`, `loadPublicProductCatalog` e `quoteProduct`): `resolvePublicTenant`, `withTenant` e o `AppError` com `toErrorDetails`.
- `product-catalog.repository.ts`: o esgotado efetivo, com o `sql` do `soldOut and (soldOutUntil is null or soldOutUntil > now())`.
- `pizza-catalog.mapper.ts`: o `toPhotoUrl` com o `imageUrl`.
- `pizza-catalog.seed.ts` e `product-catalog.seed.ts`: seed por nome, com ids gerados.

## Rotas

| Rota | O que faz |
|---|---|
| `GET /public/stores/by-host/:host/menu` | `PublicMenu`, com `cache-control: public, max-age=10` só na resposta certa |
| `POST /public/stores/by-host/:host/menu/quote` | Body `MenuItemInput`; responde `MenuQuote`, ou `422` com o código do `quoteItem`; `cache-control: no-store` |

## O `PublicMenu` (`loadPublicMenu(tx)`)

**Visibilidade:**
- **Grade:** só as que têm pelo menos um tamanho ativo. Os tamanhos ativos vêm por `(sort, name)`, e as grades também.
- **Categoria:** ativa e com pelo menos um produto visível, por `(sort, name)`.
- **Produto:** ativo e com preço:
  - **em categoria com grade:** preço efetivo em **todo** tamanho ativo da grade. É o da faixa (`menu_tier_prices`) quando há `tier_id`, e o próprio (`menu_product_prices`) quando não há (decisão 175). Faltando algum, o produto não aparece;
  - **em categoria sem grade:** pelo menos uma variação ativa. As variações ativas vêm por `(sort, name)`, esgotadas inclusive.
  - Os produtos saem ordenados por `compareProducts` do `@foodflow/menu-pricing` (4.3).
- **Grupo:** ativo e com pelo menos uma opção visível, por `(sort, name)`.
- **Opção:** ativa, por `(sort, name)`.
  - Opção de combo: só com a variação ativa e o produto dela ativo.
  - Opção de grupo de grade: `prices` nos tamanhos ativos da grade.

**Campos:**
- `ingredients`: os nomes, na ordem de `menu_product_ingredients.sort`.
- `photoUrl`: pelo `imageUrl`, como no molde.
- `optionGroupIds`:
  - da categoria e do produto, pela ordem da ligação (`sort`);
  - só grupos visíveis.
- **Esgotado efetivo** (`now()` do banco):
  - em produto, variação e opção;
  - na opção de combo, `soldOut` é verdadeiro se a opção, a variação **ou** o produto estiverem esgotados (4.5, C5).
- **Nome da opção de combo:** o nome do produto, mais um espaço e o nome da variação quando o produto tem mais de uma variação ativa ("Coca-Cola 350 ml"). Com uma só, só o nome do produto. A opção de combo traz `productId` e `variantId`, e `prices: []`.

## Cotação e pedido

- **`quoteMenuItem(host, input)`:** lê o `PublicMenu` e chama `quoteItem`. Com erro, lança `AppError(error, toErrorDetails(details))`, como o `quoteProduct`.
- **`orders.service.ts` (`priceItems`):**
  - o `kind: 'item'` cota com `quoteItem` sobre o `loadPublicMenu(tx)`, lido no mesmo tx;
  - leia o cardápio novo só se houver algum item `'item'`;
  - grave `kind: 'item'`, `name` do resumo (como hoje), `sizeName = quote.label`, `input` e `quote`.
- **`contracts/src/orders.ts`:**
  - o `OrderItemInput` ganha `{ kind: 'item', input: MenuItemInput }`;
  - o `StaffOrderItem` ganha `{ kind: 'item', sizeName: string | null, quote: MenuQuote, ...os campos comuns }`;
  - o `PublicOrder` não muda: ele já tem `name` e `sizeName`.
- **`orders.staff.mapper.ts`:** mapeie o `'item'`. Os `'pizza'` e `'product'` antigos continuam como estão (decisão 176).
- **`apps/admin/src/modules/orders/order-items.ts`:**
  - **`'item'` com `kind` `sized` na cotação:**
    - título `${quantity}× ${sizeName}`;
    - as linhas como as da pizza, com `parts`, `productName` e `label`;
    - as opções com as partes, como hoje.
  - **`'item'` com `variant`:** o mesmo da branch `product`, com `productName` e o `label` no lugar de `variantName`.
  - Cubra os dois no teste do `order-items.ts`.

## Seed (`menu.seed.ts`, seção 10)

`DEMO_MENU_SEED` por nomes, e `seedMenu(tx, seed): Promise<boolean>`. É idempotente: se o tenant já tem alguma `menu_categories`, não grava nada e devolve `false`. Faz inserts diretos com o Kysely (o repositório do admin está em outra tarefa).

**Conteúdo** (valores do `pizza-catalog.seed.ts` e do `product-catalog.seed.ts` de hoje):
- **Grade "Pizza":** sabor e sabores; Pequena (1 parte), Média (2), Grande (3) e Gigante (4), com diâmetro e fatias de hoje; todos ativos.
- **Faixas:** Tradicional, Especial e Doce, com os preços de hoje.
- **Categorias:** "Pizzas salgadas" e "Pizzas doces", com a grade.
- **Produtos de pizza:**
  - os 8 sabores de hoje, com a mesma descrição e cor;
  - os 6 salgados em "Pizzas salgadas" e os 2 doces em "Pizzas doces";
  - Calabresa e Margherita com **preço próprio** igual ao da Tradicional; os outros com faixa;
  - Calabresa em destaque.
- **Grupos de grade:** "Borda" (mín. 1, máx. 1) e "Adicionais" (mín. 0, máx. 3, escolha por parte), com as opções e os preços de hoje, ligados às duas categorias de pizza.
- **Ingredientes:** os usados nas descrições dos sabores (calabresa, cebola, mussarela, tomate, manjericão, catupiry, etc.), ligados a cada sabor.
- **Categorias sem grade:** as do `DEMO_PRODUCT_SEED` de hoje, com os produtos, as variações e os adicionais dele.
- **Categoria "Combos"**, com o "Combo Calabresa": uma variação de preço único, e o grupo "Escolha a bebida" (mín. 1, máx. 1), com duas opções de combo apontando para variações de bebida do seed. Uma tem acréscimo 0, e a outra, um acréscimo maior que 0.

**`dev-seed.ts`:**
- chame `seedMenu` na criação do tenant, depois dos seeds de hoje;
- chame também no `seedMissing`, para bancos que já existem.

## Testes

- **`menu.public.test.ts`:**
  - **Visibilidade:**
    - produto inativo, categoria inativa e grupo inativo não aparecem;
    - categoria sem produto visível não aparece;
    - produto de grade sem preço num tamanho ativo não aparece;
    - tamanho inativo não aparece e não pesa no preço.
  - **Preço efetivo:** um produto com faixa e um com preço próprio, na mesma grade, trazem os `prices` certos (decisão 175).
  - **Ordem:** destaque primeiro e depois nome, com acento (4.3).
  - **Combo** (C5, API):
    - o nome composto;
    - esgotar a variação da bebida deixa a opção `soldOut`, e a cotação com ela dá `422 option_sold_out`.
  - **Mistura** (C2, API): meio a meio de "Pizzas salgadas" e "Pizzas doces"; com `allow_mixed_categories = false` na grade, `422 mixed_categories_not_allowed`.
  - **Cotação:** um `200` e um `422` com o código e os `details`.
  - **Isolamento:** o host de outro tenant não vê o cardápio deste.
- **Pedido** (C9, API):
  - um pedido com uma pizza meio a meio, um item de variação e um combo é gravado com `kind = 'item'`, os rótulos e os totais certos;
  - o `StaffOrder` dele traz os três;
  - um pedido antigo `pizza` e `product` continua mapeado como antes.
- **Seed:** `seedMenu` grava na primeira vez e devolve `false` na segunda, sem duplicar. Com o seed, `loadPublicMenu` traz a grade Pizza, as categorias e o combo esperados.
- **Admin:** o teste do `order-items.ts` com os dois formatos do `'item'`.

## Não fazer

- Rotas do admin (`/staff/menu`): são da outra tarefa.
- Mudar a loja ou o `store-core`.
- Mexer no cardápio antigo ou no `catalog-availability`.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Rode o `dev-seed` uma vez no banco do devcontainer para conferir que ele grava o cardápio novo do Forno Alto sem erro. Ele é idempotente, e o banco é compartilhado.

## Pronto quando

- As duas rotas respondem com os contratos da tarefa 1, e os testes acima passam.
- O `placeOrder` aceita o `'item'`, e o painel mostra o item novo.
- O seed cria o cardápio novo do Forno Alto, e rodar de novo não duplica nada.
- Nenhum arquivo `menu.*` da outra tarefa foi criado aqui, e o cardápio antigo não mudou.
