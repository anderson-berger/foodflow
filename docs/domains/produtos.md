# Domínio: catálogo de produtos

O que existe **hoje** no código: a leitura pública dos produtos, a cotação, o seed e o admin de categorias, produtos, variações, grupos, opções e ligação (spec 004, fatia 004a, até a T05). O comportamento pedido está na [spec 004](../specs/004-catalogo-geral.md), e as decisões, no [`decisoes.md`](../decisoes.md) (85 a 91). Pizza: [`catalogo.md`](catalogo.md).

## Conceitos

| Termo | No código | O que é |
|---|---|---|
| Categoria | `product_categories` | Agrupa produtos na loja |
| Produto | `products` | Item simples (bebida, sobremesa, lanche). Tem destaque e esgotado |
| Variação | `product_variants` | De 1 a 10 por produto, cada uma com nome e preço (`Lata 350 ml`, `2 L`) |
| Grupo de opções | `product_option_groups` | Adicionais compartilhados, com mínimo e máximo de escolhas |
| Opção | `product_option_items` | Um item do grupo, com um preço só |
| Ligação | `product_option_group_links` | Liga um grupo a um produto, com a ordem do produto. É a única linha que se apaga |
| Configurações | `catalog_settings` | Modo do esgotado. Sem linha, vale `next_day`. Lido e gravado pelo módulo `catalog-availability` |

O catálogo é do tenant, não da unidade. As tabelas têm RLS e estão na [migration](../../packages/db/migrations/) da T01.

## Onde está

| Parte | Caminho |
|---|---|
| Contratos | [`product.ts`](../../packages/contracts/src/product.ts) |
| Cálculo do preço | [`packages/product-pricing`](../../packages/product-pricing/src/quote.ts) |
| API | [`modules/product-catalog`](../../apps/api/src/modules/product-catalog/index.ts) |

## Visível (D1)

A loja só vê o que passa pela D1. O SQL ([`loadVisibleCatalog`](../../apps/api/src/modules/product-catalog/product-catalog.repository.ts)) traz só o que está ativo, e o [mapper](../../apps/api/src/modules/product-catalog/product-catalog.mapper.ts) aplica o resto, nesta ordem:

1. Monta os grupos com as opções. Grupo sem opção ativa fica de fora.
2. Monta cada produto com as variações ativas. Produto sem variação fica de fora. `optionGroupIds` traz só os grupos que sobraram, na ordem das ligações.
3. Monta cada categoria com os produtos. Categoria sem produto fica de fora.
4. `optionGroups` traz só os grupos ligados a algum produto que sobrou.

O esgotado efetivo (D7) sai do SQL, com o relógio do banco: `sold_out` e (`sold_out_until` nulo ou no futuro). O `soldOut` do produto é o dele. "Todas as variações esgotadas" não esgota o produto: quem junta as duas coisas é o `isOrderable` (D6).

## Esgotado: gravação, modos e permissão (T06b)

- **Rota:** `PUT /staff/catalog/availability` com `{ target, id, soldOut }`. Os alvos são `pizza_flavor`, `pizza_option`, `product`, `product_variant` e `product_option`. Item inativo pode ser marcado. Id que não existe no tenant dá `422` com o código do alvo (`flavor_not_found`, `option_not_found`, `product_not_found`, `variant_not_found`).
- **Efeito:** grava `sold_out`, `sold_out_until` (nulo ao desmarcar) e `updated_at`. **O `version` não muda** (decisão 89): esgotar não conflita com edição.
- **Dois modos** (`GET` e `PUT /staff/catalog/settings`, tabela `catalog_settings`; sem linha vale `next_day`, `version: 0`):
  - `next_day`: o esgotado vale até as próximas **05:00** de `America/Sao_Paulo`, estritamente depois de agora. Às 04:59:59 vira 05:00 do mesmo dia; às 05:00 em ponto, 05:00 do dia seguinte. A conta é a função pura [`soldOutUntil`](../../apps/api/src/modules/catalog-availability/sold-out-until.ts); o fuso é fixo até a spec 005.
  - `manual`: `until` nulo, vale até alguém reativar.
