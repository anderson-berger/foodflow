# Domínio: catálogo de pizza

O que existe **hoje** no código: a leitura do catálogo, o cálculo do preço e o montador da loja (fatias 001a e 001c). O comportamento pedido está na [spec 001](../specs/001-catalogo-montador.md), e as decisões, no [`decisoes.md`](../decisoes.md) (58 a 61, 63 e 64).

Ainda **não existe** o cadastro pelo admin (001b): não há rotas `/api/staff/pizza/*`, telas nem as permissões `catalog.read` e `catalog.manage`.

## Conceitos

| Termo | No código | O que é |
|---|---|---|
| Tamanho | `pizza_sizes` | Define quantos sabores cabem e quantas fatias tem |
| Faixa de preço | `price_tiers`, `price_tier_prices` | Um preço por tamanho. O preço do sabor é o da faixa dele |
| Sabor | `pizza_flavors` | Categoria (`savory` ou `sweet`), faixa e cor opcional |
| Grupo de opções e opção | `option_groups`, `option_items`, `option_item_prices` | Borda e adicionais. O grupo tem mínimo e máximo de escolhas e pode permitir a escolha por fração; a opção tem um preço por tamanho |
| Fração | Só no pedido | Cada sabor escolhido, contando repetições, na posição 0 a k−1 |
| Configurações | `pizza_settings` | Regra de preço, preço da opção por fração e mistura de categorias. Sem linha, valem os padrões |

O catálogo é do tenant, não da unidade. As oito tabelas têm RLS e estão na [migration do catálogo](../../packages/db/migrations/20261210000001_pizza_catalog.sql). Faixas não têm a coluna `active`.

## Onde está

| Parte | Caminho |
|---|---|
| Contratos | [`pizza.ts`](../../packages/contracts/src/pizza.ts) e [`errors.ts`](../../packages/contracts/src/errors.ts) |
| Cálculo do preço | [`packages/pizza-pricing`](../../packages/pizza-pricing/src/quote.ts) e os [rótulos](../../packages/pizza-pricing/src/labels.ts) |
| API | [`modules/pizza-catalog`](../../apps/api/src/modules/pizza-catalog/index.ts) |
| Cliente HTTP | [`public.ts`](../../packages/api-client/src/public.ts) |
| Loja, página do cardápio | [`StorePage.vue`](../../apps/loja/src/pages/StorePage.vue) |
| Loja, montador | [`modules/pizza-builder`](../../apps/loja/src/modules/pizza-builder/pages/BuilderPage.vue) |
| Estado da loja | [`storefront.ts`](../../apps/loja/src/stores/storefront.ts) e [`cart.ts`](../../apps/loja/src/stores/cart.ts) |

## Cálculo do preço

`quotePizza(catalog, input)` é uma função pura, usada pela API e pela loja (decisão 58). A loja a usa só para exibir: o que entra no carrinho é a resposta do servidor.

- **Base:** o maior preço entre as frações (`highest`) ou a média delas (`average`), com o meio arredondado para cima. Um sabor repetido conta uma vez por fração.
- **Opções:** cada uma soma o preço no tamanho. Numa escolha por fração, `full` cobra o preço inteiro, e `proportional`, a parte correspondente.
- **Erro de regra** é retorno, não exceção: a função devolve o primeiro, na ordem da seção 5.2 da spec.

O catálogo que a função recebe só tem o que está ativo. O que não está nele não existe.

## API

As duas rotas são públicas, e o host decide o tenant ([`public-tenant.ts`](../../apps/api/src/platform/http/public-tenant.ts)). Host desconhecido ou tenant que não está ativo recebe `404`.

| Rota | Resposta | Cache |
|---|---|---|
| `GET /api/public/stores/by-host/:host/pizza/catalog` | `PublicPizzaCatalog`, só com itens ativos e grupos que têm opção ativa | `public, max-age=10` |
| `POST /api/public/stores/by-host/:host/pizza/quote` | `PizzaQuote`, ou `422` com o código da regra | `no-store` |

O `quote` não grava nada nem passa pelo `originGuard` (decisão 60).

## Loja

- **`/`**: o cardápio por categoria, com "a partir de", e a barra do carrinho.
- **`/montar`** (`?sabor=<id>` opcional): dois passos. As regras ficam em [`usePizzaBuilder`](../../apps/loja/src/modules/pizza-builder/usePizzaBuilder.ts), testável sem tela; os componentes só ligam botões a ele.
- **Adicionar** ([`useAddToCart`](../../apps/loja/src/modules/pizza-builder/useAddToCart.ts)): o item só entra no carrinho se o servidor devolver o mesmo preço unitário. Preço diferente ou `422` recarrega o cardápio e tira da pizza o que sumiu.
- **Carrinho:** só em memória, sem checkout. Recarregar a página o esvazia.
- **Cores:** todas em [`tokens.css`](../../apps/loja/src/css/tokens.css), num tema único. A cor do sabor vem do cadastro; sem ela, de uma paleta de reserva.

## De onde vem o cardápio

Até a 001b, só do [seed](../../apps/api/src/modules/pizza-catalog/pizza-catalog.seed.ts), pelo `npm run dev:seed`: o mesmo cardápio nos dois tenants, e o `nonna-verde` com a regra da média. Se o `forno-alto` já existe, o seed não altera nada. Para apresentar, veja o [roteiro da demonstração](../guides/demo-montador.md).

## Cuidados para a 001b

- **Preços completos** (spec, 6.3): o banco não garante que toda faixa e toda opção ativa tenham preço em todo tamanho ativo, e o seed não confere. Quem vai garantir é o admin. Até lá, o `quotePizza` responde `price_not_configured`.
- **Grupo obrigatório sem opção grátis:** a loja não pré-seleciona nada. Até o cliente escolher, não há preço, o resumo mostra a pizza sem sabores e o "Adicionar" fica desabilitado. O "Continuar" funciona sem valor. O cardápio do seed não cai nesse caso.
- **Nada é apagado** (decisão 61): itens são desativados.
- **`insertPizzaCatalog`** serve ao seed e aos testes; o CRUD do admin usa funções próprias por entidade.

## Testes

| O que cobrem | Onde |
|---|---|
| Regras do preço | [`quote.test.ts`](../../packages/pizza-pricing/test/quote.test.ts) |
| Constraints do banco | [`pizza-catalog.constraints.test.ts`](../../packages/db/__tests__/pizza-catalog.constraints.test.ts) |
| Rotas e isolamento entre tenants | [`__tests__` do módulo](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.public.test.ts) e [isolamento](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.isolation.test.ts) |
| Montador e telas | [`apps/loja/src/__tests__`](../../apps/loja/src/__tests__/usePizzaBuilder.test.ts) |
| Ponta a ponta | [`montador.spec.ts`](../../e2e/tests/montador.spec.ts) |
