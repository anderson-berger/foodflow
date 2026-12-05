# Domínio: catálogo de pizza

Produtos que não são pizza: [`produtos.md`](produtos.md).

O que existe **hoje** no código: a leitura do catálogo, o cálculo do preço, o montador da loja e o cadastro pelo admin (fatias 001a, 001c e 001b). O comportamento pedido está na [spec 001](../specs/001-catalogo-montador.md), e as decisões, no [`decisoes.md`](../decisoes.md) (58 a 61, 63 e 64). Onde a implementação difere da spec, o motivo está nos ajustes do [README das tarefas](../specs/001/README.md).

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
| Cliente HTTP | [`public.ts`](../../packages/api-client/src/public.ts) (loja) e [`pizza-staff.ts`](../../packages/api-client/src/pizza-staff.ts) (admin) |
| Permissões | [`authz.ts`](../../packages/contracts/src/authz.ts) |
| Admin, telas do cardápio | [`modules/pizza-catalog`](../../apps/admin/src/modules/pizza-catalog/pages/PizzaCatalogPage.vue) |
| Loja, página do cardápio | [`StorePage.vue`](../../apps/loja/src/pages/StorePage.vue) |
| Loja, montador | [`modules/pizza-builder`](../../apps/loja/src/modules/pizza-builder/pages/BuilderPage.vue) |
| Estado da loja | [`storefront.ts`](../../packages/store-core/src/storefront/storefront.ts) e [`cart.ts`](../../packages/store-core/src/cart/cart.ts) |

## Cálculo do preço

`quotePizza(catalog, input)` é uma função pura, usada pela API e pela loja (decisão 58). A loja a usa só para exibir: o que entra no carrinho é a resposta do servidor.

- **Base:** o maior preço entre as frações (`highest`) ou a média delas (`average`), com o meio arredondado para cima. Um sabor repetido conta uma vez por fração.
- **Opções:** cada uma soma o preço no tamanho. Numa escolha por fração, `full` cobra o preço inteiro, e `proportional`, a parte correspondente.
- **Erro de regra** é retorno, não exceção: a função devolve o primeiro, na ordem da seção 5.2 da spec.

O catálogo que a função recebe só tem o que está ativo. O que não está nele não existe.

## Esgotado e destaque