- **Trocar o modo não mexe** no `until` de quem já está esgotado.
- **Relógio:** o `now` vem de `select now()` na mesma transação, o mesmo relógio das leituras. O `ctx.clock` não entra: nos testes ele fica parado em 01/01/2026 e o esgotado nasceria vencido.
- **Quem pode:** esgotar pede `catalog.toggle_availability` (owner, manager, attendant e kitchen; courier não). Ler as configurações pede `catalog.read`. Mudar o modo pede `catalog.manage` (owner e manager).
- **Esgotar a única opção de um grupo obrigatório** é aceito (D5 não conta esgotado); o produto deixa de ser pedível pelo `isOrderable`.

## API pública

As duas rotas são públicas, e o host decide o tenant. Host desconhecido ou tenant que não está ativo recebe `404`.

| Rota | Resposta | Cache |
|---|---|---|
| `GET /api/public/stores/by-host/:host/products/catalog` | `PublicProductCatalog`; loja sem produtos devolve `{ categories: [], optionGroups: [] }` | `public, max-age=10` |
| `POST /api/public/stores/by-host/:host/products/quote` | `ProductQuote`, ou `422` com o código da regra (spec 004, 7.1) | `no-store` |

A cotação lê o catálogo e roda o `quoteProduct` fora da transação. Não grava nada nem passa pelo `originGuard` (decisão 60).

## Admin (T04)

Rotas em `/api/staff/products/*`, em [`product-catalog.routes.ts`](../../apps/api/src/modules/product-catalog/product-catalog.routes.ts). Os `GET` pedem `catalog.read`, e o resto pede `catalog.manage`. As respostas do admin saem com `no-store`.

| Rota | Sucesso | Regra |
|---|---|---|
| `GET /catalog` | 200 `StaffProductCatalog` | Tudo do tenant, inativos inclusive. `availability.until` só vem preenchido enquanto o esgotado é efetivo (D7) |
| `POST /categories` | 201 | Limite de 200 (D11) |
| `PATCH /categories/:categoryId` | 200 | `version`. Desativar não mexe nos produtos |
| `PUT /categories/order` | 200 | D10 |
| `POST /products` | 201 | `categoryId` do tenant, senão `422 category_not_found`. Limite de 200. Grava as variações na mesma transação |
| `PATCH /products/:productId` | 200 | `version`. Trocar de categoria põe o produto no fim da nova. Ativar sem variação ativa é `422 product_without_variant` |
| `PUT /categories/:categoryId/products/order` | 200 | D10. Categoria inexistente é `404` |
| `POST /products/:productId/variants` | 201 | Produto inexistente é `404`. Limite de 10 por produto, contando as inativas |
| `PATCH /variants/:variantId` | 200 | `version`. Desativar a última variação ativa de um produto ativo é `422 product_without_variant` |
| `PUT /products/:productId/variants/order` | 200 | D10. Produto inexistente é `404` |

Regras:

- **D2 (variações):** de 1 a 10 por produto. A checagem de "última variação ativa" roda sob a trava, e o produto inativo aceita desativar qualquer variação.
- **D10 (ordem):** o `sort` não entra em nenhum input de criação ou edição. Um item novo vai para o fim da lista (maior `sort` + 1, ou 0). O `PUT …/order` lê os ids dentro da transação, depois da trava. Se o conjunto enviado não for exatamente o gravado (falta, sobra ou é de outro tenant), responde `422 order_mismatch`. Grava `sort = posição` com um `UPDATE` por id, sem mexer no `version` e atualizando o `updated_at`.
- **D11 (limites):** 200 categorias e 200 produtos por tenant, contando os inativos. Passar disso é `422 catalog_limit_reached`.
- **`version`:** nenhuma linha mudou e o registro existe é `409`; não existe é `404`. Criar uma variação não sobe o `version` do produto.
- **Trava:** [`lockProductCatalog`](../../apps/api/src/modules/product-catalog/product-catalog.lock.ts) é um advisory lock por tenant (chave `product-catalog:<tenantId>`), pego no começo da transação. Vale para toda gravação que cria (limite), que ativa ou desativa produto ou variação (D2), que troca o produto de categoria e que reordena. Os `PATCH` que só mudam nome, descrição, preço ou destaque não a pegam.

