# Spec 004 — Catálogo geral

> **Desde a spec 020 (decisão 196):** o esgotado não volta sozinho. Saíram o modo (`catalog_settings`), a hora de volta (`sold_out_until`) e o "hoje" dos textos. O que esta spec diz sobre isso é histórico.

> Épico: Catálogo · Versão: v1 (02/12/2026) · Status: **aprovada; 004a a 004d entregues** (02/12/2026)
> Gabarito: Spec 000 e Spec 001. Tudo que esta spec não diz segue a 001 (catálogo de pizza) e a 000. **Se divergirem, vale a 000**, exceto nas decisões novas da seção 2.
> Roteiro: [`ROADMAP.md`](../ROADMAP.md), Marco 1, item 2. Escopo do produto: [`produto-v1.md`](../produto-v1.md), 5.1 ("Cardápio", "Produtos simples") e 5.2 ("Cardápio geral").
> Quatro fatias, cada uma com aceite próprio: **004a** (modelo, preço e API de produtos), **004b** (esgotado e destaque), **004c** (loja), **004d** (admin). Tarefas em [`004/README.md`](004/README.md).

## 1. Objetivo

O restaurante cadastra o que não é pizza: bebidas, sobremesas, lanches. Cada produto fica numa categoria, pode ter variações (lata, 2 L) e adicionais (bacon extra). O dono define a ordem do cardápio e destaca produtos e sabores. Durante o serviço, o atendente marca o que acabou como **"esgotado hoje"**, inclusive sabores e opções de pizza.

O cliente vê o cardápio completo na loja e adiciona produtos ao mesmo carrinho da pizza. O servidor confirma o preço antes de o item entrar no carrinho, como no montador.

**Visual:** o de hoje. As telas novas usam os componentes Quasar já em uso. A direção Balcão chega com a 003b e a 003c.

## 2. Decisões novas que esta spec propõe

Aprovadas com a v1, em 02/12/2026: estão no `decisoes.md` como **Travada**.

| # | Proposta | Por quê, em uma linha |
|---|---|---|
| 85 | Produtos simples ficam em **tabelas próprias**, separadas do catálogo de pizza. Na loja, as seções de pizza (Salgadas e Doces) vêm **primeiro**, e as categorias do catálogo geral vêm depois, na ordem que o admin define | Não mexe na 001, que está pronta e testada. Uma loja sem pizza simplesmente não tem essas seções |
| 86 | Produto tem **1 a 10 variações**, cada uma com preço próprio. Os adicionais ficam em **grupos compartilhados**, ligados a vários produtos. Cada opção tem **um preço só**, que não muda com a variação | Hamburguerias reutilizam os grupos de adicionais. O preço único deixa o cadastro simples. Preço por variação fica para quando um cliente pedir |
| 87 | O preço do produto é uma **função pura** num pacote novo, `packages/product-pricing`, que só importa `contracts`. A API e a loja usam a mesma função (molde da decisão 58) | O preço exibido e o cobrado saem do mesmo código |
| 88 | **Esgotado** é um estado separado do `active`. Vale para produto, variação, opção de produto, sabor de pizza e opção de pizza. O restaurante escolhe o modo: **`next_day`** (volta sozinho às 05:00 do dia seguinte, no fuso `America/Sao_Paulo`) ou **`manual`** (volta só quando alguém reativa). O padrão é `next_day` | `active` é decisão de cardápio, e "acabou a calabresa" é operação da noite. A virada às 05:00 cobre a pizzaria que fecha depois da meia-noite. A spec 005 troca o fuso fixo pelo da loja |
| 89 | Permissão nova: **`catalog.toggle_availability`**, para owner, manager, attendant e kitchen. Marcar e desmarcar esgotado **não sobe o `version`** do item | Quem vê o estoque acabar é o balcão e a cozinha, que não editam o cardápio. Sem subir o `version`, marcar esgotado não derruba uma edição aberta no admin (molde de `units.toggle_open`) |
| 90 | **Destaque manual** (`featured`) em produto e em sabor de pizza. A seção "Destaques" abre a loja. O "mais pedidos" automático fica para depois da spec 006 | Dá ao dono um jeito de empurrar um item já agora, sem depender de dados de pedido |
| 91 | O carrinho guarda **dois tipos de item**, `pizza` e `product`, no mesmo store e na mesma chave `ff.cart.v1`. Item salvo sem `kind` é lido como pizza | Um carrinho só, como o cliente espera. Quem salvou o carrinho antes da 004 não o perde |

**Fora destas decisões, e já valendo:** 14 (o checkout recalcula tudo), 58 a 61 (preço puro, `422`, rota de cotação pública e sem gravação, catálogo do tenant e nada apagado), 71 (o catálogo vai além de pizza) e 76 (as regras da loja ficam no `store-core`).

