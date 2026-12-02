# Domínio: catálogo de produtos

O que existe **hoje** no código: a leitura pública dos produtos, a cotação e o seed (spec 004, fatia 004a, até a T03). O comportamento pedido está na [spec 004](../specs/004-catalogo-geral.md), e as decisões, no [`decisoes.md`](../decisoes.md) (85 a 91). O admin chega na T04 e na T05. Pizza: [`catalogo.md`](catalogo.md).

## Conceitos

| Termo | No código | O que é |
|---|---|---|
| Categoria | `product_categories` | Agrupa produtos na loja |
| Produto | `products` | Item simples (bebida, sobremesa, lanche). Tem destaque e esgotado |
| Variação | `product_variants` | De 1 a 10 por produto, cada uma com nome e preço (`Lata 350 ml`, `2 L`) |
| Grupo de opções | `product_option_groups` | Adicionais compartilhados, com mínimo e máximo de escolhas |
| Opção | `product_option_items` | Um item do grupo, com um preço só |
| Ligação | `product_option_group_links` | Liga um grupo a um produto, com a ordem do produto. É a única linha que se apaga |
| Configurações | `catalog_settings` | Modo do esgotado. Sem linha, vale `next_day`. Ainda sem uso na API |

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

## API pública

As duas rotas são públicas, e o host decide o tenant. Host desconhecido ou tenant que não está ativo recebe `404`.

| Rota | Resposta | Cache |
|---|---|---|
| `GET /api/public/stores/by-host/:host/products/catalog` | `PublicProductCatalog`; loja sem produtos devolve `{ categories: [], optionGroups: [] }` | `public, max-age=10` |
| `POST /api/public/stores/by-host/:host/products/quote` | `ProductQuote`, ou `422` com o código da regra (spec 004, 7.1) | `no-store` |

A cotação lê o catálogo e roda o `quoteProduct` fora da transação. Não grava nada nem passa pelo `originGuard` (decisão 60).

## Seed

`seedProductCatalog(tx, seed)` grava o `DEMO_PRODUCT_SEED` (spec 004, 12): Refrigerantes (Coca-Cola em destaque e Guaraná, com lata e 2 L) e Sobremesas (Pudim, com a Calda extra). A ordem no seed é a ordem de exibição. Grupo desconhecido no seed é erro de programação. O tenant que já tem alguma categoria não é alterado, e a função devolve `false`.

O `npm run dev:seed` grava os produtos depois da pizza, nos dois tenants. Se o `forno-alto` já existe, grava os produtos só nos tenants do seed que ainda não têm categoria.

## Testes

Em [`__tests__`](../../apps/api/src/modules/product-catalog/__tests__/), com a `productStore(seed)` de `fixtures.ts`:

| Arquivo | Cobre |
|---|---|
| `product-catalog.public.test.ts` | D1, esgotado efetivo, cotação, host e o contrato (A1 a A6, P1 a P4) |
| `product-catalog.isolation.test.ts` | Dois tenants (A7 e A7b) |
| `product-catalog.seed.test.ts` | Seed e `dev:seed` (S1 a S3) |