- **Destaque:** o sabor tem `featured` (padrão `false`). O admin grava pelo `POST` e pelo `PATCH /flavors/:flavorId`; não há regra além do Zod. No seed de demonstração, só a Calabresa nasce em destaque.
- **Esgotado:** sabor e opção têm `sold_out` e `sold_out_until`. Está esgotado quem tem `sold_out` e `until` nulo ou no futuro, pelo relógio do banco (`now()`), não pelo `ctx.clock`. O catálogo público traz `soldOut` (booleano); o do admin traz `availability: { soldOut, until }`, com `until` só enquanto vale.
- **Cotação:** o `quotePizza` recusa o sabor esgotado (`flavor_sold_out`, passo 5b) e a opção esgotada (`option_sold_out`, passo 9b). Sabor ou opção inexistente e opção repetida vêm antes.
- **Respostas de gravação** de sabor e opção são relidas com o esgotado efetivo.
- A gravação do esgotado (rota, modos e permissão) é da T06b, descrita abaixo. A tela do balcão, que esgota sabores e opções, e o modo do esgotado estão em [`produtos.md`](produtos.md#disponibilidade-no-admin-t10). O interruptor "Destaque" do sabor fica na aba Sabores (abaixo).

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

As duas rotas são públicas, e o host decide o tenant ([`public-tenant.ts`](../../apps/api/src/platform/http/public-tenant.ts)). Host desconhecido ou tenant que não está ativo recebe `404`.

| Rota | Resposta | Cache |
|---|---|---|
| `GET /api/public/stores/by-host/:host/pizza/catalog` | `PublicPizzaCatalog`, só com itens ativos e grupos que têm opção ativa | `public, max-age=10` |
| `POST /api/public/stores/by-host/:host/pizza/quote` | `PizzaQuote`, ou `422` com o código da regra | `no-store` |

O `quote` não grava nada nem passa pelo `originGuard` (decisão 60).

## Permissões

| Papel | `catalog.read` | `catalog.manage` | `catalog.toggle_availability` |
|---|---|---|---|
| owner e manager | ✔ | ✔ | ✔ |
| attendant e kitchen | ✔ | | ✔ |
| courier | | | |

Não há escopo de unidade, porque o catálogo é do tenant (decisão 61).

## API do admin

As rotas ficam em [`pizza-catalog.routes.ts`](../../apps/api/src/modules/pizza-catalog/pizza-catalog.routes.ts), e os contratos, em [`pizza.ts`](../../packages/contracts/src/pizza.ts). Os `GET` pedem `catalog.read`; o resto pede `catalog.manage`.

| Rota (sob `/api/staff/pizza`) | O que faz |
|---|---|
| `GET /catalog` | Tudo do tenant, inclusive os inativos e os preços de tamanhos inativos |
| `GET /settings` | As configurações; sem linha, os padrões com `version: 0` e datas `null` |
| `PUT /settings` | Com `version: 0` cria a linha; senão, a versão precisa bater |
| `POST /sizes` | Cria um tamanho, sempre inativo |
| `PATCH /sizes/:sizeId` | Edita, ativa ou desativa |
| `POST /tiers` | Cria uma faixa com os preços |
| `PATCH /tiers/:tierId` | Edita; `prices`, se enviado, substitui todos os preços da faixa |
| `POST /flavors` | Cria um sabor ativo |
| `PATCH /flavors/:flavorId` | Edita; `color: null` apaga a cor |
| `POST /option-groups` | Cria um grupo ativo |
| `PATCH /option-groups/:groupId` | Edita; o mínimo e o máximo vão juntos |
| `POST /option-groups/:groupId/items` | Cria uma opção ativa com os preços; o grupo pode estar inativo |
| `PATCH /option-items/:itemId` | Edita; `prices` substitui todos os preços da opção. A opção não muda de grupo |

- **Versão:** versão antiga é `409 version_conflict`, e a troca de preços também a sobe. Um id que não existe ou é de outro tenant, na URL, é `404`. Nas configurações não há `404`.
- **Referência no body** que não é do tenant é `422` (decisão 59): `tier_not_found` para a faixa de um sabor, `size_not_found` para o tamanho de um preço.
- **Limite:** 200 itens por tipo, contando os inativos (`catalog_limit_reached`). Nas opções, o limite soma todos os grupos.
- Uma mudança aparece na loja em até 10 s, o tempo do cache do catálogo público.

## Preços completos

A regra (spec, 6.3): todo tamanho ativo tem preço em toda faixa e em toda opção ativa. O preço pode ser 0. A API bloqueia com `422 prices_incomplete`:

| Quando | O que o `details` lista |
|---|---|
| Ativar um tamanho | `tierId` de cada faixa e `itemId` de cada opção ativa sem preço nele, mesmo as de grupos inativos |
| Criar uma faixa ou uma opção, ou trocar os preços de uma delas | `sizeId` de cada tamanho ativo sem preço |
| Reativar uma opção | `sizeId`, conferindo os preços enviados ou, sem eles, os gravados |

O `details` segue o formato da spec 000: um `{ path, issue }` por pendência. Preço de tamanho inativo é aceito e gravado.

## Grupo que a loja não consegue atender

Um grupo ativo, com alguma opção ativa mas menos que o mínimo, faria todo pedido falhar. A API recusa com `422 option_group_unsatisfiable` a gravação que levaria a isso ([`pizza-catalog.groups.ts`](../../apps/api/src/modules/pizza-catalog/pizza-catalog.groups.ts)): subir o mínimo ou reativar o grupo, e criar, reativar ou desativar uma opção.

- Sem nenhuma opção ativa, o grupo fica fora da loja. Por isso, um grupo com mínimo 0 ou 1 nunca é bloqueado.
- Para montar um grupo que exige 2 ou mais, crie as opções com o mínimo menor e suba depois, ou monte com o grupo desativado.
- Um grupo já quebrado, gravado fora do admin, continua editável, para poder ser consertado.

## Trava das gravações

As gravações das duas seções acima pegam antes o [`lockCatalog`](../../apps/api/src/modules/pizza-catalog/pizza-catalog.lock.ts), um advisory lock por tenant: sem ele, duas gravações simultâneas poderiam passar juntas pelas checagens, como ativar um tamanho e criar uma faixa sem o preço dele. Quem criar um caminho novo que grave preço, ative um tamanho ou mude o que um grupo exige ou oferece precisa chamá-lo no começo da transação, e entrar na lista do teste de concorrência.

## Telas do admin

Uma página, `/cardapio/pizzas`, com a aba na URL (`?aba=`). Sem `catalog.manage`, tudo é só leitura.

| Aba | Arquivo |
|---|---|
| Tamanhos | [`SizesTab.vue`](../../apps/admin/src/modules/pizza-catalog/tabs/SizesTab.vue) |
| Faixas e preços (matriz) | [`TiersTab.vue`](../../apps/admin/src/modules/pizza-catalog/tabs/TiersTab.vue) |
| Sabores, com a cor e o destaque | [`FlavorsTab.vue`](../../apps/admin/src/modules/pizza-catalog/tabs/FlavorsTab.vue) |
| Bordas e adicionais | [`OptionsTab.vue`](../../apps/admin/src/modules/pizza-catalog/tabs/OptionsTab.vue) |
| Regras | [`RulesTab.vue`](../../apps/admin/src/modules/pizza-catalog/tabs/RulesTab.vue) |

- **Gravação:** todas as abas passam pelo `save` de [`usePizzaCatalog`](../../apps/admin/src/modules/pizza-catalog/usePizzaCatalog.ts), que recarrega o catálogo inteiro depois de gravar, num conflito de versão e num `prices_incomplete`.
- **Matriz de preços:** faixas e opções usam [`price-matrix.ts`](../../apps/admin/src/modules/pizza-catalog/price-matrix.ts). A montagem da tabela se repete nas duas abas.
- **Edição não salva:** depois de uma recarga, a linha mantém o que foi digitado enquanto a versão dela não mudar. Se mudou, mostra o que está gravado, mesmo sem aviso quando a recarga veio de outra linha. A exceção é ligar ou desligar uma opção, que mantém o digitado.
- **Aba Regras:** os exemplos usam o mesmo `quotePizza` da API e da loja sobre o cardápio do tenant ([`rules-preview.ts`](../../apps/admin/src/modules/pizza-catalog/rules-preview.ts)).
- **Foto do sabor:** `photoUrl` no sabor, enviada no formulário da aba Sabores, só com o sabor salvo. Veja [`aparencia.md`](aparencia.md).
- **Testes:** o admin não monta componentes nos testes. Regra nova vai para um arquivo `.ts` testável, e a tela é conferida à mão.

## Loja

- **`/`**: o cardápio por categoria, com "a partir de", e a barra do carrinho.
- **`/montar`** (`?sabor=<id>` opcional): dois passos. As regras ficam em [`usePizzaBuilder`](../../packages/store-core/src/pizza-builder/usePizzaBuilder.ts), testável sem tela; os componentes só ligam botões a ele.
- **Adicionar** ([`useAddToCart`](../../packages/store-core/src/pizza-builder/useAddToCart.ts)): o item só entra no carrinho se o servidor devolver o mesmo preço unitário. Preço diferente ou `422` recarrega o cardápio e tira da pizza o que sumiu.
- **Carrinho:** fica salvo no aparelho (`localStorage`, chave `ff.cart.v1`) por 24 h desde a última mudança; vencido ou inválido, começa vazio. O preço salvo é o que o servidor confirmou no "Adicionar"; o checkout recalcula tudo no servidor (decisão 14). Sem `localStorage`, vale só em memória. Ainda sem checkout.
- **Cores:** todas em [`tokens.css`](../../apps/loja/src/css/tokens.css), num tema único. A cor do sabor vem do cadastro; sem ela, de uma paleta de reserva.

## De onde vem o cardápio

Do cadastro no admin. O [seed](../../apps/api/src/modules/pizza-catalog/pizza-catalog.seed.ts) continua gravando o cardápio de demonstração pelo `npm run dev:seed`: o mesmo nos dois tenants, e o `nonna-verde` com a regra da média. Se o `forno-alto` já existe, o comando não altera a pizza; só grava os produtos que faltarem ([`produtos.md`](produtos.md)). Para apresentar, veja o [roteiro da demonstração](../guides/demo-montador.md).

## Cuidados

- **Preços completos:** quem garante é a API do admin, não o banco. O seed e o `insertPizzaCatalog` não conferem. O `price_not_configured` do `quotePizza` fica como defesa.
- **Limite de 200:** em tamanho, sabor e grupo não há trava, então duas criações simultâneas podem chegar a 201. É aceito no MVP.
- **Grupo obrigatório sem opção grátis:** a loja não pré-seleciona nada. Até o cliente escolher, não há preço, o resumo mostra a pizza sem sabores e o "Adicionar" fica desabilitado. O "Continuar" funciona sem valor. O cardápio do seed não cai nesse caso, mas o admin permite criar um assim: a venda funciona, só sem a pré-seleção.
- **Nada é apagado** (decisão 61): itens são desativados, e uma faixa não pode nem ser desativada.
- **`insertPizzaCatalog`** serve ao seed e aos testes; o CRUD do admin usa funções próprias por entidade.

## Testes

| O que cobrem | Onde |
|---|---|
| Regras do preço | [`quote.test.ts`](../../packages/pizza-pricing/test/quote.test.ts) |
| Constraints do banco | [`pizza-catalog.constraints.test.ts`](../../packages/db/__tests__/pizza-catalog.constraints.test.ts) |
| Rotas públicas e isolamento entre tenants | [`__tests__` do módulo](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.public.test.ts) e [isolamento](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.isolation.test.ts) |
| Permissão por papel nas rotas do admin | [`routes`](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.routes.test.ts) |
| Isolamento nas rotas do admin | [`staff-isolation`](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.staff-isolation.test.ts) |
| Cadastro e os três bloqueios dos preços completos (bloco `6.3`) | [`flavors-options`](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.flavors-options.test.ts), [`sizes-tiers`](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.sizes-tiers.test.ts) e [`settings`](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.settings.test.ts) |
| Grupo que a loja não consegue atender | [`sellable-groups`](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.sellable-groups.test.ts) |
| Trava das gravações | [`concurrency`](../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.concurrency.test.ts) |
| Admin: estado e tamanhos, dinheiro, matriz | [`pizza-catalog`](../../apps/admin/src/__tests__/pizza-catalog.test.ts), [`money`](../../apps/admin/src/__tests__/money.test.ts) e [`price-matrix`](../../apps/admin/src/__tests__/price-matrix.test.ts) |
| Admin: sabores, grupos, exemplos das regras | [`flavor-form`](../../apps/admin/src/__tests__/flavor-form.test.ts), [`option-groups`](../../apps/admin/src/__tests__/option-groups.test.ts) e [`rules-preview`](../../apps/admin/src/__tests__/rules-preview.test.ts) |
| Loja: regras do montador, carrinho e Adicionar | [`packages/store-core/test`](../../packages/store-core/test/usePizzaBuilder.test.ts) |
| Loja: telas | [`apps/loja/src/__tests__`](../../apps/loja/src/__tests__/StorePage.test.ts) |
| Ponta a ponta | [`montador.spec.ts`](../../e2e/tests/montador.spec.ts) |