## Admin: grupos, opções e ligação (T05)

Todas as rotas abaixo pedem `catalog.manage`. As respostas de `ProductOptionGroup` e `ProductOptionItem` já existiam desde a T04.

| Rota | Sucesso | Regras |
|---|---|---|
| `POST /option-groups` | 201 `ProductOptionGroup` (`items: []`) | Nasce ativo, no fim da lista. Limite de 200 grupos |
| `PATCH /option-groups/:groupId` | 200 | `version`. `minSelect` e `maxSelect` vão juntos. Mudar `minSelect` ou `active` passa pela D5 |
| `PUT /option-groups/order` | 200 `ProductOptionGroup[]` | D10, com todos os grupos do tenant |
| `POST /option-groups/:groupId/items` | 201 `ProductOptionItem` | Grupo inexistente é `404`. O grupo pode estar inativo. Limite de 200 opções no tenant, somando os grupos. Passa pela D5 (+1 opção ativa) |
| `PATCH /option-items/:itemId` | 200 | `version`. Mudar `active` passa pela D5 (±1). A opção não muda de grupo |
| `PUT /option-groups/:groupId/items/order` | 200 `ProductOptionItem[]` | D10, com as opções do grupo. Grupo inexistente é `404` |
| `PUT /products/:productId/option-groups` | 200 `Product` | Produto inexistente é `404`. Id que não é grupo do tenant é `422 option_group_not_found`. Até 10 grupos, sem repetir; `[]` desliga todos. Grupo inativo pode ser ligado. Apaga as ligações e grava as novas com `sort` = posição. Não sobe o `version` do produto |

- **D5 (grupo atendível):** [`assertStaysSatisfiable`](../../apps/api/src/modules/product-catalog/product-catalog.groups.ts) é uma cópia da regra da pizza, sem import entre os módulos. Um grupo inativo ou sem opção ativa não exige nada. Só é recusada a gravação que **quebra** um grupo que estava atendível, com `422 option_group_unsatisfiable` e os `details` `minSelect` e `activeItems`. Um grupo já quebrado, gravado fora do admin, continua editável. O esgotado não entra na conta; a rota de esgotar é a da T06b.
- **Preço da opção:** um só (`priceCents`), sem tabela por tamanho.
- **Trava:** `lockProductCatalog(tx)` precisa ser chamada, no começo da transação, por toda gravação que cria (limite de grupo ou de opção), que muda `minSelect` ou `active` de grupo, que muda `active` de opção, que reordena grupos ou opções e que troca a ligação produto–grupo. Os `PATCH` que mudam só nome ou preço não a pegam. Quem criar um caminho novo desses precisa chamá-la e entrar no teste de concorrência.

## Telas do admin (T09)

`/cardapio/produtos` ([`product-catalog`](../../apps/admin/src/modules/product-catalog/useProductCatalog.ts)), com `catalog.read`. O menu lateral tem "Pizzas" e "Produtos". Abas em `?aba=`: `categorias`, `produtos` (padrão) e `adicionais`. Quem não tem `catalog.manage` vê tudo desabilitado e sem botão de gravar.

- **Estado:** `useProductCatalog` tem `catalog`, `loading`, `saving`, `error`, `notice`, `canManage`, `load()` e `save(call)`. Toda gravação passa pelo `save`, que recarrega o catálogo. `version_conflict` e `order_mismatch` recarregam e mostram a `notice` de conflito; os outros erros viram `error`, sem recarregar.
- **Categorias:** uma linha por categoria (nome, "Ativa", Salvar, setas) e uma linha para criar.
- **Produtos:** um bloco por categoria, com o preço (a variação mais barata, "a partir de" se houver mais de uma), os selos e as setas. O `ProductDialog` cria (com as variações) e edita em três seções: dados, variações e adicionais do produto (`setProductOptionGroups` com a lista inteira).
- **Adicionais:** um cartão por grupo, com as opções dentro e uma linha para criar. O `groupChanges` manda `minSelect` e `maxSelect` juntos.
- **Regras sem tela:** `reorder.ts`, `product-form.ts`, `variant-form.ts` e `group-form.ts`. O preço é texto ("6,50"), convertido pelo `parseReais` da pizza.
- **Fora daqui:** esgotado e disponibilidade (T10), fotos (spec 007).