## 3. Glossário

| Termo | Significado |
|---|---|
| Categoria | Refrigerantes, Sobremesas, Lanches. Agrupa produtos na loja. Não se aplica às pizzas (decisão 85) |
| Produto | Coca-Cola, Pudim, X-Bacon. Pertence a uma categoria |
| Variação | Lata 350 ml, 2 L. Todo produto tem pelo menos uma. Com uma variação só, a loja não mostra a escolha |
| Grupo de adicionais | Adicionais do lanche, Calda. Tem mínimo e máximo de escolhas e é ligado a vários produtos |
| Opção de produto | Bacon, Cheddar. Pertence a um grupo e tem um preço só |
| Esgotado | Item ativo que não pode ser pedido agora. Aparece na loja com o selo "Esgotado hoje" |
| Destaque | Item que o dono escolheu para abrir a loja |
| Visível | Aparece na loja. A regra está em D1 |
| Pedível | Visível e não esgotado, com tudo o que ele exige disponível. A regra está em D6 |

## 4. Quem faz o quê

| Parte | Responsabilidade | Não faz |
|---|---|---|
| **Admin: dono e gerente** (`catalog.manage`) | Cadastra categorias, produtos, variações, grupos e opções. Ativa e desativa, ordena, destaca, liga grupos a produtos e escolhe o modo do esgotado | Não apaga nada (decisão 61) |
| **Admin: atendente e cozinha** (`catalog.toggle_availability`) | Marca e desmarca "esgotado hoje" na tela de disponibilidade | Não edita nome, preço, ordem nem `active` |
| **API** | Garante as regras D1 a D12, valida os preços completos, calcula a cotação, isola os tenants e controla as permissões | Não confia em preço vindo da loja |
| **`product-pricing`** | Calcula o preço de um produto e diz se ele é pedível, sem I/O | Não conhece banco, HTTP nem Vue |
| **`store-core`** | Carrega os catálogos, mantém o estado da escolha do produto, faz a reconciliação do "Adicionar" com o servidor e guarda o carrinho | Nenhum `.vue`, nenhum CSS (decisão 76) |
| **Loja** | Mostra as seções, os selos e o diálogo do produto, e liga os botões ao `store-core` | Não decide o preço nem a disponibilidade |

## 5. Regras de domínio

Cada regra tem um ID, usado nos testes (seção 13).

| # | Regra |
|---|---|
| D1 | **Visível:** o produto está `active`, a categoria dele está `active` e ele tem pelo menos uma variação `active`. A categoria aparece se tem pelo menos um produto visível. O grupo aparece se está `active` e tem pelo menos uma opção `active`. Uma opção aparece se está `active` e o grupo dela é visível. Item inativo **não existe** para a loja, como na 001 |
| D2 | **Variações:** de 1 a 10 por produto, contando as inativas. Criar um produto exige pelo menos uma variação. Desativar a última variação ativa de um produto ativo é `422 product_without_variant` |
| D3 | **Preço:** variação e opção custam de 0 a 1.000.000 centavos. `unitPriceCents = variação + soma das opções` e `totalCents = unitPriceCents × quantity` |
| D4 | **Grupos:** `0 ≤ minSelect ≤ maxSelect`, `maxSelect ≥ 1`, de 1 a 10 grupos por produto. A ordem dos grupos é a do produto, e não a do grupo. Uma opção não pode ser escolhida duas vezes |
| D5 | **Grupo que não pode ser atendido:** um grupo ativo com alguma opção ativa, mas menos opções ativas que o `minSelect`, é recusado com `422 option_group_unsatisfiable`, como na 001 (6.3). A regra vale ao subir o mínimo, reativar o grupo e criar, reativar ou desativar uma opção. Esgotar uma opção **não** entra nessa conta, porque é temporário |
| D6 | **Pedível:** o produto é visível e não está esgotado, tem pelo menos uma variação ativa e não esgotada, e todo grupo ligado com `minSelect > 0` tem pelo menos `minSelect` opções disponíveis. Um produto que não é pedível aparece na loja com o selo "Esgotado hoje" |
| D7 | **Esgotado efetivo:** `sold_out = true` e (`sold_out_until` é nulo ou fica depois de agora). Passado o `sold_out_until`, o item volta sozinho, sem nenhuma gravação |
| D8 | **Ao marcar como esgotado:** no modo `next_day`, `sold_out_until` recebe a próxima ocorrência das 05:00 em `America/Sao_Paulo` estritamente depois de agora. No modo `manual`, recebe `null`. Ao desmarcar, `sold_out` fica `false` e `sold_out_until` fica `null`. Trocar o modo não altera o que já está marcado |
| D9 | **Esgotado na pizza:** sabor esgotado não pode ser escolhido no montador, e opção de pizza esgotada também não. A cotação recusa com `flavor_sold_out` e `option_sold_out`. Os tamanhos e as faixas não têm esgotado |
| D10 | **Ordem:** toda lista tem `sort`. Categorias são ordenadas no tenant, produtos dentro da categoria, variações dentro do produto, grupos no tenant (só para o admin), opções dentro do grupo e grupos dentro do produto (pela ligação). Reordenar envia **a lista completa de ids**, inativos inclusive, e a API grava `sort = posição`. Uma lista diferente da gravada é `422 order_mismatch`. Reordenar não sobe o `version` |
| D11 | **Limites:** 200 por tipo no tenant (categorias, produtos, grupos e opções), contando os inativos. As variações ficam limitadas pela D2. Passar do limite é `422 catalog_limit_reached` |
| D12 | **Destaque:** só aparece se o item é visível. Destaque esgotado continua na seção, com o selo. A ordem é: primeiro os sabores, depois os produtos, cada um na sua ordem do cardápio |

