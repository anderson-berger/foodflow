# Spec 013 — Catálogo unificado · estudo

> Sessão de estudo (decisão 98), 10/12/2026. É a entrada da spec 013, não a spec.
> Conferido contra a `main` em `c51338e`. Decisões tomadas: 162 a 168 (seção 6). As propostas A a P (seção 5) são confirmadas na spec.

## 1. De onde vem

- **A plataforma é de delivery de comida, não só de pizzaria.** O admin trata a pizza como o centro do cardápio e os outros produtos como extra. Para uma hamburgueria, isso não faz sentido.
- **O cadastro está na ordem do banco, não na do dono.** Para criar um sabor, é preciso antes ter tamanho ativo e faixa. O dono pensa "quero vender Calabresa".
- **Tamanhos, faixas, bordas e regras são configuração.** Eles aparecem no mesmo nível dos sabores, que são o que o dono cadastra e vende.
- **Conversa de 10/12/2026 com o usuário:**
  - tudo vira produto;
  - o combo é um produto que contém outros produtos;
  - os ingredientes são um cadastro à parte;
  - as categorias são cadastradas pelo dono;
  - o preço é próprio ou vem de uma faixa;
  - os produtos ficam em ordem alfabética, com os destaques primeiro.

## 2. O modelo

Os 8 tipos usados para testar o modelo:

| Tipo | Tamanho | Divide em partes | Ingredientes | Opções | Faixa ajuda |
|---|---|---|---|---|---|
| Pizza | sim | sim (meio a meio) | sim | borda, extras | sim |
| Hambúrguer | não | não | sim | bacon extra, ponto da carne | pouco |
| Pastel | às vezes | não | sim | pouco | sim (simples e especial) |
| Açaí | sim (300/500/700 ml) | não | não | complementos | não |
| Marmita | sim (P/M/G) | não | sim | proteína, acompanhamentos | não |
| Japonês | peças (8/16/30) | não | sim | molho, extras | pouco |
| Bebida | volume, diferente por produto | não | não | não | não |
| Combo | não | não | não | "escolha a bebida" | não |

**O que o modelo mostra:** a pizza não é um tipo à parte. Ela é um produto com tamanhos que podem ser divididos em partes.

O catálogo é parecido com o de um mercado: produtos em categorias, com variações e preço. Há três diferenças:
1. O produto é **montado** pelo cliente (opções, divisão, combo).
2. **Não há estoque**: o produto está à venda ou esgotado hoje.
3. A variação é **um rótulo com preço** ("Grande", "2 L", "batata 300 g"). Não há venda por peso (decisão 168).

### 2.1 Os tamanhos não ficam na categoria

Na conversa, a proposta era pôr os tamanhos na categoria. O levantamento mostrou um problema: com as categorias "Pizzas salgadas" e "Pizzas doces" (decisão 165), cada uma teria os próprios tamanhos, e o meio a meio entre salgada e doce deixaria de existir. Hoje o `allow_mixed_categories` permite essa mistura.

Por isso entra uma peça acima da categoria: a **grade de tamanhos**. Exemplos:
- "Pizza": Broto, Média, Grande, com até 1, 2 e 3 partes;
- "Açaí": 300, 500 e 700 ml, sem divisão.

A categoria aponta para uma grade, ou para nenhuma. Produtos de categorias diferentes com a mesma grade podem dividir a mesma pizza. A grade é cadastrada uma vez, como hoje os tamanhos.

### 2.2 Glossário proposto

| Termo | O que é |
|---|---|
| **Produto** | Tudo o que se vende: Calabresa, X-Burger, Coca-Cola, Combo X-Burger |
| **Categoria** | Seção do cardápio, cadastrada pelo dono, com ordem manual |
| **Grade de tamanhos** | Lista ordenada de tamanhos compartilhada por categorias. Diz quantas partes cabem em cada tamanho e como a divisão é cobrada |
| **Tamanho** | Item de uma grade: rótulo, detalhe opcional (diâmetro, fatias) e o máximo de partes |
| **Variação** | Preço próprio de um produto de categoria sem grade: "350 ml", "2 L", "300 g". Com uma só, o produto tem preço único |
| **Parte** | Cada produto escolhido numa divisão. Na loja, a grade dá o nome: "sabor" na pizza |
| **Faixa** | Tabela de preço por tamanho de uma grade, opcional, para reaproveitar o preço |
| **Ingrediente** | Cadastro do tenant, selecionado no produto |
| **Grupo de opções** | Escolha do cliente, com mínimo e máximo: Borda, Ponto da carne, "Escolha a bebida" |
| **Opção** | Item de um grupo, com preço; ou outro produto, no combo |
| **Combo** | Produto cujos grupos oferecem produtos |