## Loja (T08)

A página `/` mostra, nesta ordem: **Destaques** (só se houver), as pizzas, uma seção por categoria de produto e as unidades. Toda regra vem do `store-core`; as telas só ligam botões a ele.

- **Destaques:** [`FeaturedList`](../../apps/loja/src/modules/products/components/FeaturedList.vue) usa o `featuredItems`. Um sabor leva a `/montar?sabor=<id>`; um produto abre o diálogo.
- **Categorias:** [`ProductSection`](../../apps/loja/src/modules/products/components/ProductSection.vue) e [`ProductCard`](../../apps/loja/src/modules/products/components/ProductCard.vue). O cartão mostra "a partir de R$ x" com mais de uma variação disponível, "R$ x" com uma só e nenhum preço sem variação disponível.
- **Esgotado (D6):** o [`SoldOutBadge`](../../apps/loja/src/components/SoldOutBadge.vue) ("Esgotado hoje") aparece no produto não pedível (o cartão fica `disabled`), no sabor (vira bloco com `aria-disabled`, sem link), nas variações e opções do diálogo e no montador (botão e opção desabilitados).
- **Diálogo:** [`ProductDialog`](../../apps/loja/src/modules/products/components/ProductDialog.vue) cria o `useProductBuilder` e o `useAddProduct` num `effectScope`, parado ao fechar. Variações em `radiogroup` "Tamanho" só quando há mais de uma. Grupos em rádio (máximo 1) ou checkbox. O "Adicionar" mostra o total e fecha o diálogo no desfecho `added`.
- **Mensagens:** o `useAddProduct` reusa as do montador, e a de `catalog-changed` diz "O cardápio mudou. Revise sua pizza." também num produto.

## Seed

`seedProductCatalog(tx, seed)` grava o `DEMO_PRODUCT_SEED` (spec 004, 12): Refrigerantes (Coca-Cola em destaque e Guaraná, com lata e 2 L) e Sobremesas (Pudim, com a Calda extra). A ordem no seed é a ordem de exibição. Grupo desconhecido no seed é erro de programação. O tenant que já tem alguma categoria não é alterado, e a função devolve `false`.

O `npm run dev:seed` grava os produtos depois da pizza, nos dois tenants. Se o `forno-alto` já existe, grava os produtos só nos tenants do seed que ainda não têm categoria.

## Testes

Em [`__tests__`](../../apps/api/src/modules/product-catalog/__tests__/), com a `productStore(seed)` e a `productStaffSetup(role)` de `fixtures.ts`:

| Arquivo | Cobre |
|---|---|
| `product-catalog.public.test.ts` | D1, esgotado efetivo, cotação, host e o contrato (A1 a A6, P1 a P4) |
| `product-catalog.isolation.test.ts` | Dois tenants (A7 e A7b) |
| `product-catalog.seed.test.ts` | Seed e `dev:seed` (S1 a S3) |
| `product-catalog.routes.test.ts` | Matriz papel × rota, sessão e o formato do `GET /catalog` (A8, R1, R2) |
| `product-catalog.products.test.ts` | Criar, editar, limites e D2 (A9 a A13, A18, P1 a P5) |
| `product-catalog.order.test.ts` | Ordem, D10 (A16, A17, O1 a O6) |
| `product-catalog.groups.test.ts` | Grupos, opções, D5 e ligação (A14, A19, A20, G1 a G7, L1 a L4) |
| `product-catalog.concurrency.test.ts` | A trava sob concorrência (K1, K2) |
| `product-catalog.staff-isolation.test.ts` | Dois tenants no admin (A21, I1, I2) |
