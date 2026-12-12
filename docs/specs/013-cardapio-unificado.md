# Spec 013 — Cardápio unificado

> Épico: Cardápio · Versão: 1 (10/12/2026) · Status: **aprovada** (PR #168, 10/12/2026; decisões 162 a 177)
> Gabarito: Spec 000 (Unidades), 001, 004 e 008. Tudo que esta spec não diz segue a 000.
> Roteiro: [`ROADMAP.md`](../ROADMAP.md), Marco 2, item 7b. Estudo: [`013/estudo.md`](013/estudo.md).
> Tarefas em [`013/README.md`](013/README.md).

## 1. Objetivo

Um cardápio só para qualquer restaurante de delivery. Pizza, lanche, pastel, açaí, bebida e combo são **produtos**. O dono cadastra o que vende na ordem em que pensa: o produto primeiro, e o que faltar (categoria, ingrediente) no próprio formulário. Tamanhos, faixas e adicionais viram configuração, fora da tela principal.

Substitui os dois motores de hoje, o da pizza (spec 001) e o de produtos (spec 004). Entra antes do deploy de stage, enquanto não há dado real para migrar.

## 2. Como funciona

1. **Cardápio vazio:** o admin oferece "Novo produto" e "Começar com o modelo de pizzaria". O modelo cria a grade Pizza (Broto, Média, Grande), as categorias Salgadas e Doces, o grupo Borda e uma lista de ingredientes comuns. Tudo pode ser editado ou desativado depois (decisão 178).
2. **Novo produto:** o dono preenche nome, categoria, ingredientes (escolhe ou cria no campo), descrição (sugerida a partir dos ingredientes), foto e preço.
3. **Preço:** depende da categoria.
   - Com grade de tamanhos: escolhe uma faixa, ou digita um preço para cada tamanho.
   - Sem grade: um preço, ou variações ("350 ml", "2 L"), cada uma com preço.
4. **Adicionais:** grupos de opções ligados à categoria (valem para todos os produtos dela) ou ao produto.
5. **Combo:** um produto sem grade com um grupo cujas opções são produtos ("Escolha a bebida": Coca 350 ml, Guaraná 350 ml).
6. **Na loja:** o cardápio segue as categorias, na ordem do admin, com os destaques primeiro dentro de cada uma. Um produto de grade com divisão abre o montador ("Escolha até 2 sabores"). Os outros abrem a página do produto.
7. **Pedido:** o servidor recalcula tudo com a mesma função da loja e grava o retrato do item (decisão 14).

## 3. Decisões

### 3.1 Já valendo

| # | Decisão |
|---|---|
| 14 | O servidor recalcula tudo antes de gravar; o pedido guarda um retrato |
| 58, 87 | O preço é uma função pura, usada pela API e pela loja |
| 59 | `422` para regra de negócio, com código em `snake_case` |
| 60 | A cotação pública não grava e não passa pelo `originGuard` |
| 61 | O catálogo é do tenant; item não é apagado, só desativado |
| 63 | Cor opcional por sabor, usada no desenho; vira cor do produto |
| 88, 89 | Esgotado separado do `active`, com o modo `next_day` ou `manual`; permissão `catalog.toggle_availability` |
| 90 | Destaque manual |
| 162 a 168 | Do estudo: tudo é produto; combo; ingredientes só cadastro; categorias do dono; preço próprio ou faixa; produtos por destaque e nome; sem venda por peso |
| 169 | **Grade de tamanhos** acima da categoria (aprovada em 10/12/2026). A categoria aponta para uma grade ou nenhuma. Produtos de categorias com a mesma grade podem dividir a mesma pizza |

### 3.2 Aprovadas com esta spec (10/12/2026)

| # | Decisão | Por quê | Alternativa descartada |
|---|---|---|---|
| 170 | O cardápio novo se chama **`menu`** no código: módulo `menu` na API, tabelas `menu_*`, pacote `packages/menu-pricing` e `contracts/src/menu.ts` | O novo convive com o antigo até a troca da loja, e `products`, `price_tiers`, `option_groups` e `/staff/catalog` já existem | `catalog`: colide com tabelas e rotas de hoje |
| 171 | **Ordem manual** em categorias, tamanhos, faixas, grupos, opções e variações. Produtos seguem a 167 | Em ordem alfabética, Bebidas viria antes de Pizzas e Gigante antes de Média | Tudo em ordem alfabética |
| 172 | **Grupo de opções** ligado a categorias e a produtos. O grupo **de uma grade** tem preço por tamanho e pode permitir a escolha por parte. O grupo sem grade tem preço único | A borda vale para todas as pizzas sem ligar uma a uma, e custa mais na Grande. Muda a 86 (preço único) para os grupos de grade | Grupo global, como na pizza de hoje: não serve a quem tem duas grades |
| 173 | **Combo:** a opção aponta para uma variação de produto sem grade, com um acréscimo (0 = incluso). O combo fica numa categoria sem grade. Sem pizza dentro do combo e sem combo dentro de combo | Cobre "lanche + bebida" sem montador dentro de montador | Pizza no combo: o montador dentro de outra escolha, muito maior |
| 174 | **Modelo de pizzaria:** um botão no cardápio vazio cria a grade, as categorias Salgadas e Doces, o grupo Borda e os ingredientes comuns. Nada fica preso: tudo é cadastro comum | Realiza a 165 sem guardar o tipo de negócio no tenant | Criar na criação do restaurante: toda hamburgueria nasceria com Salgadas e Doces |
| 175 | O catálogo público entrega o **preço efetivo** de cada produto por tamanho. A faixa existe só no admin | A loja não precisa saber de faixa, e o cálculo fica igual para preço próprio e faixa | Mandar faixas e resolver na loja |
| 176 | O item do pedido ganha o **`kind = 'item'`**. Os itens `pizza` e `product` gravados antes continuam legíveis pelo retrato e deixam de ser aceitos na troca da loja. O carrinho passa a `ff.cart.v3` (a v2 já era da decisão 102), e o v1 e o v2 salvos são descartados | Pedido antigo não muda (decisão 14), e não há cliente real com carrinho salvo. Muda a 91 | Apagar os pedidos antigos: dado gravado não se apaga |
| 177 | A 013 vem **antes do deploy de stage** (item 8 do Marco 2) | Sem dado real, a troca não migra nada | Depois do stage: migração de dados em toda tabela trocada |

## 4. Regras

### 4.1 Grade, tamanho e faixa

- A **grade** tem nome ("Pizza"), o nome da parte no singular e no plural ("sabor", "sabores"), a regra da divisão (`highest` ou `average`), a cobrança da opção por parte (`full` ou `proportional`) e "misturar categorias" (padrão sim). São os campos do `pizza_settings` de hoje, agora por grade.
- O **tamanho** tem rótulo, diâmetro e fatias opcionais, e o máximo de partes, de 1 a 4. Com 1, a grade não tem divisão naquele tamanho. O tamanho nasce inativo.
- A **faixa** pertence a uma grade e tem um preço por tamanho.
- **Preços completos** (regra 6.3 da 001, estendida): todo tamanho ativo tem preço em toda faixa, em todo produto com preço próprio da grade e em toda opção de grupo da grade. A API recusa com `422 prices_incomplete` e lista as pendências, como hoje.

### 4.2 Categoria

- Nome, ordem, ativa e a grade (opcional).
- A grade só muda enquanto a categoria não tem produto, porque os preços dependem dela (`422 category_has_products`).

### 4.3 Produto

- Campos: nome (1 a 60), descrição (até 300), foto, cor (só usada no desenho da divisão), categoria, ingredientes, destaque, ativo e esgotado.
- **Em categoria com grade:** uma faixa da mesma grade **ou** um preço por tamanho ativo. Não tem variação.
- **Em categoria sem grade:** 1 a 10 variações, com rótulo e preço. Com uma variação ativa só, o rótulo não aparece na loja (como hoje, 004).
- **Trocar de categoria:** permitido entre categorias com a mesma grade, ou entre categorias sem grade. Fora disso, `422 category_grid_mismatch`.
- **Ordem na loja e no admin:** os destaques primeiro, e dentro de cada grupo pelo nome, com a comparação do pt-BR (`Intl.Collator('pt-BR')`).

### 4.4 Ingrediente

- Cadastro do tenant: só o nome (1 a 40), único sem diferença de maiúscula e acento.
- No produto, uma lista ordenada de ingredientes. Criar no campo é um `POST` de ingrediente seguido da seleção.
- A loja mostra a descrição. Os ingredientes vão no catálogo público só como lista de nomes, para a busca e para o futuro.
- Apagar um ingrediente em uso tira ele dos produtos. A descrição já salva não muda.

### 4.5 Grupo de opções e combo

- **Grupo:** nome, mínimo, máximo, grade (opcional), escolha por parte (só com grade), ordem e ativo.
- **Opção de grupo com grade:** nome e um preço por tamanho.
- **Opção de grupo sem grade:** nome e preço, **ou** uma variação de produto sem grade com acréscimo (combo).
- **Ligação:** um grupo de grade só se liga a categorias e produtos daquela grade. Um grupo com opção de produto só se liga a produtos sem grade.
- **Grupos de um item:**
  - item com variação: os grupos do produto e os da categoria dele;
  - item com tamanho: os grupos de cada parte e das categorias delas, sem repetir;
  - a ordem segue a ligação, primeiro os da categoria.
- **Mínimo atendível:** a 004 já recusa o grupo que a loja não consegue atender (`option_group_unsatisfiable`). A regra continua.
- **Esgotado no combo:** a opção que aponta para um produto ou variação esgotados aparece esgotada.

### 4.6 Cálculo (`quoteItem`)

Entrada (`MenuItemInput`), em duas formas:

```
{ kind: 'sized',   sizeId, parts: [{ position, productId }], options: [{ itemId, parts?: number[] }], quantity, notes? }
{ kind: 'variant', productId, variantId,                      options: [{ itemId }],                   quantity, notes? }
```

**Forma `sized`**, na ordem, e o primeiro erro vence:
1. O tamanho existe (`size_not_found`).
2. Há pelo menos uma parte (`no_parts`), e não mais que o máximo do tamanho (`too_many_parts`).
3. As posições são exatamente 0..k−1 (`invalid_part_positions`).
4. Toda parte existe (`product_not_found`), é de uma categoria da grade do tamanho (`grid_mismatch`) e não está esgotada (`product_sold_out`), nessa ordem.
5. Se a grade não mistura categorias, todas as partes são da mesma categoria (`mixed_categories_not_allowed`).
6. Toda parte tem preço no tamanho (`price_not_configured`).
7. Para as opções valem os passos 8 a 13 da 001 (5.2): opção existe, sem repetição, não esgotada, partes válidas, escolha por parte só em grupo que permite, preço no tamanho, mínimo e máximo por grupo. Os grupos são os do item (4.5), e os nomes dos códigos trocam `fraction` por `part`.
8. Base: o maior preço ou a média das partes, com o meio arredondado para cima (`divHalfUp`). A opção por parte é cobrada cheia ou proporcional.

**Forma `variant`:** os passos da 004 (7.1), mais o combo. A opção de combo cobra o acréscimo, e o produto ou a variação esgotados dão `option_sold_out`.

**Saída (`MenuQuote`):**
- produto ou partes, com o rótulo de cada parte ("1/2 Calabresa");
- tamanho ou variação, com o rótulo;
- opções com o preço já aplicado;
- base, opções, preço unitário e total;
- o resumo ("1/2 Calabresa · 1/2 Margherita", "Combo X-Burger + Coca 350 ml").

O resumo segue os rótulos de hoje (`pizza-pricing/labels.ts`).

## 5. Banco

Uma migration nova, `menu`, cria as tabelas, com RLS por tenant como as outras e chaves compostas `(tenant_id, id)`.

| Tabela | Colunas principais |
|---|---|
| `menu_size_grids` | nome, `part_label`, `part_label_plural`, `pricing_rule`, `fraction_option_pricing`, `allow_mixed_categories`, `sort` |
| `menu_sizes` | `grid_id`, nome, `diameter_cm`, `slices`, `max_parts` (1 a 4), `sort`, `active` (nasce falso) |
| `menu_tiers` / `menu_tier_prices` | faixa da grade / preço por tamanho |
| `menu_categories` | nome, `grid_id` (nulo), `sort`, `active` |
| `menu_products` | `category_id`, nome, descrição, `color`, `photo_key`, `tier_id` (nulo), `featured`, `active`, `sold_out`, `sold_out_until` |
| `menu_product_prices` | preço próprio por tamanho |
| `menu_variants` | `product_id`, nome, `price_cents`, `sort`, `active`, esgotado |
| `menu_ingredients` / `menu_product_ingredients` | nome único por tenant (índice em `lower(unaccent(name))`, ou a normalização da API se o `unaccent` não estiver disponível) / ligação ordenada |
| `menu_option_groups` | nome, `min_select`, `max_select`, `grid_id` (nulo), `allow_per_part`, `sort`, `active` |
| `menu_option_items` | `group_id`, nome (nulo no combo), `price_cents` (nulo em grupo de grade), `variant_id` (nulo), `sort`, `active`, esgotado |
| `menu_option_item_prices` | preço da opção por tamanho |
| `menu_option_group_links` | `group_id` e `category_id` **ou** `product_id`, `sort` |

**Checks que o banco segura:**
- A faixa e o tamanho de um preço são da mesma grade: chave estrangeira composta com `grid_id`.
- A opção tem nome ou variação, nunca os dois e nunca nenhum.
- A ligação aponta para uma categoria ou para um produto, nunca os dois.
- Mínimo ≤ máximo; esgotado com prazo só se `sold_out` (como na 004).

**Regras da API, com a trava por tenant (como o `lockCatalog`):** preços completos, ligação de grupo compatível com a grade, preço próprio ou faixa, e mínimo atendível.

**O que a migration também muda:**
- `order_items.kind` aceita `'item'`.
- O `order_items_size_check` passa a valer só para `kind = 'pizza'`.
- O `catalog_settings` (modo do esgotado) continua e vale para o cardápio novo.

**Tabelas antigas:** ficam até a tarefa `cardapio/remover-antigos-api`, que as apaga numa migration própria.

## 6. Contratos

Em `packages/contracts/src/menu.ts`:
- **Loja:** `PublicMenu` (grades com tamanhos, categorias com produtos, grupos com opções), `MenuItemInput`, `MenuQuote` e `MENU_ERROR_CODES`. No `PublicMenu`, o produto de grade traz `prices` (efetivos, decisão 175) e o sem grade traz `variants`. Os dois trazem `optionGroupIds`.
- **Admin:** `StaffMenu` e as entradas de criar, editar, reordenar e ligar.

O `OrderItemInput` ganha o ramo `{ kind: 'item', input: MenuItemInput }`.

## 7. API

Módulo `menu`, com as mesmas permissões de hoje:
- leitura: `catalog.read`;
- gravação: `catalog.manage`;
- esgotado: `catalog.toggle_availability`.

| Rota | O que faz |
|---|---|
| `GET /public/stores/by-host/:host/menu` | `PublicMenu`, só o visível, com o esgotado efetivo |
| `POST /public/stores/by-host/:host/menu/quote` | `quoteItem`, sem gravar (decisão 60) |
| `GET /staff/menu` | `StaffMenu` completo, inativos inclusive |
| `POST`/`PATCH` em `/staff/menu/grids`, `/sizes`, `/tiers`, `/categories`, `/products`, `/variants`, `/ingredients`, `/option-groups`, `/option-items` | Cadastro, com `version` (moldes da 001 e 004) |
| `DELETE /staff/menu/ingredients/:id` | Apaga o ingrediente e tira dos produtos |
| `PUT /staff/menu/.../order` | Reordenar (171) |
| `PUT /staff/menu/products/:id/ingredients` e `/option-groups`; `PUT /staff/menu/categories/:id/option-groups` | Ligações |
| `POST /staff/menu/products/:id/photo` | Foto, como a da 007 |
| `POST /staff/menu/starter/pizzeria` | Modelo de pizzaria (174). Recusa com `409 menu_not_empty` se já houver grade ou categoria |

**Outras mudanças na API:**
- O `catalog-availability` ganha os alvos `menu_product`, `menu_variant` e `menu_option`. A Disponibilidade hoje lista o cardápio novo.
- O `placeOrder` aceita o `kind: 'item'`, cotado pelo `quoteItem`.

## 8. Admin

**Menu lateral:** Cardápio › **Produtos** e **Configuração** (a Disponibilidade hoje saiu: decisão 183, spec 016). Muda a 160: Pizzas sai, e Produtos passa a ser o cardápio inteiro.

**Produtos** (`/cardapio/produtos`):
- Um cartão por categoria, na ordem dela, com a tabela da 158: foto, nome, preço ("R$ 45,00" ou "R$ 39,00 a R$ 59,00"), destaque, ativo e editar.
- Busca pelo nome e "Novo produto" no cabeçalho.
- No cardápio vazio, os dois botões do passo 1 da seção 2.

**Formulário do produto** (`/cardapio/produtos/novo` e `/cardapio/produtos/:id`), uma página com as seções:
- **Dados:** nome, categoria (com "Nova categoria"), descrição com "Sugerir pelos ingredientes", destaque, cor (só em grade com divisão).
- **Ingredientes:** campo de seleção múltipla. Digitar um nome que não existe e Enter cria o ingrediente.
- **Foto.**
- **Preço:** com grade, "Faixa" (seleção) ou "Preço próprio" (uma linha por tamanho); sem grade, a lista de variações (uma linha já aberta).
- **Adicionais:** os grupos herdados da categoria (só leitura, com o link) e os ligados ao produto.

**Configuração** (`/cardapio/configuracao`), com as abas Categorias, Tamanhos (as grades), Faixas, Adicionais e Ingredientes, cada uma com contador (158). Tamanhos, faixas e regras da divisão ficam aqui, fora do caminho do dia a dia.

**Disponibilidade hoje:** a mesma tela, lendo o cardápio novo. *Saiu (decisão 183, spec 016): o esgotado passou para Produtos e para a Configuração.*

## 9. Loja

**Cardápio:** "Destaques" no topo (produtos com destaque, de todas as categorias). Depois as categorias, na ordem do admin, com os produtos na ordem da 4.3.

**Produto de grade com divisão** (algum tamanho com `max_parts > 1`):
- Abre o montador (`/montar?produto=<id>`), com o produto já na primeira parte.
- O montador usa o nome da parte da grade.
- O desenho em fatias só aparece quando o tamanho tem `slices`.

**Produto de grade sem divisão:** abre a página do produto, com a escolha do tamanho no lugar da variação.

**Produto sem grade e combo:** abrem a página do produto. A opção de combo mostra o nome do produto e da variação ("Coca-Cola 350 ml") e o acréscimo, quando há.

**Carrinho:** `ff.cart.v3` (decisão 176), com o `MenuItemInput` e o retrato da cotação.

## 10. Seed

O `dev-seed` passa a criar, para o Forno Alto, o cardápio novo:
- grade Pizza;
- Salgadas (6 sabores) e Doces (2), metade com faixa e metade com preço próprio;
- Borda;
- Bebidas com variações;
- Sobremesas;
- um Combo com "Escolha a bebida".

Na transição, o seed antigo continua, para a loja de hoje seguir de pé até a troca.

## 11. Critérios de aceite

| # | Critério |
|---|---|
| C1 | Os casos de teste do `quotePizza` e do `quoteProduct` de hoje, traduzidos para o `quoteItem`, dão os mesmos valores |
| C2 | Meio a meio entre um produto de Salgadas (faixa) e um de Doces (preço próprio), na mesma grade: preço pela regra da grade. Com "misturar categorias" desligado: `mixed_categories_not_allowed` |
| C3 | Ativar um tamanho sem preço em algum produto, faixa ou opção da grade dá `422 prices_incomplete` com a lista |
| C4 | Um grupo de grade não se liga a produto sem grade, e um grupo com opção de produto não se liga a produto de grade |
| C5 | Combo: escolher Coca 350 ml cobra o acréscimo; esgotar a Coca deixa a opção esgotada na loja e a cotação recusa |
| C6 | Na loja e no admin, os produtos aparecem com os destaques primeiro e depois por nome, com acento e maiúscula ordenados como no pt-BR |
| C7 | Criar um ingrediente pelo formulário do produto, sem sair da tela; apagar um ingrediente em uso tira ele do produto |
| C8 | O modelo de pizzaria monta um cardápio que a loja já vende, depois de o dono pôr preço; com o cardápio não vazio, `409 menu_not_empty` |
| C9 | Um pedido com pizza meio a meio, um lanche e um combo é gravado, e o painel mostra os três; pedidos antigos `pizza` e `product` continuam abrindo no painel |
| C10 | Depois da `cardapio/remover-antigos-telas` e da `cardapio/remover-antigos-api`, não sobra tabela, rota, pacote nem tela do catálogo antigo, e o depcruise passa |
| C11 | Telas do admin e da loja conferidas por captura em 1440 e 390 px |
| C12 | O e2e do roteiro completo passa com o cardápio novo |

## 12. Fora do escopo

- "Sem cebola" (tirar ingrediente) e esgotar por ingrediente (164).
- Venda por peso (168).
- Pizza dentro do combo e combo dentro de combo (173).
- Ordem manual de produtos (167).
- Modelos para outros segmentos (hamburgueria, açaí); o de pizzaria é o único desta spec.
- Cardápio por unidade (61).
- Importar cardápio de outra plataforma.

## 13. Em aberto

- **Lista de ingredientes comuns** do modelo de pizzaria: a tarefa `cardapio/api-admin` propõe a lista (cerca de 30), e o usuário aprova no PR.
- **`unaccent`:** a extensão precisa estar disponível no Neon. Se não estiver, a unicidade usa uma coluna normalizada pela API.
