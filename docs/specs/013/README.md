# Spec 013 — tarefas

Fonte da verdade: [`../013-cardapio-unificado.md`](../013-cardapio-unificado.md). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md). Estudo: [`estudo.md`](estudo.md).

Regra para quem executa: uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções da spec que ela cita. Se precisar inventar estrutura, pare e pergunte. Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Com migration, rode também `npm run lint:sql`. Nas tarefas que pedem, rode `npm run e2e`.

**Os arquivos das tarefas (`<modulo>-<nome>.md`)** vão na branch da tarefa anterior (decisão 98). O da primeira, `cardapio/contratos-calculo`, vai no PR da spec.

**Convivência:** até a tarefa 11, o cardápio antigo e o novo existem juntos. A loja lê o antigo até a tarefa 9. Nenhuma tarefa antes da 11 apaga código, tabela ou rota do antigo.

## Plano

| Ordem | Tarefa (ID) | Módulo | Entrega | Depende de | Modelo | Revisão Opus | Critérios |
|---|---|---|---|---|---|---|---|
| 1 | [`cardapio/contratos-calculo`](cardapio-contratos-calculo.md) | cardápio | `contracts/src/menu.ts` (parte da loja), códigos de erro e o pacote `menu-pricing` com `quoteItem` e os casos traduzidos | — | Sonnet | ✔ | C1, 4.6 |
| 2 | [`cardapio/migration`](cardapio-migration.md) | cardápio | Migration `menu` (seção 5), RLS, guardrails, tipos do banco e `order_items.kind = 'item'` | 1 | Sonnet | ✔ | Seção 5 |
| 3 | [`cardapio/api-admin-base`](cardapio-api-admin-base.md) | cardápio | Contratos do admin, módulo `menu`: grades, tamanhos, faixas, categorias e ingredientes, com a trava, os preços completos e o `api-client` | 2 | Sonnet | ✔ | C3, C7 (API) |
| 4 | [`cardapio/api-admin-produtos`](cardapio-api-admin-produtos.md) | cardápio | Produtos, variações, preço próprio ou faixa, ingredientes do produto, foto e as regras de categoria e grade | 3 | Sonnet | ✔ | 4.3, C7 (API) |
| 5 | [`cardapio/api-admin-opcoes`](cardapio-api-admin-opcoes.md) | cardápio | Grupos, opções, preços por tamanho, ligações, combo, mínimo atendível e modelo de pizzaria | 4 | Sonnet | ✔ | C4, C8 (API) |
| 6 | [`cardapio/api-publica`](cardapio-api-publica.md) | cardápio, pedidos | Leitura e cotação públicas, `kind: 'item'` no `placeOrder` e no painel, seed novo | 2 | Sonnet | ✔ | C2, C5 (API), C9 (API) |
| 7a | [`admin/cardapio-configuracao`](admin-cardapio-configuracao.md) | admin | Configuração: Categorias, Tamanhos (grades e regras), Faixas e Ingredientes | 5 | Sonnet | ✔ | Seção 8, C11 |
| 7b | [`admin/cardapio-adicionais`](admin-cardapio-adicionais.md) | admin | A aba Adicionais: grupos, opções com preço por tamanho, combo, e os adicionais de cada categoria | 7a | Sonnet | ✔ | C4 (admin), C11 |
| 8 | [`admin/cardapio-produtos`](admin-cardapio-produtos.md) | admin | Lista por categoria, formulário do produto, cardápio vazio com o modelo e o menu lateral novo | 7a, 7b | Sonnet | ✔ | C6 (admin), C7, C8, C11 |
| 9a | [`loja/cardapio-store-core`](loja-cardapio-store-core.md) | loja | `store-core`: cardápio novo, montadores de tamanho e de variação, adicionar ao carrinho, carrinho `ff.cart.v3` e checkout com `kind: 'item'`; as telas não mudam | 6 | Sonnet | ✔ | C5, C6 e C9 (`store-core`) |
| 9b | [`loja/cardapio-telas`](loja-cardapio-telas.md) | loja | As telas da loja no cardápio novo: cardápio, página do produto, montador e combo; e2e reescritos | 9a | Sonnet | ✔ | C5, C6 (loja), C9, C11, C12 |
| 10 | [`cardapio/disponibilidade`](cardapio-disponibilidade.md) | cardápio, admin | Alvos novos do esgotado e a Disponibilidade hoje lendo o cardápio novo | 5, 9b | Sonnet | | Seção 7 |
| 11a | [`cardapio/remover-antigos-telas`](cardapio-remover-antigos-telas.md) | admin, loja | Apaga o cardápio antigo do admin, da loja, do `store-core` e do `api-client`; move as peças que o novo usa; tira o filtro repetido de grupo sem opções | 8, 9b, 10 | Sonnet | ✔ | C10 (telas) |
| 11b | [`cardapio/remover-antigos-api`](cardapio-remover-antigos-api.md) | todos | Apaga os módulos antigos da API, as 14 tabelas, os pacotes `pizza-pricing` e `product-pricing` e as partes antigas dos contratos; ordena as opções do item com tamanho no `quoteItem`; o pedido antigo continua abrindo no painel | 11a | Sonnet | ✔ | C9, C10 |
| 12 | [`cardapio/aceite`](cardapio-aceite.md) | — | Roteiro de ponta a ponta, `docs/domains/cardapio.md` no lugar de `catalogo.md` e `produtos.md`, capturas | todas | Sonnet | ✔ | C1 a C12 |