## 3. O que existe hoje

São **dois motores**, separados pela decisão 85, que está como Travada:

| Peça | Pizza (spec 001) | Produtos (spec 004) |
|---|---|---|
| Tabelas | `pizza_sizes`, `price_tiers`, `price_tier_prices`, `pizza_flavors`, `option_groups`, `option_items`, `option_item_prices`, `pizza_settings` | `product_categories`, `products`, `product_variants`, `product_option_groups`, `product_option_items`, `product_option_group_links`, `catalog_settings` |
| Categoria | Fixa no sabor: `savory` ou `sweet` | Cadastrada |
| Preço | Sempre por faixa e tamanho | Por variação (1 a 10) |
| Opções | Grupos globais, valem para toda pizza; preço por tamanho; escolha por fração | Grupos ligados a produtos; preço único (decisão 86) |
| Regras | `pizza_settings`: maior ou média, opção cheia ou proporcional, misturar categorias | — |
| Cálculo | `packages/pizza-pricing` (`quotePizza`, 13 passos, spec 001, 5.2) | `packages/product-pricing` (`quoteProduct`) |
| API | módulo `pizza-catalog` (~1.840 linhas) | módulo `product-catalog` (~1.920 linhas) |
| Admin | `modules/pizza-catalog` (~2.620 linhas) | `modules/product-catalog` (~1.690 linhas) |
| Loja | `modules/pizza-builder` (~1.600) e `store-core/pizza-builder` | `modules/products` e `store-core/product` |
| Pedido | `order_items.kind = 'pizza'`, `size_name` obrigatório | `order_items.kind = 'product'` |
| Carrinho | `ff.cart.v1`, `kind: 'pizza'` (decisão 91) | `ff.cart.v1`, `kind: 'product'` |

**Outros módulos que dependem dos dois motores:**
- `catalog-availability`: os alvos `pizza_flavor` e `pizza_option`;
- `appearance`: a foto do sabor e a do produto;
- `orders.staff.mapper`: as frações no painel;
- `cli/dev-seed`;
- os e2e `montador`, `produtos`, `carrinho`, `roteiro`, `cupons` e `aparencia`.

**O que já serve:**
- produto com variações, destaque, esgotado e foto;
- grupos de opções compartilhados entre produtos;
- o cálculo puro, que a API e a loja usam (decisões 58 e 87);
- o retrato do item no pedido (`input` e `quote` em jsonb);
- o montador da loja, com o desenho por partes.

**O que falta:**
- ingredientes;
- combo;
- categoria cadastrável para a pizza;
- preço próprio da pizza sem faixa;
- grupo de opções ligado à categoria;
- opção com preço por tamanho fora da pizza.

## 4. O que muda, por camada

| Camada | Mudança |
|---|---|
| Banco | Tabelas novas de um catálogo só (proposta N). As 15 tabelas atuais saem depois da troca |
| Cálculo | Um pacote, `catalog-pricing`, com `quoteItem`. Os 13 passos da pizza viram o caso "grade com divisão", e os casos de teste atuais passam a servir de referência |
| API | Um módulo `catalog` no lugar de `pizza-catalog` e `product-catalog`. O `catalog-availability` passa a ter os alvos `product`, `variant` e `option` |
| Pedido | O item perde o `kind`. O `size_name` vira o rótulo do tamanho ou da variação, em todo item. `input` e `quote` mudam de forma |
| Carrinho | `ff.cart.v2`. O carrinho v1 salvo é descartado: não há cliente real |
| Admin | Cardápio por categoria, formulário único do produto e cadastros de configuração (proposta O) |
| Loja | Cardápio por categoria. O produto de grade com divisão abre o montador, e os outros abrem a página do produto |
| Seed e e2e | Reescritos |

