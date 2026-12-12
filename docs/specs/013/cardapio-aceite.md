# `cardapio/aceite`: o cardápio novo de ponta a ponta e o fechamento da 013

> Spec [013](../013-cardapio-unificado.md): seções 2, 8, 9 e 11 (C1 a C12), e as decisões 182 e 183. Critérios: C1 a C12.
> Depende de: todas as tarefas da 013 (a última, `cardapio/remover-antigos-api`, entrou no PR #185) · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/cardapio-aceite` · Commit: `docs(cardapio): domínio, roteiro e aceite da 013 (cardapio/aceite)`
> Escrita contra a `main` em `4e6e3f0`.

## Objetivo

Fechar a 013 com quatro entregas:

1. a **tabela do aceite**: cada critério C1 a C12 com o teste que o prova;
2. o **`docs/domains/cardapio.md`**, no lugar do `catalogo.md` e do `produtos.md`, que saem;
3. os **docs que ainda descrevem o cardápio antigo**, corrigidos, e o roteiro de demonstração reescrito nas partes do cardápio;
4. as **capturas** do C11, em 1440 e 390 px.

Esta tarefa não muda código de produção. Ela pode acrescentar testes onde a tabela do aceite tiver buraco (veja abaixo). Se um critério só passar mudando um componente, uma rota, um contrato ou o banco, pare e relate.

## Arquivos

```
docs/domains/cardapio.md            novo
docs/domains/catalogo.md            sai
docs/domains/produtos.md            sai
docs/domains/loja.md                só o que fala do cardápio antigo
docs/domains/pedidos.md             idem
docs/domains/aparencia.md           idem
docs/database.md                    seções do catálogo antigo saem; "Cardápio (013)" passa a descrever o que existe
docs/PROJECT.md                     o link para domains/catalogo.md vira domains/cardapio.md
docs/guides/demo-montador.md        as partes do cardápio reescritas
docs/specs/013/README.md            linha 12 com o link para este arquivo
docs/ROADMAP.md                     a linha 12 da 013 (veja "Ao terminar")
e2e/tests/*.spec.ts                 só se faltar teste (veja a tabela)
apps/api/src/modules/menu/__tests__ só se faltar teste (veja a tabela)
```

Antes de escrever, faça `grep -rn` em `docs/` (fora de `docs/specs/` e do `decisoes.md`, que são histórico) por `catalogo.md`, `produtos.md`, `pizza_`, `product_`, `pizza-catalog`, `product-catalog`, `pizza-pricing`, `product-pricing`, `quotePizza`, `quoteProduct`, `Sabores`, `Faixas e preços` e `Pizzas`. Em 11/12/2026, os arquivos com ocorrência eram: `ROADMAP.md`, `database.md`, `PROJECT.md` e os `domains/` `produtos.md`, `catalogo.md`, `aparencia.md`, `pedidos.md` e `loja.md`. Cada ocorrência vira o nome novo ou sai. No `ROADMAP.md`, só mexa no que esta tarefa manda (as linhas de outras specs são histórico).

## 1. A tabela do aceite

Para cada critério da seção 11 da spec, ache o teste que o prova e anote arquivo e nome do teste. A tabela vai no relatório e no fim do `docs/specs/013/README.md`, numa seção nova `## Aceite`.

Pistas do que já existe (confira cada uma, abrindo o teste):

| # | Onde procurar |
|---|---|
| C1 | `packages/menu-pricing/test/quote.sized.test.ts` e `quote.variant.test.ts` (casos P e Q traduzidos) |
| C2 | `packages/menu-pricing/test/quote.sized.test.ts`; `apps/api/src/modules/menu/__tests__/menu.public.test.ts` |
| C3 | `menu.grids.test.ts`, `menu.tiers.test.ts` |
| C4 | `menu.links.test.ts`; `apps/admin/src/__tests__/menu-options.test.ts` |
| C5 | `catalog-availability.menu.test.ts`; `e2e/tests/disponibilidade.spec.ts` |
| C6 | `packages/menu-pricing/test/order.test.ts`; `menu.products.test.ts` ("destaques primeiro e depois o nome em pt-BR"); um teste da loja que confira a ordem na tela |
| C7 | `menu.ingredients.test.ts`, `menu.products.test.ts`; `e2e/tests/cardapio-produtos.spec.ts` |
| C8 | `menu.starter.test.ts` |
| C9 | `orders.checkout.test.ts` e o teste dos pedidos antigos da 11b; `e2e/tests/roteiro.spec.ts` |
| C10 | a conferência do passo 2, abaixo |
| C11 | as capturas do passo 4 |
| C12 | `e2e/tests/roteiro.spec.ts` ("C9 e C12") |

**Buracos que já se sabem:**

- **C8**, a segunda metade: "a loja já vende". O `menu.starter.test.ts` cria um sabor com preço próprio depois do modelo, mas não confere a leitura pública nem a cotação. Se nenhum teste fizer isso, acrescente um no `menu.starter.test.ts`: modelo → produto em Salgadas com preço próprio nos três tamanhos → ativar os tamanhos → o produto aparece na leitura pública e a cotação da Média dá o preço digitado. Use os helpers que o próprio arquivo já usa.
- **C6 na loja:** se não houver teste da loja que confira a ordem dos produtos na tela (destaque primeiro, depois "Água" antes de "Brigadeiro" antes de "Éclair", por exemplo), acrescente um no teste de tela que já monta o cardápio (`StorePage.products.test.ts` ou o que o `grep` mostrar).

Qualquer outro critério sem teste: **pare e relate** antes de escrever, com o que falta. Não escreva teste de comportamento que o código não tem.

## 2. C10: nada do cardápio antigo

Confira pelo que está no git, não pelo disco (o disco ainda tem `packages/pizza-pricing/dist` e `packages/product-pricing/dist` soltos, fora do git):

```
git ls-files | grep -E 'pizza-pricing|product-pricing|pizza-catalog|product-catalog'
git grep -nE "pizza_flavors|pizza_sizes|price_tiers|option_groups\b|product_categories|product_variants|/staff/pizza|/staff/products|quotePizza|quoteProduct" -- apps packages e2e ':!packages/db/migrations'
```

O que pode aparecer: as migrations antigas (histórico), a migration `drop_old_catalog`, o `legacy-quotes.ts` e o mapper do painel que lê os itens `pizza` e `product` (decisão 176). Liste no relatório cada ocorrência que sobrar e por que fica. Se sobrar código vivo do antigo, pare e relate.

Rode também o `npm run depcruise`.

## 3. Os docs

### `docs/domains/cardapio.md` (novo)

No molde do `docs/domains/cupons.md`: português, frases curtas, o código como ele está, sem repetir a spec. Seções:

- **Conceitos:** uma tabela termo → tabela `menu_*` → o que é. Grade, tamanho, faixa, categoria, produto, variação, ingrediente, grupo de opções, opção, ligação, combo, parte. Tire os nomes das tabelas do `packages/db/schema.sql`.
- **Onde fica cada parte:**
  - API: o módulo `menu` (rotas do admin e públicas, a trava `prices_incomplete`, o modelo de pizzaria) e o `catalog-availability` (esgotado, alvos `menu_*`);
  - cálculo: o `packages/menu-pricing` (`quoteItem`, `compareProducts`), usado pela API e pela loja (decisões 58 e 87);
  - contratos: `menu.ts` e o `legacy-quotes.ts`;
  - loja: o `store-core` (cardápio, montadores, carrinho `ff.cart.v3`) e as telas;
  - admin: Produtos, formulário do produto, Configuração (as cinco abas) e Disponibilidade hoje.
- **O preço:** preço próprio ou faixa no admin; o preço efetivo por tamanho na leitura pública (decisão 175); a cotação recalculada no pedido (decisão 14).
- **A divisão:** a regra da grade, o "misturar categorias", a montagem com a foto de cada parte e sem o desenho em fatias (decisão 182).
- **Esgotado e ativo:** o que cada um faz na loja, o modo do esgotado e a permissão `catalog.toggle_availability`. Diga que a tela Disponibilidade hoje sai numa tarefa depois desta (decisão 183), sem descrever a tela nova.
- **Pedidos antigos:** os itens `pizza` e `product` continuam abrindo no painel pelo retrato (decisão 176).
- **Testes:** uma tabela "o quê → onde", como a do `catalogo.md` de hoje.
- **Fora:** um link para a seção 12 da spec.

Cada afirmação tem que bater com o código. Na dúvida, abra o arquivo e confira. Antes de apagar o `catalogo.md` e o `produtos.md`, leia os dois: o que ainda vale (o carrinho salvo por 24 h, a trava, o esgotado) passa para o `cardapio.md`, com o nome novo.

### `docs/database.md`

- Saem as seções "Catálogo de pizza" e "Catálogo geral".
- "Cardápio (013)" ganha o link para `domains/cardapio.md` no título, e sai a frase "Convive com o catálogo de pizza… Ainda sem rota nem código".
- Sem `color` em `menu_products` (decisão 182).
- O `catalog_settings` fica, na seção do cardápio.
- A lista de migrations ganha a `20270105000001_drop_old_catalog` e a `20270106000001_drop_product_color`, se ainda não tiver.
- Se a seção "O diagrama" citar tabela antiga, ela sai do diagrama.

### `docs/guides/demo-montador.md`

O roteiro ainda mostra as abas antigas (Tamanhos, Faixas e preços, Sabores, Bordas e adicionais, Regras) e o desenho em fatias. Reescreva as partes do cardápio com o que existe hoje e com os nomes do seed (leia o `apps/api/src/cli/dev-seed.ts` e o `menu.seed.ts`):

- **Preparar:** a "Família" para mostrar a recusa vira um tamanho novo na grade Pizza, em **Configuração › Tamanhos**. Ativar sem preço mostra o `prices_incomplete`.
- **Forno Alto, na loja:** destaques, categorias na ordem do admin, meio a meio pela montagem com a foto de cada parte, a Coca-Cola com variação e o combo.
- **Nonna Verde:** a regra da média continua, se o seed ainda cria as duas regras. Confira no seed; se não criar mais, tire o passo e anote no relatório.
- **O cardápio no admin:** Produtos por categoria, o formulário do produto (criar um ingrediente no campo, "Sugerir pelos ingredientes", faixa ou preço próprio), a Configuração e o modelo de pizzaria (precisa de um cardápio vazio: o Nonna Verde não serve se tiver cardápio; diga onde mostrar).
- **Esgotado:** o caminho de hoje (Disponibilidade hoje). A decisão 183 muda isso depois; não antecipe.
- **"O que ainda não existe":** a pergunta da foto do sabor passa a dizer que, sem foto, aparece a inicial (decisão 182). Acrescente "Dá para tirar a cebola?": não, fica fora (decisão 164).

Passos que não mudam (unidades, funcionamento, aparência, cupons) ficam como estão, só com os nomes das telas corrigidos.

## 4. C11: capturas

Tire as capturas com o Playwright, em 1440 e 390 px, com o `dev:seed` do forno-alto (senha nos `e2e/tests`):

| App | Telas |
|---|---|
| Admin (`dono@forno-alto.test`) | Produtos; formulário de um produto de grade (Calabresa) e de um sem grade com variações (Coca-Cola); Configuração, cada uma das cinco abas; Disponibilidade hoje |
| Loja (`forno-alto.loja.localhost`) | Cardápio; montagem meio a meio; página de um produto sem grade; o combo com a escolha da bebida; o carrinho com os três itens |

- Se o `npm run dev` do usuário estiver no ar (portas 3000, 9000 e 9002), suba o admin do worktree noutra porta (`npx quasar dev -p 90xx` em `apps/admin`), faça o login em `localhost:9000` e navegue para a sua porta. Não mate processo que não é seu.
- Guarde as imagens fora do repositório, no seu scratchpad, e liste os caminhos no relatório.
- **Olhe cada imagem.** Texto cortado, rolagem para os lados a 390 px, botão fora da tela, foto deformada ou tela vazia: anote no relatório com o nome da captura. Não conserte nesta tarefa: o conserto é de produção e vira tarefa própria.

## Testes

- Verificação de sempre: `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test`. O `format:check` cobre os `.md`.
- `npm run e2e` inteiro, com as portas livres. Antes, `ss -ltnp` e `readlink /proc/<pid>/cwd` para saber de quem são as portas; se forem de outra sessão ou do usuário, espere ou relate, nunca mate.

### Testes que mudam

Nenhum dos que existem. Só entram os testes novos dos buracos da seção 1. Se um teste existente precisar mudar de asserção, pare e relate.

## Fora do escopo

- A tarefa da decisão 183 (o esgotado na lista de Produtos e na Configuração).
- Consertar o que as capturas mostrarem.
- Mudar a configuração do Playwright ou o `README` do e2e.
- Os docs de specs antigas (`docs/specs/00*`), que são histórico.

## Ao terminar

No `ROADMAP.md`, a linha 12 da 013 passa de "Liberada" a "Em revisão". Não escreva "a 013 está concluída": isso fica para depois do merge.

Relatório da etapa 5 com:

- a tabela do aceite, C1 a C12, com arquivo e nome de cada teste, e os testes novos marcados;
- a saída do passo 2 (C10) e o motivo de cada ocorrência que ficou;
- a lista das afirmações do `cardapio.md`, cada uma com o arquivo que a confirma;
- as capturas, com o caminho e o que se viu em cada uma;
- a saída do `npm run e2e`.

Confira `git status --short --ignored`. Faça um commit local, sem push.