## 6. Banco de dados (fatia 004a, T01)

Uma migration, `packages/db/migrations/2026121X000001_product_catalog.sql`. O molde é a [migration da 001](../../packages/db/migrations/20261210000001_pizza_catalog.sql): `(tenant_id, id)` único, FK composta, RLS e `force row level security` em toda tabela, `version` e `sort` em `integer` e nada de `on delete cascade` nas entidades (decisão 61).

| Tabela | Colunas além de `id`, `tenant_id`, `sort`, `version`, `created_at`, `updated_at` |
|---|---|
| `product_categories` | `name` (1–40), `active` (default `true`) |
| `products` | `category_id`, `name` (1–60), `description` (0–300, default `''`), `featured` (default `false`), `active` (default `true`), `sold_out`, `sold_out_until` |
| `product_variants` | `product_id`, `name` (1–40), `price_cents` (0–1.000.000), `active`, `sold_out`, `sold_out_until` |
| `product_option_groups` | `name` (1–40), `min_select` (≥ 0), `max_select` (≥ 1), check `min ≤ max`, `active` |
| `product_option_items` | `group_id`, `name` (1–60), `price_cents` (0–1.000.000), `active`, `sold_out`, `sold_out_until` |
| `product_option_group_links` | `product_id`, `group_id`, `sort`. PK `(tenant_id, product_id, group_id)`. Sem `version` e sem `active`. É a única tabela em que a ligação é **apagada**, porque desligar um grupo não é apagar um item do cardápio |
| `catalog_settings` | PK `tenant_id`, `sold_out_mode` (`'next_day'` ou `'manual'`, default `'next_day'`) e `version`. Sem linha, vale o padrão, como no `pizza_settings` |

Esgotado e destaque na pizza, na mesma migration:

- `pizza_flavors`: + `featured boolean not null default false`, `sold_out boolean not null default false`, `sold_out_until timestamptz`.
- `option_items`: + `sold_out` e `sold_out_until`.

Toda tabela com esgotado tem `check (sold_out or sold_out_until is null)`.

Índices: uma FK por índice, como na 001 (`products (tenant_id, category_id)`, `product_variants (tenant_id, product_id)`, `product_option_items (tenant_id, group_id)` e `product_option_group_links (tenant_id, group_id)`).

## 7. Preço do produto (fatia 004a, T02)

`packages/product-pricing`, com uma regra própria no dependency-cruiser, igual à `pizza-pricing-only-contracts`.

```ts
quoteProduct(catalog: PublicProductCatalog, input: ProductItemInput):
  { ok: true; quote: ProductQuote } | { ok: false; error: ProductErrorCode }
isOrderable(catalog: PublicProductCatalog, productId: string): boolean   // D6
fromPriceCents(product): number | null   // a menor variação disponível; null se nenhuma
```

### 7.1 Validação: ordem fixa, o primeiro erro vence

1. `product_not_found`: o produto não está no catálogo, ou seja, não é visível (D1).
2. `product_sold_out`: o produto está esgotado.
3. `variant_not_found`: a variação não é do produto ou não está ativa.
4. `variant_sold_out`.
5. `option_not_found`: a opção não está num grupo ligado a este produto.
6. `option_duplicated`.
7. `option_sold_out`.
8. `option_group_min_not_met`: verificado grupo a grupo, na ordem do produto.
9. `option_group_max_exceeded`.

Os códigos 5 a 9 são os mesmos da pizza: `option_not_found`, `option_duplicated` e os dois de grupo já existem em `errors.ts`. Os novos são `product_not_found`, `product_sold_out`, `variant_not_found`, `variant_sold_out`, `option_sold_out` e, para a pizza, `flavor_sold_out`.

### 7.2 Resumo