**Por que fazer agora:** stage e prod ainda não subiram, e não há dado real em lugar nenhum. A troca não precisa migrar dados, só o seed. Depois que o piloto operar, cada tabela trocada exige migração de dados e de pedidos já gravados.

## 5. Propostas (A a P)

| # | Tema | Proposta |
|---|---|---|
| A | Produto | Uma tabela `products` para tudo. Campos: nome, descrição, foto, cor opcional (só no desenho da divisão, decisão 63), categoria, destaque, ativo e esgotado |
| B | Grade | `size_grids` e `sizes`. A grade tem nome, nome da parte ("sabor"), regra da divisão (maior ou média), cobrança da opção por parte (cheia ou proporcional) e misturar categorias (sim ou não). O tamanho tem rótulo, diâmetro e fatias opcionais, máximo de partes (1 = sem divisão), ordem e ativo. Substitui `pizza_settings` e `pizza_sizes` |
| C | Categoria | `categories`: nome, ordem manual, ativa e grade opcional. Trocar a grade de uma categoria com produtos exige refazer os preços, e a API bloqueia |
| D | Preço | Com grade: uma faixa **ou** um preço próprio por tamanho ativo, e a regra "preços completos" da 001 (6.3) continua. Sem grade: 1 a 10 variações, cada uma com preço; com uma só, o rótulo não aparece |
| E | Faixa | Pertence a uma grade, com um preço por tamanho. É opcional: quem não usa nunca vê a palavra |
| F | Ingrediente | `ingredients` do tenant e `product_ingredients`. Selecionado no produto, ou criado no próprio campo. A descrição é sugerida a partir dos ingredientes, e o dono edita. A lista inicial de ingredientes comuns fica para a spec |
| G | Opções | Um modelo de grupo: mínimo, máximo e escolha por parte (só em grade com divisão). O grupo se liga a categorias (vale para todos os produtos dela) e a produtos. Se o grupo é de uma grade, a opção tem preço por tamanho; se não, preço único |
| H | Combo | Uma opção pode apontar para a variação de um produto sem grade ("Coca 350 ml"), com um acréscimo (0 = incluso). O preço do combo é o da variação dele mais os acréscimos. Combo dentro de combo não existe |
| I | Ordem | Ordem manual em categorias, tamanhos, grupos e opções. Os produtos aparecem com os destaques primeiro e depois em ordem alfabética, sem campo de ordem |
| J | Cálculo | `packages/catalog-pricing`, função pura `quoteItem(catalog, input)`, erro de regra como retorno (decisões 58 e 59). Os códigos de erro atuais são mantidos onde o sentido não muda |
| K | Pedido | `order_items`: sai o `kind` e o check do `size_name`; o `size_name` vira `variant_label`. A cotação gravada guarda produto, tamanho ou variação, partes, opções e preços (decisão 14) |
| L | Esgotado | Produto, variação e opção, com o modo `next_day` ou `manual` (decisão 88). Esgotar o produto tira ele também das divisões e dos combos |
| M | API | Módulo `catalog`: leitura pública única, cotação pública única (decisão 60) e o CRUD do admin. Uma trava por tenant, como o `lockCatalog`, em toda gravação de preço |
| N | Migração | Uma migration nova cria as tabelas, e as antigas convivem com elas até a troca da loja. Outra migration, no fim, apaga as antigas. Só o seed é migrado |
| O | Admin | Cardápio › **Produtos**: lista por categoria, com busca e o formulário do produto. **Disponibilidade hoje**: igual a hoje. **Configuração**: Categorias, Tamanhos, Faixas, Adicionais e Ingredientes. Substitui a 160 no que toca Pizzas e Produtos |
| P | Loja | Cardápio pelas categorias, na ordem do admin. O produto de grade com divisão abre o montador, que passa a usar o nome da parte da grade. O desenho em fatias aparece só quando o tamanho tem fatias |

## 6. Decidido no estudo

