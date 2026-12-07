# `loja/aceite-balcao` — O aceite da 003c: limpeza, tema, Lighthouse e docs

> Spec [003](../003-loja-standard.md) v2: seções 6.5, 7.3 e 9 · Decisões 126, 127 e 129 · Depende de: tarefas 7 a 14 (todas na `main`, PRs #109 a #118) · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/loja-aceite-balcao` · Commit: `feat(loja): aceite do Balcão (loja/aceite-balcao)`
> Escrita contra a `main` em `68a824e` (PR #118). Última tarefa da 003c: com o merge dela, a 003b + 003c está concluída.

## Objetivo

Fechar a 003c pelo aceite da spec (7.3): tirar o que sobrou do visual antigo (o `q-layout` da loja, os apelidos `--ff-color-*`, o `SoldOutBadge`, o `iconSet` do Quasar), impedir que o nome antigo volte (lint), cobrir o tema com e2e, medir o Lighthouse com um script local (decisão 126) e documentar a loja como ela está (`docs/domains/loja.md` e o guia de demonstração). Junto, os ajustes pequenos que as tarefas 8 a 14 deixaram para cá (parte 2).

A tarefa tem quatro partes. Faça na ordem: a parte 1 muda o tamanho da primeira carga, e a parte 3 mede depois dela.

## Arquivos

```
Parte 1 — limpeza
apps/loja/src/pages/StorePage.vue                               q-layout, q-page-container e q-page saem
apps/loja/src/pages/StoreNotFoundPage.vue                       q-page sai
apps/loja/src/css/tokens.css                                    o bloco de apelidos sai; --ff-color-crust vira --ff-crust
apps/loja/src/css/app.css                                       --ff-color-background e --ff-color-text → --ff-background e --ff-ink
apps/loja/src/modules/pizza-builder/components/PizzaDrawing.vue --ff-color-crust e --ff-color-surface → --ff-crust e --ff-surface
apps/loja/src/components/SoldOutBadge.vue                       apagado (nada mais o importa; confira com grep)
apps/loja/quasar.config.ts                                      iconSet sai (ver abaixo)
tools/lint/colors.ts                                            findLegacyTokens: reprova --ff-color- no app
tools/lint/colors.test.ts                                       os casos do findLegacyTokens

Parte 2 — ajustes deixados pelas tarefas 8 a 14
apps/loja/src/ui/UiPrice.vue                                    "a partir de" sem quebra
apps/loja/src/modules/store/sectionSpy.ts                       a última aba no fim da página (pergunta 1)
apps/loja/src/modules/products/components/FeaturedList.vue      o tom da foto de reserva (ver abaixo)
apps/loja/src/modules/products/components/ProductDialog.vue     o motivo da barra desabilitada
apps/loja/src/__tests__/StorePage.menu.test.ts                  o caso da última aba
apps/loja/src/__tests__/ProductDialog.test.ts                   o caso do motivo

Parte 3 — e2e e Lighthouse
e2e/tests/aparencia.spec.ts                                     passo novo: a cor do admin chega à loja
tools/perf/lighthouse.ts                                        novo: o script local (decisão 126)
package.json                                                    script perf:lighthouse e a devDependency lighthouse

Parte 4 — docs
docs/domains/loja.md                                            novo
docs/guides/demo-montador.md                                    atualizado para o Balcão
package.json                                                    doc-paths também confere o docs/domains/loja.md
```

As regras da `loja/componentes-base` valem aqui.

## Parte 1 — Limpeza

**`StorePage` e `StoreNotFoundPage`:** saem o `q-layout`, o `q-page-container` e o `q-page`, como já fizeram o `BuilderPage`, o `CheckoutPage` e o `OrderPage`. A raiz vira `<main>`, e cada estado (erro, carregando, loja) fica num `div` ou `section` com a classe de hoje. O `StoreHeader` e o `CartDock` continuam onde estão. Confira que nenhum estilo dependia das classes do Quasar (`q-page`, `q-layout`), principalmente a altura mínima e o espaço do rodapé fixo do celular.

**Apelidos (spec, 6.5):** apague o bloco "Apelidos dos nomes antigos" do `tokens.css`. `--ff-color-crust` não é apelido, é uma cor própria: vira `--ff-crust`, com o mesmo valor e o mesmo comentário. Troque os três usos que sobram (`app.css` e `PizzaDrawing.vue`). Depois disso, `grep -rn "\-\-ff-color-" apps/loja/src` só pode achar algo nos `__tests__`; se achar, troque também (nenhum valor de asserção muda).

**`SoldOutBadge.vue`:** apague. Hoje nada o importa (`grep -rn "SoldOutBadge" apps/loja/src`).

**Lint do nome antigo:** no `tools/lint/colors.ts`, uma função nova `findLegacyTokens(source, file)`, no mesmo formato de `findColors` (devolve `Violation[]` com arquivo, linha e o texto achado), que acha `--ff-color-` em qualquer arquivo checado, **inclusive** o `tokens.css`. A saída do lint diz "nome antigo de token" e aponta o nome novo da seção 6.1 da spec. O `findColors` não muda: o caso `'color: var(--ff-color-text);'` em "não aparece" continua passando. No `colors.test.ts`, um caso que acha e um que não acha (`var(--ff-ink)`).

**`iconSet`:** a `loja/fontes-icones` mediu cerca de 7 KB gzip do `iconSet: 'svg-material-symbols-rounded'` na primeira carga. Com o `q-layout` fora, sobram do Quasar o `QDialog` (no `UiLayer`), o `QIcon` (com o SVG passado direto) e os composables (`useQuasar`, `Screen`). Tire o `iconSet` do `quasar.config.ts` e confira, no navegador, que o `UiLayer` abre e fecha e que nenhum ícone some. Se o `QDialog` ou o `QIcon` precisarem do `iconSet`, ponha de volta e diga no relatório. Meça o `perf:size` antes e depois e informe os dois números. **Não mexa no `tools/perf/budget.json`.**

## Parte 2 — Ajustes deixados pelas tarefas

**"a partir de" (`loja/cardapio`):** no card de destaque em 360 px, o texto quebrava em "a partir / de". No `UiPrice`, `.ui-price__from` com `white-space: nowrap`. Confira no print.

**A última aba (pergunta 1, `loja/cardapio`):** ao clicar em "Sobremesas", a última seção é curta e não chega ao topo: a aba ativa fica a anterior. Recomendação: quando a página chega ao fim (`scrollY + innerHeight >= scrollHeight - 2`), a ativa é a última aba. No `sectionSpy.ts`, essa regra vale antes da do IntersectionObserver. Teste novo no `StorePage.menu.test.ts`: com a página rolada até o fim, só a última aba tem `aria-current`. **Se o usuário responder "não" no PR de docs, esta linha sai da tarefa.**

**O tom da foto de reserva (`loja/produto`):** nos Destaques, o card do produto usa o tom "pizza", e o diálogo usa o tom da categoria (`toneOfCategory`, em `products/tone.ts`). No `FeaturedList`, use o `toneOfCategory` com o índice da categoria do produto no catálogo, como o diálogo faz. Os sabores continuam com o desenho da pizza.

**O motivo da barra (`loja/produto`):** quando falta a cotação por outro motivo que não um grupo obrigatório (por exemplo, a variação escolhida esgotou), a barra fica desabilitada sem motivo. Use o motivo "Indisponível no momento" nesse caso. Teste novo no `ProductDialog.test.ts`.

**"Esgotado" e "Esgotado hoje" (pergunta 2):** o sabor diz "Esgotado hoje" (`UiBadge`), e a opção do `UiChoice` diz "Esgotado" (spec, 6.4). Recomendação: **deixar como está**: são lugares diferentes, e a spec escolheu os dois textos. Se o usuário quiser um texto só, isso vira uma linha aqui e muda o `UiChoice`, o `BuilderPage.soldout.test.ts` e o L4d do `ProductDialog.test.ts`.

## Parte 3 — e2e e Lighthouse

**e2e já existentes (spec, 7.3):** `montador`, `produtos`, `funcionamento`, `aparencia`, `smoke` e `carrinho` (o K13 já cobre loja → montador → coluna → checkout em 1280 px). Eles têm de passar sem mudança de asserção.

**O tema no e2e:** no `aparencia.spec.ts`, um passo novo depois do logo: o dono troca a cor principal na Aparência do admin e salva; a loja do nonna-verde, aberta depois, tem `getComputedStyle(document.documentElement).getPropertyValue('--ff-primary')` igual à cor salva (compare em minúsculas). Use a mesma página e o mesmo login do arquivo. Escolha uma cor do `PRIMARY_COLORS` (`packages/contracts`, decisão 123), diferente da atual, e compare com o `hex` dela: o `deriveTheme` põe a cor sem mudança no `--ff-primary`.

**Lighthouse (decisão 126):**

- `lighthouse` como devDependency da raiz. Use a API de Node (`lighthouse` + `chrome-launcher`, que vem com ele) e o Chromium do Playwright: `chromium.executablePath()` de `@playwright/test`.
- `tools/perf/lighthouse.ts <url>`: roda o perfil padrão do Lighthouse, que é o de celular com CPU 4× e rede lenta simulada (spec, 9). Imprime a nota de Performance, o LCP e o CLS e sai com código 1 se a nota for menor que 85, o LCP maior que 2500 ms ou o CLS maior que 0,1. A URL padrão é `http://forno-alto.loja.localhost:9002/`.
- `npm run perf:lighthouse` chama o script. O script não sobe servidor: ele mede o **build** servido pelo `e2e/serve.ts`, com a API e o seed de desenvolvimento no ar. Escreva o passo a passo (build, API, `serve.ts`, script) no guia (parte 4) e rode-o.
- Não entra no CI nesta tarefa (decisão 126: o CI vem com o deploy de stage).

Se a nota ficar abaixo de 85, **pare e relate** com o relatório do Lighthouse (as oportunidades e os diagnósticos principais). Não otimize por conta própria.

## Parte 4 — Docs

**`docs/domains/loja.md` (novo):** no formato dos outros domínios (`aparencia.md` é o modelo), o que a loja faz **hoje**:

- os módulos de `apps/loja/src/modules/` e as rotas (`/`, `/montar`, `/checkout`, `/pedido`);
- o `store-core` (carrinho persistente, cotação, quantidade) e onde a regra mora;
- os componentes `ui/` (decisão 127) e o que resta do Quasar;
- o tema (tokens, `deriveTheme`, as fontes) e as larguras: celular até 1023 px, desktop a partir de 1024 px, coluna do carrinho na loja a partir de 1024 px e no montador a partir de 1280 px (decisão 129);
- o orçamento (`perf:size` no CI, `perf:lighthouse` local).

Cada caminho citado tem de existir: o `doc-paths` confere. No `package.json`, inclua `docs/domains/loja.md` na lista do `doc-paths`.

**`docs/guides/demo-montador.md`:** o roteiro continua o mesmo (spec, 7.3: "com os mesmos valores"), mas os textos e os lugares das telas mudaram na 003c. Atualize o que mudou (a coluna do carrinho no desktop, a barra e a sheet no celular, a barra de ação do montador, os nomes dos botões) e acrescente a seção "Medir o Lighthouse" com o passo a passo da parte 3. Depois, rode o roteiro inteiro com o Playwright, em 1280 px, e confira cada valor que o guia cita.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| B1 | `grep -rn "<q-\|q-page\|q-layout" apps/loja/src --include=*.vue \| grep -v /dev/` | Nada |
| B2 | `grep -rn "\-\-ff-color-" apps/loja/src` | Nada |
| B3 | `node tools/lint/colors.ts apps/loja` com um `--ff-color-x` posto à mão num `.vue` | Reprova, com arquivo, linha e "nome antigo de token"; sem ele, passa |
| B4 | `grep -rn "SoldOutBadge" apps/loja/src` | Nada |
| B5 | `perf:size` antes e depois da parte 1 | Os dois números no relatório; o depois menor ou igual; passa |
| B6 | O `UiLayer` (horários, produto, sheet do carrinho, tirar sabor) com o `iconSet` fora | Abre, fecha com Esc, Fechar e voltar do navegador; ícones visíveis (print) |
| B7 | Destaques em 360 px | "a partir de" numa linha só (print) |
| B8 | Página rolada até o fim (pergunta 1) | Só a última aba com `aria-current` (teste) |
| B9 | Produto nos Destaques sem foto | O mesmo tom do diálogo (print) |
| B10 | Produto sem cotação por variação esgotada | Barra desabilitada com "Indisponível no momento" (teste) |
| B11 | `aparencia.spec.ts` | A cor salva no admin é o `--ff-primary` da loja |
| B12 | `npm run perf:lighthouse` contra o build do forno-alto | Performance ≥ 85, LCP ≤ 2,5 s, CLS ≤ 0,1 (os números no relatório) |
| B13 | `docs/domains/loja.md` e o guia | `npm run lint` passa (doc-paths); o roteiro rodado em 1280 px com os valores do guia |
| B14 | Prints: loja (topo e destaques) em 360 e 1280 px; produto em 360 px; montador com o diálogo de tirar sabor em 360 px | Conferidos pelo usuário na etapa 5 |
| B15 | `npm test` e `npm run e2e` | Passam, só com as mudanças desta tarefa |

### Testes que mudam

| Arquivo | Mudança | Por quê |
|---|---|---|
| `tools/lint/colors.test.ts` | Casos novos do `findLegacyTokens`; nenhum existente muda | Lint novo |
| `StorePage.menu.test.ts` | Caso novo da última aba | Pergunta 1 |
| `ProductDialog.test.ts` | Caso novo do motivo | Ajuste da `loja/produto` |
| `e2e/tests/aparencia.spec.ts` | Passo novo do tema | Spec, 7.3 |
| Qualquer `__tests__` com `--ff-color-` | O nome novo, mesmo valor | Os apelidos saem |

Se um teste da loja quebrar porque o `q-page` ou o `q-layout` saíram (por exemplo, um seletor por classe do Quasar), troque só o seletor e liste no relatório. Qualquer outra mudança de asserção: pare e relate.

## Revisão Opus

O Opus confere, no diff:

- que a remoção do `q-layout` não mudou a altura da página nem o espaço do rodapé fixo no celular (prints de 360 px);
- a lista do que restou do Quasar e o efeito do `iconSet` no `perf:size`;
- que o `findLegacyTokens` não pega falso positivo no `tokens.css` nem em comentário de outro token;
- o `docs/domains/loja.md` contra o código (cada afirmação com o arquivo).

## Fora do escopo

- O Lighthouse no CI (vem com o deploy de stage, decisão 126).
- Otimizar para o Lighthouse: se não passar, a tarefa para e relata.
- Mudar o `budget.json` ou a linha de base.
- O tema Custom (spec, 10) e a observação do item (README, ajuste 2).

## Ao terminar

Relatório da etapa 5: B1 a B15, um a um, com os números do B5 e do B12. Prints em uma pasta fora do repositório: diga onde estão. Commit local, sem push.