- `variantName` é `null` quando o produto tem uma variação ativa só.
- `summary` é `"<produto>"` ou `"<produto> · <variação>"`, seguido de `" + <opção>, <opção>"` quando há opções, na ordem dos grupos e, dentro de cada grupo, na ordem das opções.

Exemplo: `"X-Bacon + Cheddar, Ovo"` e `"Coca-Cola · 2 L"`.

## 8. Contratos (fatia 004a, T02)

Num arquivo novo, `packages/contracts/src/product.ts`, no molde do [`pizza.ts`](../../packages/contracts/src/pizza.ts). As listas públicas já vêm ordenadas.

```ts
// ── Loja ──
ProductItemInput = {
  productId: uuid, variantId: uuid,
  options: { itemId: uuid }[]  (max 20, default []),
  quantity: int 1–50,          // a loja envia 1 nesta spec
  notes?: string trim ≤ 140,
}

ProductQuote = {
  productId, productName, variantId, variantName: string | null,
  options: { itemId, name, groupId, priceCents }[],
  unitPriceCents, totalCents, summary,
}

PublicProductCatalog = {
  categories: { id, name, products: {
    id, name, description, featured: boolean, soldOut: boolean,
    variants: { id, name, priceCents, soldOut }[],
    optionGroupIds: uuid[],             // na ordem do produto; só grupos visíveis
  }[] }[],
  optionGroups: { id, name, minSelect, maxSelect,
    items: { id, name, priceCents, soldOut }[] }[],
}
```

`PublicPizzaCatalog` ganha campos, sem quebrar o que existe: `flavors[].featured`, `flavors[].soldOut` e `optionGroups[].items[].soldOut`.

**Admin:** `StaffProductCatalog` traz tudo, inativos inclusive. Cada item esgotável traz `availability: { soldOut: boolean; until: iso | null }`, com o esgotado efetivo pela D7. As entradas de criação e edição seguem o molde da 001: `Create*Input`, `Update*Input` com `version` e `hasChanges`, e `*IdParams`. Mais estes:

```ts
ReorderInput = { ids: uuid[] (1–200, sem repetição) }
SetProductOptionGroupsInput = { groupIds: uuid[] (0–10, sem repetição) }   // substitui a ligação inteira, já na ordem
AvailabilityTarget = 'pizza_flavor' | 'pizza_option' | 'product' | 'product_variant' | 'product_option'
SetAvailabilityInput = { target: AvailabilityTarget, id: uuid, soldOut: boolean }
Availability = { target, id, soldOut, until: iso | null }
CatalogSettings = { soldOutMode: 'next_day' | 'manual', version, createdAt | null, updatedAt | null }
```

## 9. API

### 9.1 Pública (004a, T03)

| Rota | Comportamento |
|---|---|
| `GET /api/public/stores/by-host/:host/products/catalog` | `PublicProductCatalog`, só com o que é visível (D1), com o esgotado efetivo (D7) no momento da consulta. Tenant sem produtos → `{ categories: [], optionGroups: [] }`. `Cache-Control: public, max-age=10` |
| `POST /api/public/stores/by-host/:host/products/quote` | Body `ProductItemInput`. `200 ProductQuote` ou `422` (7.1). `no-store`. Não grava nada e não passa pelo `originGuard` (decisão 60) |

O host é resolvido como nas rotas de pizza. Host desconhecido ou tenant que não está ativo → `404`.

### 9.2 Admin de produtos (004a, T04 e T05)

Todas ficam em `/api/staff/products/*`. Os `GET` pedem `catalog.read`, e o resto pede `catalog.manage`. As regras de `version`, `404` para id da URL e `422 <coisa>_not_found` para referência no body são as da 001.

| Rota | O que faz |
|---|---|
| `GET /catalog` | `StaffProductCatalog` |
| `POST /categories` · `PATCH /categories/:categoryId` | Cria ativa · edita, ativa ou desativa |
| `PUT /categories/order` | D10 |
| `POST /products` | Body com `categoryId` e `variants` (1–10). `categoryId` de outro tenant → `422 category_not_found` |
| `PATCH /products/:productId` | Edita, troca de categoria, muda `featured` e `active`. Ativar sem variação ativa → `422 product_without_variant` |
| `PUT /categories/:categoryId/products/order` | D10, com os produtos da categoria |
| `POST /products/:productId/variants` · `PATCH /variants/:variantId` | D2 |
| `PUT /products/:productId/variants/order` | D10 |
| `PUT /products/:productId/option-groups` | `SetProductOptionGroupsInput`. Um grupo de outro tenant → `422 option_group_not_found` |
| `POST /option-groups` · `PATCH /option-groups/:groupId` | D4 e D5 |
| `PUT /option-groups/order` | D10 |
| `POST /option-groups/:groupId/items` · `PATCH /option-items/:itemId` | D3 e D5 |
| `PUT /option-groups/:groupId/items/order` | D10 |