| # | Decisão |
|---|---|
| 162 | Tudo é produto: pizza, hambúrguer, bebida e combo usam o mesmo catálogo, e "sabor" deixa de ser uma entidade. Substitui a 85 e muda as specs 001 e 004 onde conflitam |
| 163 | O combo é um produto cujas escolhas oferecem outros produtos |
| 164 | Ingredientes são um cadastro do tenant, só selecionados no produto. Nesta spec, é só cadastro e seleção: esgotar por ingrediente e "sem cebola" ficam fora |
| 165 | Categorias são cadastradas pelo dono. A pizzaria começa com "Salgadas" e "Doces" pré-cadastradas, que ela pode apagar |
| 166 | Todo produto tem preço próprio ou entra numa faixa. A faixa é opcional |
| 167 | Os produtos aparecem com os destaques primeiro e depois em ordem alfabética, sem ordem manual |
| 168 | Não há venda por peso. Uma porção de peso fixo ("batata 300 g") é uma variação com rótulo e preço |

### 6.1 Pontos para a spec

- **Grade de tamanhos (2.1):** a peça nova acima da categoria precisa ser confirmada, e o nome também ("grade", "tabela de tamanhos" ou só "tamanhos").
- **Ordem manual (I):** a 167 vale para produtos. Categorias, tamanhos e opções precisam de ordem própria: "Bebidas, Pizzas" em ordem alfabética, ou "Broto, Gigante, Grande, Média".
- **Combo (H):** se a opção do combo pode ser um produto de grade, como "uma pizza grande à escolha" com o montador dentro do combo. A proposta deixa isso fora.
- **Lista inicial de ingredientes (F):** quem cria e quando (na criação do restaurante pela plataforma, ou no seed do tipo de loja).
- **Quando entra:** a proposta é antes do deploy de stage (item 8 do Marco 2), para trocar o catálogo sem dado real.

## 7. Riscos

- **Dinheiro:** o cálculo é reescrito. Os casos de teste do `quotePizza` e do `quoteProduct` passam a ser casos de referência do `quoteItem`, com os mesmos valores esperados.
- **Tamanho:** a troca mexe em ~11 mil linhas, mais os testes, em quatro apps. Cada tarefa precisa deixar a `main` verde, por isso o antigo e o novo convivem até a troca da loja (N).
- **Escopo:** ingredientes puxam "sem cebola" e esgotar por ingrediente, e combo puxa pizza no combo. A 164 e a proposta H seguram isso.
- **e2e:** seis arquivos usam o cardápio. A tarefa que troca a loja reescreve todos, e o roteiro completo roda antes do push.
- **Decisões travadas:** a 162 substitui a 85, e as propostas mudam a 86 (preço da opção por tamanho), a 91 (carrinho) e a 160 (menu). A spec lista cada uma.

## 8. Divisão sugerida

| Ordem | Tarefa | Módulo | Depende de |
|---|---|---|---|
| 1 | `catalogo/contratos-calculo`: contratos e `catalog-pricing`, com os casos de referência | catálogo | — |
| 2 | `catalogo/migration`: tabelas novas, ao lado das antigas, e seed | catálogo | 1 |
| 3 | `catalogo/api-admin`: CRUD de categorias, grades, faixas, ingredientes, grupos e produtos, com a trava | catálogo | 2 |
| 4 | `catalogo/api-publica`: leitura e cotação públicas; o pedido aceita o item novo além dos antigos | catálogo, pedidos | 2 |
| 5 | `admin/configuracao-cardapio`: Categorias, Tamanhos, Faixas, Adicionais e Ingredientes | admin | 3 |
| 6 | `admin/produtos`: lista por categoria e formulário único | admin | 3, 5 |
| 7 | `loja/catalogo-unificado`: cardápio, página do produto, montador, carrinho v2 e e2e | loja | 4 |
| 8 | `catalogo/disponibilidade`: Disponibilidade hoje e esgotado nos alvos novos | catálogo, admin | 3, 7 |
| 9 | `catalogo/remover-antigos`: apaga os motores, as tabelas e as rotas antigas | todos | 6, 7, 8 |
| 10 | `catalogo/aceite`: roteiro de ponta a ponta com os 8 tipos da seção 2 | — | todas |

As trilhas 3→5→6 e 4→7 podem correr em paralelo depois da 2.

## 9. Pendências

- A spec 013 é escrita a partir deste estudo, depois da aprovação dele.
- A 011 (clientes e relatórios) usa os itens do pedido em "mais vendidos". Com o catálogo unificado, ela lê um formato só.