## Ordem e paralelismo

```
contratos-calculo ─ migration ─┬─ api-admin-base ─ api-admin-produtos ─ api-admin-opcoes ─ admin/configuracao ─ adicionais e produtos ─┐
                               └─ api-publica ─ loja/cardapio-unificado ─ disponibilidade ─────────────────────────────────────────────┴─ remover-antigos-telas ─ remover-antigos-api ─ aceite
```

- A `api-publica` só lê as tabelas da migration: corre junto com a trilha da API do admin. Ela cria só arquivos `menu.public.*` e `menu.seed.ts`; o conflito no `index.ts` e no `app.ts` do módulo é resolvido no merge.
- As tarefas 3 a 5 mexem nos mesmos arquivos do módulo `menu` (`menu.routes.ts`, `menu.service.ts`, `menu.repository.ts`): são sequenciais.
- A Configuração virou duas: a 7a (Categorias, Tamanhos, Faixas e Ingredientes) e a 7b (Adicionais). A 7b e a 8 dependem só da 7a e podem correr juntas.
- A tarefa da loja virou duas: a 9a muda só o `store-core`, sem mexer nas telas, e a 9b troca as telas. Assim a `main` fica verde entre as duas.
- A `api-admin` da versão 1 deste plano virou três tarefas (3 a 5), como a API do catálogo na 004.
- A `remover-antigos` virou duas (11a e 11b): primeiro sai o que roda no navegador, depois a API, o banco e os pacotes, que só saem quando nada mais os importa.

## Aceite

Conferido em 12/12/2026 contra a `main` em `4e6e3f0`. Cada critério da [seção 11 da spec](../013-cardapio-unificado.md#11-critérios-de-aceite) e o teste que o prova. Os testes são `arquivo › nome`. O que vem com **(novo)** foi escrito nesta tarefa.

| # | Teste |
|---|---|
| C1 | `packages/menu-pricing/test/quote.sized.test.ts` › "P1" a "P19" (pizza); `quote.variant.test.ts` › "Q1" a "Q17" (produto) |
| C2 | `quote.sized.test.ts` › "C2: meio a meio de Salgadas e Doces com a mistura permitida" e "... proibida"; `apps/api/src/modules/menu/__tests__/menu.public.test.ts` › "mistura de categorias (C2, API)" |
| C3 | `menu.grids.test.ts` › "C3: ativar com faixa, produto de preço próprio e opção sem preço → as três pendências"; `menu.tiers.test.ts` › "criar sem o preço de um tamanho ativo → prices_incomplete" |
| C4 | `menu.links.test.ts` › "ligações (C4)"; `apps/admin/src/__tests__/menu-options.test.ts` › "groupsForCategory (C4)" |
| C5 | `menu.public.test.ts` › "combo (C5, API)"; `quote.variant.test.ts` › "combo com a Coca 2 L, acréscimo de 800" e "opção de combo esgotada"; `catalog-availability.menu.test.ts` › "C5: variação esgotada esgota a opção de combo dela, e reativar devolve"; `e2e/tests/disponibilidade.spec.ts` › "C5 e C11" |
| C6 | `packages/menu-pricing/test/order.test.ts`; `menu.products.test.ts` › "ordem no StaffMenu (C6, admin)"; `menu.public.test.ts` › "ordem (4.3)"; admin `menu-product-list.test.ts` › "destaques primeiro; depois o nome em pt-BR, sem separar acento"; `packages/store-core/test/menu-builder.test.ts` › "C6: os destaques de todas as categorias..."; `apps/loja/src/__tests__/StorePage.products.test.ts` › "K1 (C6)" |
| C7 | `menu.ingredients.test.ts` › "C7: apagar um ingrediente ligado a um produto tira a ligação e mantém o produto"; `e2e/tests/cardapio-produtos.spec.ts` › "C7: "Alho poró" criado no campo fica no produto depois de salvar" |
| C8 | `menu.starter.test.ts` › "num cardápio vazio, cria a grade, as categorias, a borda e os ingredientes", "de novo → 409 menu_not_empty, e nada muda" e **(novo)** "C8: depois do preço do dono, a loja já lê o sabor e cota a Média pelo preço digitado" |
| C9 | `apps/api/src/modules/orders/__tests__/orders.menu-items.test.ts` › "C9. pedido com item do cardápio novo" e "pedido antigo de pizza e produto ... abre no painel"; `orders.checkout.test.ts` › "C9. só o item do cardápio novo"; `e2e/tests/roteiro.spec.ts` › "C9 e C12" |
| C10 | `git ls-files` sem arquivo dos pacotes e módulos antigos; `git grep` só acha `menu_option_groups` (nome novo); `npm run depcruise` passa |
| C11 | Capturas em 1440 e 390 px, do admin e da loja, olhadas uma a uma (relatório da tarefa) |
| C12 | `e2e/tests/roteiro.spec.ts` › "C9 e C12: meio a meio, Coca-Cola e combo viram um pedido, e o painel mostra os três" |