As gravações que mudam o que um grupo exige ou oferece (D5) e as que passam por limite (D11) pegam um advisory lock por tenant no começo da transação. O molde é o [`lockCatalog`](../../apps/api/src/modules/pizza-catalog/pizza-catalog.lock.ts), com uma chave própria.

### 9.3 Disponibilidade e configurações (004b, T06a e T06b)

| Rota | Permissão | O que faz |
|---|---|---|
| `PUT /api/staff/catalog/availability` | `catalog.toggle_availability` | `SetAvailabilityInput` → `200 Availability`, aplicando a D8. Id inexistente ou de outro tenant → `422`, com o código do alvo: `flavor_not_found`, `option_not_found`, `product_not_found` ou `variant_not_found`. Item inativo pode ser marcado. Não sobe o `version`, só o `updated_at` |
| `GET /api/staff/catalog/settings` | `catalog.read` | `CatalogSettings` (`version: 0` sem linha) |
| `PUT /api/staff/catalog/settings` | `catalog.manage` | Com `version` (`0` cria). `409` se não bater |

**Onde mora:** num módulo novo, `catalog-availability`, que é dono do `catalog_settings` e da rota. Ele grava pelas funções que `pizza-catalog` e `product-catalog` exportam no `index.ts` deles. A dependência só vai do novo para os dois: eles não o importam. A conta da D8 é a função pura `soldOutUntil(now, mode)`, com o `now()` do banco, lido na mesma transação: o mesmo relógio das leituras do esgotado ([ajuste 2 do README das tarefas](004/README.md#ajustes-em-relação-ao-plano-aprovado)).

### 9.4 Permissões

| Papel | `catalog.read` | `catalog.manage` | `catalog.toggle_availability` (nova) |
|---|---|---|---|
| owner, manager | ✔ | ✔ | ✔ |
| attendant, kitchen | ✔ | | ✔ |
| courier | | | |

### 9.5 Erros novos (todos `422`)

`product_not_found`, `product_sold_out`, `variant_not_found`, `variant_sold_out`, `option_sold_out`, `flavor_sold_out`, `category_not_found`, `option_group_not_found`, `product_without_variant` e `order_mismatch`.

Mensagens:

| Código | Mensagem |
|---|---|
| `product_sold_out` | "Produto esgotado hoje" |
| `variant_sold_out` | "Esta opção do produto esgotou" |
| `option_sold_out` | "Um adicional esgotou" |
| `flavor_sold_out` | "Sabor esgotado hoje" |
| `product_without_variant` | "O produto precisa de pelo menos uma variação ativa" |
| `order_mismatch` | "A lista mudou. Recarregue e tente de novo" |

As outras mensagens seguem o padrão "… indisponível".

### 9.6 Eventos

Nenhum, como na 001.

## 10. Loja (fatia 004c)

### 10.1 `store-core` (T07)

| Peça | O que faz |
|---|---|
| `storefront` | Carrega loja, catálogo de pizza e catálogo de produtos em paralelo. Um `404` em qualquer um → `not-found`. Ganha `reloadProducts()` |
| `product/useProductBuilder(catalog, productId)` | Estado da escolha: variação, opções e `result` (o `quoteProduct` local, só para exibir). Já começa com a primeira variação disponível. Grupo obrigatório não vem pré-selecionado, como na pizza. `pruneUnavailable()` tira o que sumiu ou esgotou |
| `product/useAddProduct(builder)` | O "Adicionar" do produto. Os desfechos são os do `useAddToCart`: `added`, `price-changed` e `catalog-changed`, este último também para os `*_sold_out`, e `failed`. O que entra no carrinho é o quote do servidor |
| `cart` | `CartItem = { id, kind: 'pizza', sizeName, quote: PizzaQuote } \| { id, kind: 'product', quote: ProductQuote }`. `addProduct(quote)`. O schema salvo aceita item sem `kind` como pizza (decisão 91) |
| Montador de pizza | Um sabor ou uma opção esgotada não pode ser escolhido (`canAddFlavor` falso). O `pruneMissing` também tira os esgotados. Um `422 *_sold_out` no "Adicionar" segue o caminho do `catalog-changed` |
| `menu` | `featuredItems(pizzaCatalog, productCatalog)` (D12) e `fromPriceCents` do produto |

### 10.2 Telas (T08)

Ordem da página `/`, de cima para baixo:

1. **Destaques**, quando há algum. Um sabor leva a `/montar?sabor=<id>`, e um produto abre o diálogo.
2. **Pizzas**, como hoje. Sabor esgotado aparece com o selo "Esgotado hoje" e não leva ao montador.
3. **Uma seção por categoria**, na ordem do admin. Cada produto mostra nome, descrição, "a partir de R$ x" (ou o preço, quando há uma variação só) e o selo quando não é pedível (D6).
4. Unidades, como hoje.

O **diálogo do produto** é um `q-dialog` com:

- as variações em rádio, só quando há mais de uma, e as esgotadas desabilitadas com o selo;
- cada grupo em rádio, quando `maxSelect = 1`, ou em checkbox, até o máximo. As opções esgotadas ficam desabilitadas;
- o total ao vivo e o botão "Adicionar · R$ x", desabilitado enquanto falta uma escolha obrigatória;
- uma mensagem do desfecho quando a adição não dá certo.

Quando a adição dá certo, o diálogo fecha e a barra do carrinho conta o item novo.

O montador mostra o sabor e a opção esgotados desabilitados e com o selo.

## 11. Admin (fatia 004d)

### 11.1 Cardápio de produtos (T09)

Uma página, `/cardapio/produtos`, com a aba na URL (`?aba=`), no molde da [`PizzaCatalogPage`](../../apps/admin/src/modules/pizza-catalog/pages/PizzaCatalogPage.vue). Sem `catalog.manage`, a página é só leitura.

| Aba | Conteúdo |
|---|---|
| Categorias | Lista na ordem, criar, renomear, ativar e desativar, e setas para subir e descer |
| Produtos | Agrupados por categoria. Criar e editar num diálogo: categoria, nome, descrição, destaque, ativo, variações (nome, preço, ativa e ordem) e grupos ligados (escolha e ordem). Setas para ordenar dentro da categoria |
| Adicionais | Grupos (nome, mínimo, máximo, ativo) e as opções de cada um (nome, preço, ativa), com as setas |

As setas chamam o `PUT .../order` com a lista trocada. Um `order_mismatch` ou um `409` recarrega o catálogo, como o `save` do `usePizzaCatalog`.

### 11.2 Disponibilidade (T10)

Página `/cardapio/disponibilidade`, para quem tem `catalog.read`. Os interruptores aparecem para quem tem `catalog.toggle_availability`. É a tela do balcão durante o serviço:

- uma busca por nome no topo;
- seções na ordem: Sabores de pizza, Bordas e adicionais da pizza e uma seção por categoria de produto (com as variações sob o produto). Os adicionais de produto ficam por último;
- cada linha tem um interruptor "Esgotado" e, quando ligado, "Volta às 05:00" (modo `next_day`) ou "Até reativar" (modo `manual`);
- no topo, o seletor do modo, para quem tem `catalog.manage`.

Na aba Sabores da pizza, o diálogo do sabor ganha o campo "Destaque".

Os dois itens novos do menu lateral são "Produtos" e "Disponibilidade".

As regras das telas vão para arquivos `.ts` testáveis (`product-form.ts`, `reorder.ts` e `availability.ts`). As telas são conferidas à mão, como na 001.

## 12. Seed de demonstração (T03)

O `dev:seed` acrescenta o mesmo cardápio nos dois tenants. Se o tenant já tem algum produto, o seed não mexe em nada.

| Categoria | Produto | Variações | Grupos |
|---|---|---|---|
| Refrigerantes | Coca-Cola (destaque) | Lata 350 ml R$ 6,00 · 2 L R$ 14,00 | — |
| Refrigerantes | Guaraná | Lata 350 ml R$ 5,50 · 2 L R$ 12,00 | — |
| Sobremesas | Pudim | Fatia R$ 12,00 (variação única) | Calda extra (0–1): Chocolate R$ 2,00, Caramelo R$ 2,00 |

O sabor Calabresa vira destaque. O e2e do montador (E2 e E3) continua passando **sem mudança**.

## 13. Testes previstos

| Onde | O que provam | IDs |
|---|---|---|
| `packages/db/__tests__/product-catalog.constraints.test.ts` | Checks, FKs compostas, RLS nas 7 tabelas novas e o check `sold_out_until` | — |
| `packages/product-pricing/test/quote.test.ts` | Q1 a Q14 (seção 14.1) | Q |
| `product-catalog.public.test.ts` | D1 na resposta, o esgotado efetivo, o cache, o `404` por host e a cotação de ponta a ponta | A1–A6 |
| `product-catalog.isolation.test.ts` | Um tenant nunca lê nem cota o produto de outro | A7 |
| `product-catalog.routes.test.ts` | Permissão por papel em todas as rotas do admin | A8 |
| `product-catalog.products.test.ts`, `.groups.test.ts` e `.order.test.ts` | D2, D4, D5, D10, D11 e o `version` | A9–A20 |
| `product-catalog.staff-isolation.test.ts` | Id de outro tenant na URL → `404`; no body → `422` | A21 |
| `catalog-availability.*.test.ts` | D7, D8 com o relógio fixo, D9 na cotação da pizza, a permissão nova e o `version` que não sobe | B1–B10 |
| `packages/pizza-pricing/test/quote.test.ts` | `flavor_sold_out` e `option_sold_out` na ordem nova | B11–B12 |
| `packages/store-core/test/*` | O builder, o "Adicionar" do produto, o carrinho misto, a leitura do carrinho antigo, o esgotado no montador e os destaques | S1–S12 |
| `apps/loja/src/__tests__/*` | As seções, os selos e o diálogo | L1–L6 |
| `apps/admin/src/__tests__/*` | `product-form`, `reorder` e `availability` | M1–M6 |
| `e2e/tests/produtos.spec.ts` | E5 | E5 |

## 14. Critérios de aceite

### 14.1 Preço (T02)

| # | Caso | Esperado |
|---|---|---|
| Q1 | Coca-Cola, 2 L, sem opções | `unitPriceCents` 1400, `variantName` "2 L", `summary` "Coca-Cola · 2 L" |
| Q2 | Pudim (variação única) + Chocolate | 1400, `variantName` `null`, `summary` "Pudim + Chocolate" |
| Q3 | `quantity` 3 | `totalCents = 3 × unitPriceCents` |
| Q4 | Produto inexistente | `product_not_found` |
| Q5 | Produto esgotado | `product_sold_out` |
| Q6 | Variação de outro produto | `variant_not_found` |
| Q7 | Variação esgotada | `variant_sold_out` |
| Q8 | Opção de um grupo não ligado ao produto | `option_not_found` |
| Q9 | Opção repetida | `option_duplicated` |
| Q10 | Opção esgotada | `option_sold_out` |
| Q11 | Grupo com mínimo 1 sem escolha | `option_group_min_not_met` |
| Q12 | Duas opções num grupo com máximo 1 | `option_group_max_exceeded` |
| Q13 | Vários erros ao mesmo tempo | Vale o primeiro da ordem 7.1 |
| Q14 | `isOrderable`: as variações todas esgotadas; um grupo obrigatório com todas as opções esgotadas | `false` nos dois casos |

### 14.2 API (T03 a T06b)

| # | Caso | Esperado |
|---|---|---|
| A1 | Produto inativo, de categoria inativa ou sem variação ativa | Fora do catálogo público |
| A2 | Categoria cujos produtos não são visíveis | Fora do catálogo público |
| A3 | Grupo inativo ou sem opção ativa | Fora de `optionGroups` e de `optionGroupIds` |
| A4 | Variação esgotada com `sold_out_until` no passado | `soldOut: false` |
| A5 | Cotação válida | `200`, com o mesmo resultado do `quoteProduct` sobre o catálogo público |
| A6 | Host desconhecido | `404` nas duas rotas |
| A7 | Cotar o produto do tenant B pelo host do tenant A | `422 product_not_found` |
| A8 | attendant e kitchen no `POST /products` · courier no `GET /catalog` | `403` · `403` |
| A9 | Criar produto sem variações | `400` |
| A10 | Desativar a última variação ativa de um produto ativo | `422 product_without_variant` |
| A11 | 11ª variação | `422 catalog_limit_reached` |
| A12 | 201º produto | `422 catalog_limit_reached` |
| A13 | `categoryId` de outro tenant | `422 category_not_found` |
| A14 | Subir o mínimo acima das opções ativas | `422 option_group_unsatisfiable` |
| A15 | Esgotar a única opção de um grupo obrigatório | Aceito (D5) |
| A16 | Reordenar com um id a menos, a mais ou de outro tenant | `422 order_mismatch` |
| A17 | Reordenar | `sort` = posição, e o `version` não muda |
| A18 | `PATCH` com `version` antigo | `409 version_conflict` |
| A19 | Ligar 11 grupos | `400` |
| A20 | Grupo de outro tenant na ligação | `422 option_group_not_found` |
| A21 | Id de outro tenant na URL | `404` |
| B1 | Esgotar às 23:00 de Brasília, modo `next_day` | `until` = 05:00 do dia seguinte |
| B2 | Esgotar às 03:00 | `until` = 05:00 do mesmo dia |
| B3 | Esgotar às 05:00 em ponto | `until` = 05:00 do dia seguinte |
| B4 | Modo `manual` | `soldOut: true`, `until: null`, e continua esgotado dias depois |
| B5 | Relógio passa do `until` | Volta sozinho no catálogo público e no do admin |
| B6 | Desmarcar | `sold_out` `false` e `until` `null` |
| B7 | Esgotar | O `version` não muda e o `updated_at` muda |
| B8 | attendant e kitchen esgotam · courier esgota · attendant muda o modo | `200` · `403` · `403` |
| B9 | Esgotar com o id de outro tenant | `422` com o código do alvo |
| B10 | Trocar o modo | O que já está esgotado continua como estava |
| B11 | `quotePizza` com sabor esgotado | `flavor_sold_out`, logo depois do `flavor_not_found` na ordem |
| B12 | `quotePizza` com opção esgotada | `option_sold_out`, logo depois do `option_duplicated` |

### 14.3 Loja (T07 e T08)

| # | Caso | Esperado |
|---|---|---|
| S1 | O builder começa | Primeira variação disponível escolhida. Grupo obrigatório vazio. `result` não ok enquanto falta escolha |
| S2 | Escolher uma opção num grupo de máximo 1 | Troca a anterior |
| S3 | Grupo de máximo 2 com 2 escolhidas | A 3ª não entra |
| S4 | "Adicionar" com o mesmo preço | `added`. O carrinho guarda o quote do servidor com `kind: 'product'` |
| S5 | "Adicionar" com preço diferente | `price-changed`, recarrega os produtos e não adiciona |
| S6 | "Adicionar" com `422 variant_sold_out` | `catalog-changed`, recarrega, e o `pruneUnavailable` troca a variação |
| S7 | Carrinho com uma pizza e um produto, recarregado | Os dois voltam, com o tipo certo e o total certo |
| S8 | `ff.cart.v1` gravado no formato da 003-T05 (sem `kind`) | Lido como pizza |
| S9 | Sabor esgotado no montador | `canAddFlavor` falso |
| S10 | Sabor esgota entre o carregamento e o "Adicionar" | `catalog-changed`, e o sabor sai da pizza |
| S11 | `featuredItems` | Sabores antes de produtos, na ordem do cardápio, só os visíveis |
| S12 | `storefront` com `404` no catálogo de produtos | `not-found` |
| L1 | Página com destaques, pizzas e duas categorias | As seções nessa ordem |
| L2 | Produto não pedível | Selo "Esgotado hoje" e não abre o diálogo |
| L3 | Produto com uma variação | Sem a escolha de variação, com o preço direto |
| L4 | Diálogo com grupo obrigatório | "Adicionar" desabilitado até a escolha |
| L5 | Sabor esgotado na lista de pizzas | Selo, sem o link do montador |
| L6 | Loja sem produtos | Só as pizzas, como hoje |
| E5 | No forno-alto, abrir Coca-Cola, escolher 2 L e adicionar; depois montar a meio a meio do E2 | A barra do carrinho mostra 2 itens e R$ 63,90 (49,90 + 14,00) |

### 14.4 Admin (T09 e T10)

| # | Caso | Esperado |
|---|---|---|
| M1 | `moveUp` e `moveDown` na primeira e na última posição | A lista fica igual |
| M2 | `product-form`: produto sem variação | Inválido, com a mensagem |
| M3 | `product-form`: variação com preço "6,5" | 650 centavos |
| M4 | `availability`: rótulo com `until` | "Volta às 05:00" |
| M5 | `availability`: rótulo sem `until` | "Até reativar" |
| M6 | `availability`: busca "coca" | Só as linhas da Coca-Cola e das variações dela |

Mais a conferência à mão, com um roteiro no guia de demonstração:

1. Criar a categoria "Lanches", um X-Bacon com duas variações e um grupo ligado, e vê-lo na loja em até 10 s.
2. Logar como atendente, esgotar a Calabresa e ver o selo na loja.

### 14.5 A 004 termina quando

- Q, A, B, S, L, M e E5 passam.
- O e2e do montador passa sem mudança.
- `docs/domains/produtos.md` descreve o que existe, e o `catalogo.md` aponta para ele no esgotado e no destaque.

## 15. Snapshot no pedido (contrato para a spec 006)

O item de produto do pedido grava o `ProductQuote` inteiro, recalculado no checkout (decisão 14), como o pizza grava o `PizzaQuote`. O esgotado é conferido de novo no checkout: um item que esgotou depois de entrar no carrinho é recusado com o código da seção 7.1.

## 16. Fora do escopo

- Fotos de produto: chegam com a spec 007, junto com o armazenamento.
- Preço de opção por variação (decisão 86).
- Quantidade no "Adicionar" e edição de quantidade no carrinho: a quantidade fica para depois, e a edição no carrinho é da 003c.
- "Mais pedidos" automático (decisão 90).
- Combos, preço promocional e horário por produto: as promoções são da spec 008, e os horários, da 005.
- Fuso e horário por loja: spec 005 (decisão 88).
- Código externo (`externalId`) para integração: depende da H1.
- Catálogo por unidade (decisão 61).
- Visual Balcão, bottom sheet e abas de categoria fixas no topo: 003b e 003c.

## 17. Em aberto

Nada bloqueia esta spec. A H1 (Consumer) pode trazer um código externo por produto, que entraria como coluna nova numa spec futura, sem mudar estas regras.
