# Domínio: cardápio

Tudo o que o restaurante vende é um **produto**: pizza, lanche, bebida, combo. Este documento diz o que o código faz **hoje**. O comportamento pedido está na [spec 013](../specs/013-cardapio-unificado.md), e as decisões, em [`decisoes.md`](../decisoes.md) (162 a 186 e 188). O que a spec deixou de fora está na [seção 12](../specs/013-cardapio-unificado.md#12-fora-do-escopo) dela.

Substitui o `catalogo.md` (pizza) e o `produtos.md` (produtos), que saíram na 013.

## Conceitos

| Termo | No código | O que é |
|---|---|---|
| Grade | `menu_size_grids` | Um conjunto de tamanhos com as regras da divisão: nome da parte ("sabor"), regra de preço (`highest` ou `average`), preço da opção por parte (`full` ou `proportional`) e "misturar categorias" |
| Tamanho | `menu_sizes` | Item da grade: diâmetro, fatias e máximo de partes (1 a 4). Nasce inativo (`active = false`) |
| Faixa | `menu_tiers`, `menu_tier_prices` | Um preço por tamanho, de uma grade. Só existe no admin |
| Categoria | `menu_categories` | Agrupa produtos na loja. Tem uma grade ou nenhuma |
| Produto | `menu_products` | Nome, descrição, foto, destaque, ativo e esgotado. Em categoria com grade, tem uma faixa (`tier_id`) ou preço próprio por tamanho. Não tem cor (decisão 182) |
| Preço próprio | `menu_product_prices` | O preço do produto em cada tamanho, no lugar da faixa |
| Variação | `menu_variants` | Do produto de categoria sem grade: nome e preço ("350 ml", "2 L"), de 1 a 10 |
| Ingrediente | `menu_ingredients`, `menu_product_ingredients` | Cadastro do tenant, escolhido no produto, em ordem |
| Grupo de opções | `menu_option_groups` | Borda, adicionais, "Escolha a bebida". Tem mínimo e máximo de escolhas. Com grade, tem preço por tamanho e pode permitir a escolha por parte (`allow_per_part`) |
| Opção | `menu_option_items`, `menu_option_item_prices` | Item do grupo, com esgotado. Em grupo de grade, o preço vem por tamanho; fora dela, é um só (`price_cents`) |
| Ligação | `menu_option_group_links` | Liga um grupo a uma categoria (vale para todos os produtos dela) ou a um produto, com a ordem |
| Combo | opção com `variant_id` | A opção aponta para a variação de um produto sem grade, com um acréscimo (0 = incluso) |
| Parte | Só no pedido | Cada produto escolhido numa grade, na posição 0 a k−1 |
| Configuração do esgotado | `catalog_settings` | Modo do esgotado. Sem linha, vale `next_day` |

O cardápio é do tenant, não da unidade. As tabelas têm RLS e vêm da migration [`20270104000001_menu.sql`](../../packages/db/migrations/20270104000001_menu.sql). O mapa delas está em [`database.md`](../database.md).

## Onde fica cada parte

| Parte | Caminho |
|---|---|
| API: admin e leitura pública | [`modules/menu`](../../apps/api/src/modules/menu/index.ts) |
| API: esgotado | [`modules/catalog-availability`](../../apps/api/src/modules/catalog-availability/index.ts) |
| Cálculo | [`packages/menu-pricing`](../../packages/menu-pricing/src/index.ts): `quoteItem` e `compareProducts` |
| Contratos | [`menu.ts`](../../packages/contracts/src/menu.ts), [`catalog.ts`](../../packages/contracts/src/catalog.ts) (esgotado) e [`legacy-quotes.ts`](../../packages/contracts/src/legacy-quotes.ts) (pedidos antigos) |
| Loja, regras | [`packages/store-core`](../../packages/store-core/src/menu-builder/menu.ts): cardápio, montadores e carrinho |
| Loja, telas | [`StorePage.vue`](../../apps/loja/src/pages/StorePage.vue), [`modules/menu`](../../apps/loja/src/modules/menu/components/MenuProductDialog.vue) e [`modules/menu-builder`](../../apps/loja/src/modules/menu-builder/pages/MenuBuilderPage.vue) |
| Admin | [`modules/menu`](../../apps/admin/src/modules/menu/routes.ts) (Produtos, formulário do produto, Configuração) e [`modules/catalog-availability`](../../apps/admin/src/modules/catalog-availability/routes.ts) |

### API: o módulo `menu`

- **Admin** (`/api/staff/menu/...`, em [`menu.routes.ts`](../../apps/api/src/modules/menu/menu.routes.ts)): `GET /staff/menu` traz o cardápio inteiro, inativos inclusive, com `catalog.read`. As gravações pedem `catalog.manage`: grades, tamanhos, faixas, categorias, ingredientes, produtos (com a foto, os ingredientes e as variações), grupos, opções e as ligações de categoria e de produto. Há `PUT .../order` para reordenar as listas que têm ordem manual (decisão 171).
- **Pública** (em [`menu.public.routes.ts`](../../apps/api/src/modules/menu/menu.public.routes.ts); o host decide o tenant):

| Rota | Resposta | Cache |
|---|---|---|
| `GET /api/public/stores/by-host/:host/menu` | `PublicMenu` | `public, max-age=10`; erro não manda cache |
| `POST /api/public/stores/by-host/:host/menu/quote` | `MenuQuote`, ou `422` com o código da regra | `no-store` |

- **Trava:** [`lockMenu`](../../apps/api/src/modules/menu/menu.lock.ts) é um advisory lock por tenant. Quem grava preço, ativa tamanho, muda a grade de uma categoria, o que um grupo liga ou o nome de um ingrediente chama no começo da transação. Sem ela, duas gravações simultâneas passariam juntas pelas checagens.
- **Preços completos:** ativar um tamanho que deixa faixa, produto de preço próprio ou opção da grade sem preço nele dá `422 prices_incomplete`, com um `{ path, issue }` por pendência ([`menu.prices.ts`](../../apps/api/src/modules/menu/menu.prices.ts)). Criar faixa, produto ou opção sem o preço de um tamanho ativo dá o mesmo erro. Preço de tamanho inativo é aceito.
- **Ligações:** grupo de grade só liga a categoria ou produto da mesma grade; grupo com opção de combo só liga a categoria ou produto sem grade; sem combo dentro de combo. Erros: `option_group_grid_mismatch` e `combo_nesting_not_allowed` ([`menu.links.ts`](../../apps/api/src/modules/menu/menu.links.ts)).
- **Modelo de pizzaria:** `POST /staff/menu/starter/pizzeria` ([`menu.starter.ts`](../../apps/api/src/modules/menu/menu.starter.ts)) cria a grade Pizza (Broto, Média e Grande, com 1, 2 e 3 partes), as categorias "Pizzas salgadas" e "Pizzas doces", o grupo Borda (Catupiry, Cheddar e Chocolate, ligado às duas categorias) e 34 ingredientes. Ingrediente que o dono já tinha não se repete. Cardápio com grade ou categoria dá `409 menu_not_empty`, e nada muda. Os produtos e os preços vêm depois, pelo dono.
- **Leitura pública:** [`menu.public.mapper.ts`](../../apps/api/src/modules/menu/menu.public.mapper.ts) esconde o inativo, o produto de grade sem preço em algum tamanho ativo, o produto sem variação, a categoria sem produto e o grupo sem opção. A grade sem tamanho ativo some. Os produtos saem pelo `compareProducts`.

### Cálculo: `packages/menu-pricing`

`quoteItem(menu, input)` é uma função pura, usada pela API (cotação e pedido) e pela loja (decisões 58 e 87). O erro de regra é retorno, não exceção. Os dois formatos de entrada são `sized` (tamanho e partes) e `variant` (produto sem grade ou combo). O `compareProducts` põe os destaques primeiro e depois ordena pelo nome em pt-BR, sem separar acento e com número por valor ("Pizza 2" antes de "Pizza 10").

### Loja

- **Rotas:** `/` (cardápio) e `/montar?produto=<id>` (montador).
- **Cardápio:** "Destaques" no topo, com os produtos em destaque de todas as categorias (`featuredProducts`), e depois as categorias na ordem do admin. A loja não reordena os produtos de uma categoria: a ordem vem do servidor.
- **Produto de grade com divisão** (algum tamanho com `maxParts > 1`): o cartão leva ao montador, com o produto na primeira parte.
- **Produto de grade sem divisão, produto sem grade e combo:** o cartão abre o diálogo do produto ([`MenuProductDialog.vue`](../../apps/loja/src/modules/menu/components/MenuProductDialog.vue)), a "página do produto". Na grade sem divisão, o tamanho faz o papel da variação. A opção de combo mostra "Coca-Cola 2 L" e o acréscimo, quando há.
- **Estado:** `useSizedBuilder` (tamanho), `useVariantBuilder` (variação e combo) e `useAddMenuItem`, que cota no servidor e só põe no carrinho se o preço confirmar. Preço diferente ou `422` recarrega o cardápio e tira da escolha o que sumiu.
- **Carrinho:** `ff.cart.v3`, salvo no aparelho por 24 h desde a última mudança ([`storage.ts`](../../packages/store-core/src/cart/storage.ts)). Vencido ou inválido, começa vazio. Os `ff.cart.v1` e `ff.cart.v2` salvos são descartados. Cada item é `kind: 'item'`, com a entrada (`MenuItemInput`) e a cotação. O checkout recalcula tudo no servidor (decisão 14).

### Admin

- **Menu lateral** ([`layouts/menu.ts`](../../apps/admin/src/layouts/menu.ts), spec 009d, decisão 188): seções planas. **Cardápio** tem Produtos e Configuração. O cabeçalho mostra "Cardápio / Produtos" e a pílula do estado da loja; as seções Operação (Início, Pedidos, Promoções) e Loja ficam fora deste domínio.
- **Produtos** (`/cardapio/produtos`): um cartão por categoria, na ordem dela, com foto, nome, preço ("R$ 34,90 a R$ 79,90"), destaque, **esgotado** e ativo. Com o cardápio vazio, oferece "Novo produto" e "Começar com o modelo de pizzaria".
- **Formulário do produto** ([`ProductForm.vue`](../../apps/admin/src/modules/menu/components/ProductForm.vue), spec 015): editar é a página `/cardapio/produtos/:id` ([`ProductFormPage.vue`](../../apps/admin/src/modules/menu/pages/ProductFormPage.vue), com o "Sair sem salvar?"); criar é um modal (abaixo). o essencial primeiro, num cartão (decisão 184): **foto** ([`ProductPhoto.vue`](../../apps/admin/src/modules/menu/components/ProductPhoto.vue)), **Nome**, **Categoria** (com "+ Nova categoria") e **Preço**. Com grade, o preço é **Faixa** ou **Por tamanho** (uma linha por tamanho); sem grade, é a lista de variações. Abaixo, três seções recolhidas com um resumo ([`ProductSection.vue`](../../apps/admin/src/modules/menu/components/ProductSection.vue)): **Descrição e ingredientes** (digitar um nome novo e dar Enter cria o ingrediente), **Adicionais** ("Da categoria", só leitura, e "Só deste produto") e **Destaque**. Erro de campo numa seção fechada a abre ao salvar.
- **Produto novo em modal** (spec 017, decisão 192): "Novo produto" (cabeçalho, "+" do celular e fim de cada categoria) abre o [`NewProductDialog.vue`](../../apps/admin/src/modules/menu/components/NewProductDialog.vue) sobre Produtos. O modal está na URL: `/cardapio/produtos?novo=1`, com `&categoria=<id>`. `/cardapio/produtos/novo` redireciona para lá, e sem `catalog.manage` o `?novo=1` é ignorado. Fechar (×, Esc, fora) volta uma entrada do histórico se ela é a lista, ou tira a query. Abaixo de 1024 px o modal ocupa a tela, sem a prévia. "Criar produto" fecha o modal e a lista mostra "Produto criado."; se a gravação ou a foto falha, vai para a edição do produto, com o erro.
- **Rascunho do produto novo** ([`product-draft.ts`](../../apps/admin/src/modules/menu/product-draft.ts)): o formulário vai para o `localStorage` 400 ms depois de cada mudança, na chave `ff.admin.product-draft.v1:<tenantId>:<accountId>` (um por pessoa e por restaurante). Guarda `{ v: 1, savedAt, values, hadPhoto }`: a foto não entra, e com `hadPhoto` o lugar dela pede "Escolha a foto de novo". Ao abrir, `restoreDraft` confere contra o cardápio de hoje (categoria, faixa, tamanho, ingrediente e adicional que sumiram saem) e avisa "Parte do rascunho mudou no cardápio. Confira os campos.". Formulário igual ao vazio apaga o rascunho. Apaga também ao criar (os dois botões) e em "Descartar rascunho" (com confirmação). O botão da lista é sempre "Novo produto". Com rascunho, o clique pergunta "Continuar" ou "Começar outro" (este apaga o rascunho); recarregar com `?novo=1` abre direto o rascunho. Sem `localStorage`, tudo funciona, sem lembrar.
  - **Prévia da loja** ([`ProductStorePreview.vue`](../../apps/admin/src/modules/menu/components/ProductStorePreview.vue)): coluna à direita no desktop, presa ao rolar (decisão 185); some no celular.
  - **Foto ao criar** (decisão 186): a foto escolhida fica na tela e sobe depois que o produto é criado. Se a foto falhar, o produto fica criado e a tela abre a edição.
  - **Botões:** produto novo tem "Criar produto" e "Criar e cadastrar outro" ("Criar e novo" no celular), que limpa o nome e mantém a categoria; produto existente tem "Salvar alterações". Não há "Voltar aos produtos".
  - **Esgotado em Produtos** (spec 016, decisão 183): a coluna Esgotado tem um interruptor por produto. Com mais de uma variação ativa, cada variação ganha uma linha logo abaixo, com o próprio interruptor. O item esgotado mostra a etiqueta "Esgotado · Volta às 05:00" ou "Esgotado · Até reativar". Produto inativo, ou de categoria inativa, não tem interruptor. No celular, o produto se esgota pelo "⋯" ("Marcar esgotado") e cada variação tem uma chave "Esgotado".
- **Configuração** (`/cardapio/configuracao`, aba em `?aba=`): Categorias, Tamanhos (as grades, com o botão Regras), Faixas, Adicionais e Ingredientes, cada uma com contador, e **Esgotado**, a última, sem contador.
  - **Adicionais:** a tabela de cada grupo tem a coluna Esgotado para as opções. A opção de combo não tem interruptor: mostra "Segue o produto" (decisão 173). Opção inativa, ou de grupo inativo, fica sem interruptor.
  - **Esgotado** ([`SoldOutTab.vue`](../../apps/admin/src/modules/menu/tabs/SoldOutTab.vue), decisão 191): o modo "Quando o esgotado volta". O dono troca; os outros papéis leem.
- **Disponibilidade hoje** saiu (decisão 183). `/cardapio/disponibilidade` redireciona para Produtos.
- Sem `catalog.manage`, as telas ficam só de leitura. Atendente e cozinha (`catalog.toggle_availability`) mudam só o esgotado, em Produtos e em Adicionais.

## O preço

- **No admin:** em categoria com grade, o produto usa uma **faixa** (o preço vem dela) ou um **preço próprio** em cada tamanho. Sem grade, o preço está em cada variação.
- **Na leitura pública:** o produto de grade traz o **preço efetivo** por tamanho (`prices`), igual para faixa e preço próprio. A faixa não chega à loja (decisão 175). Produto sem grade traz as variações.
- **Na cotação:** o servidor recalcula tudo a cada pedido, com o cardápio lido na mesma transação, e grava o retrato do item (decisão 14).

## A divisão

- A **grade** decide: quantas partes cada tamanho aceita (`maxParts`), a regra de preço (`highest` cobra a parte mais cara; `average`, a média, com o meio arredondado para cima), o preço da opção por parte (`full` ou `proportional`) e se se pode misturar categorias.
- Com "misturar categorias" desligado, partes de categorias diferentes dão `mixed_categories_not_allowed`.
- Uma parte repetida conta uma vez por posição.
- **A montagem** lista as partes ("1/2 Calabresa") com a foto de cada uma; sem foto, a inicial no fundo de reserva. Não há desenho em fatias (decisão 182). O `slices` do tamanho só aparece como texto ("6 fatias").

## Esgotado e ativo

- **Ativo:** o inativo some da loja e só volta pela mão do dono.
- **Esgotado:** produto, variação e opção têm `sold_out` e `sold_out_until`. Está esgotado quem tem `sold_out` e prazo nulo ou no futuro, pelo relógio do banco (`now()`). Na loja, o item aparece bloqueado ("Esgotado hoje"). A cotação recusa o produto, a variação e a opção esgotados.
- **Combo:** a opção de combo fica esgotada se a opção, a variação dela ou o produto estiverem esgotados. O esgotado da opção de combo não se grava pela opção: esgota-se a variação.
- **Rota:** `PUT /staff/catalog/availability` com `{ target, id, soldOut }`. Os alvos são `menu_product`, `menu_variant` e `menu_option`. Id que não existe no tenant dá `422` (`product_not_found`, `variant_not_found` ou `option_not_found`). O `version` não muda (decisão 89).
- **Modos** (`GET` e `PUT /staff/catalog/settings`): `next_day` vale até as próximas 05:00 no fuso do restaurante (`tenants.time_zone`); `manual` não tem prazo e vale até alguém reativar. Trocar o modo não mexe em quem já está esgotado.
- **Permissões:** esgotar pede `catalog.toggle_availability` (owner, manager, attendant e kitchen); ler pede `catalog.read`; mudar o modo pede `catalog.manage` (owner e manager). Entregador não tem nenhuma.
- **Fuso da etiqueta:** a hora de "Volta às" usa o fuso fixo `America/Sao_Paulo` ([`availability.ts`](../../apps/admin/src/modules/menu/availability.ts)); o servidor usa o fuso do restaurante. Fica para depois.

## Pedidos antigos

Os itens `pizza` e `product` gravados antes da 013 continuam abrindo no painel pelo retrato (`quote`), e o painel os mostra (decisão 176). O contrato do retrato está em `legacy-quotes.ts`, e o mapper do painel, em [`orders.staff.mapper.ts`](../../apps/api/src/modules/orders/orders.staff.mapper.ts). O pedido novo só aceita `kind: 'item'`: `pizza` ou `product` no corpo dá `400`.

## Testes

| O quê | Onde |
|---|---|
| Cálculo: casos da pizza e do produto, combo, ordem | [`packages/menu-pricing/test`](../../packages/menu-pricing/test/quote.sized.test.ts) |
| Banco: constraints | [`menu.constraints.test.ts`](../../packages/db/__tests__/menu.constraints.test.ts) |
| Admin da API: grades, faixas, categorias, ingredientes, produtos, opções, ligações, foto, trava e isolamento | [`modules/menu/__tests__`](../../apps/api/src/modules/menu/__tests__/menu.grids.test.ts) |
| Modelo de pizzaria | [`menu.starter.test.ts`](../../apps/api/src/modules/menu/__tests__/menu.starter.test.ts) |
| Leitura e cotação públicas | [`menu.public.test.ts`](../../apps/api/src/modules/menu/__tests__/menu.public.test.ts) |
| Esgotado | [`catalog-availability.menu.test.ts`](../../apps/api/src/modules/catalog-availability/__tests__/catalog-availability.menu.test.ts) |
| Pedido com item novo e pedido antigo | [`orders.menu-items.test.ts`](../../apps/api/src/modules/orders/__tests__/orders.menu-items.test.ts) |
| Admin: lista, formulário, Configuração, adicionais | [`menu-product-list`](../../apps/admin/src/__tests__/menu-product-list.test.ts), [`menu-product-form`](../../apps/admin/src/__tests__/menu-product-form.test.ts), [`product-form-page`](../../apps/admin/src/__tests__/product-form-page.test.ts) (cadastro da 015: criar sem abrir seção, criar e cadastrar outro, seção aberta por erro, foto ao criar), [`menu`](../../apps/admin/src/__tests__/menu.test.ts) (menu e cabeçalho da 009d), [`menu-config`](../../apps/admin/src/__tests__/menu-config.test.ts) e [`menu-options`](../../apps/admin/src/__tests__/menu-options.test.ts) |
| Loja: regras, carrinho e Adicionar | [`packages/store-core/test`](../../packages/store-core/test/menu-builder.test.ts) |
| Loja: telas | [`apps/loja/src/__tests__`](../../apps/loja/src/__tests__/StorePage.products.test.ts) |
| Ponta a ponta | [`roteiro.spec.ts`](../../e2e/tests/roteiro.spec.ts), [`cardapio-produtos.spec.ts`](../../e2e/tests/cardapio-produtos.spec.ts) e [`disponibilidade.spec.ts`](../../e2e/tests/disponibilidade.spec.ts) |

## Fora

Veja a [seção 12 da spec](../specs/013-cardapio-unificado.md#12-fora-do-escopo): "sem cebola", venda por peso, pizza dentro do combo, ordem manual de produtos, modelos de outros segmentos, cardápio por unidade e importação de outra plataforma.
