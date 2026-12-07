# `loja/montador-sabores` — O montador no Balcão: topo, tamanho e sabores

> Spec [003](../003-loja-standard.md) v2: seções 7.1, 7.2 e 8 · Decisão 127 · Depende de: `loja/componentes-camadas` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-montador-sabores` · Commit: `feat(loja): montador no Balcão, tamanho e sabores (loja/montador-sabores)`
> Escrita contra a `main` em `6451801` (PR #108). Mexe só em `modules/pizza-builder/`: pode correr junto com a trilha do topo e do cardápio.

## Objetivo

Refazer o passo 1 do montador (`/montar`) no Balcão: o topo da página, o resumo com a pizza dividida ao vivo, os passos, o tamanho, os sabores e o diálogo "escolha qual sabor tirar" em `UiLayer`. Os estados da página (erro, loja não encontrada, carregando) passam ao `UiEmpty` e ao skeleton, como a `loja/topo-loja` fez na loja.

O passo 2 (borda e adicionais) e a barra de ação são da `loja/montador-adicionais`: aqui o `BuilderFooter` e o `OptionGroupPicker` não mudam.

## Arquivos

```
apps/loja/src/modules/pizza-builder/pages/BuilderPage.vue                 topo, passos, estados, larguras
apps/loja/src/modules/pizza-builder/components/BuilderSteps.vue           novo: os dois passos (role="tablist")
apps/loja/src/modules/pizza-builder/components/BuilderSummary.vue         refeito
apps/loja/src/modules/pizza-builder/components/SizePicker.vue             refeito
apps/loja/src/modules/pizza-builder/components/FlavorPicker.vue           refeito
apps/loja/src/modules/pizza-builder/components/RemoveFractionsDialog.vue  refeito sobre o UiLayer
apps/loja/src/__tests__/BuilderPage.step1.test.ts                         ver "Testes que mudam"
apps/loja/src/__tests__/BuilderPage.soldout.test.ts                       ver "Testes que mudam"
apps/loja/src/__tests__/BuilderSummary.test.ts                            ver "Testes que mudam"
```

As regras da `loja/componentes-base` valem aqui. Nos arquivos acima, nenhum `q-btn`, `q-tabs`, `q-dialog`, `q-checkbox` ou `q-spinner`, e nenhum `--ff-color-*`.

## A página

```
<header>                                       topo fixo, 56 px, fundo surface, borda line embaixo
  <UiIconButton icon=symRoundedArrowBack label="Voltar" />   RouterLink para "/" (ver abaixo)
  <p> nome da loja </p> <h1> Monte sua pizza </h1>
</header>
<BuilderSummary />                             a pizza ao vivo e o texto
<BuilderSteps />                               1 · Tamanho e sabores | 2 · Borda e adicionais
passo 1: <SizePicker /> <FlavorPicker />
passo 2: (sem mudança nesta tarefa)
<RemoveFractionsDialog />
```

- **Voltar:** o `UiIconButton` não aceita `to`. Use `router.push('/')` no `click`. O `aria-label="Voltar"` continua.
- **`h1`:** "Monte sua pizza" em `--ff-font-display` 700, 22/28; o nome da loja acima, em Pequeno `ink-2`.
- **Larguras:** até 1200 px, centrado, margens de 16 e 32 px (spec, 7.1). No desktop, o resumo fica numa coluna à esquerda de 360 px, `position: sticky; top: 72px`, e os passos e as listas à direita. A coluna do carrinho entra depois, na `loja/carrinho`: deixe o layout em `grid-template-columns: 360px 1fr`, com um nome de área para a terceira coluna (`grid-template-areas: "summary main"`).
- **Estados:** erro → `role="alert"` com o `UiEmpty` ("Algo deu errado", "Não foi possível carregar a loja.", `UiButton` "Tentar de novo"); 404 → o `StoreNotFoundPage` (já no Balcão pela `loja/topo-loja`); carregando → um skeleton (o círculo da pizza de 160 px e três linhas), com `aria-busy="true"` e `aria-label="Carregando"`. Se a `loja/topo-loja` ainda não estiver na `main` quando esta começar, o `StoreNotFoundPage` fica como estiver.

## Os componentes

**`BuilderSummary`:** o `PizzaDrawing` com 160 px no celular e 240 px no desktop, sobre o fundo `--ff-photo-pizza`, em círculo. Ao lado (celular) ou embaixo (desktop): o tamanho em H3, a lista dos sabores (`li` com o ponto da cor, a fração e o nome; a estrutura `.summary li` não muda) e os extras em Pequeno. Nenhuma regra muda.

**`BuilderSteps`:** dois botões com `role="tab"` num `role="tablist"` com `aria-label="Passos"`, `aria-selected` no ativo, o segundo com `disabled` enquanto não há sabor. Visual do `UiSegmented` (trilho `surface-sunken`, ativo `surface` com sombra `sm`), mas com os papéis de aba: é navegação entre passos, não escolha de valor. O texto continua "1 · Tamanho e sabores" e "2 · Borda e adicionais". Setas esquerda e direita trocam o foco entre as abas.

**`SizePicker`:** continua `role="group"` com `aria-label="Tamanho"` e um `button` por tamanho com `aria-pressed`. Cada botão vira um cartão de 72 px de altura, raio `md`, borda `line` (ativo: borda 2 px `primary`, fundo `primary-soft`), com o nome em 700 e "até N sabores" em Pequeno. Grade de 2 colunas no celular, 4 no desktop.

**`FlavorPicker`:**
- A regra de preço e o contador "n de N escolhidos" ficam como estão (texto e `aria-live`), em Pequeno `ink-2`.
- Salgadas / Doces: `role="tablist"` com dois `role="tab"`, no mesmo visual do `BuilderSteps`. `disabled` na categoria travada, como hoje.
- Cada sabor é um `li` em linha: o ponto da cor vira um `PizzaDrawing` de 48 px com uma fatia (ou a foto do sabor, 48 px, em círculo, se houver); o nome continua `h3`, com o `UiBadge kind="tier"` (se a `loja/cardapio` já estiver na `main`; se não, o selo atual) e o `SoldOutBadge` trocado pelo `UiBadge kind="soldout"` "Esgotado hoje"; a descrição; o preço em `UiPrice`.
- Os controles: `UiIconButton` com os mesmos `aria-label` de hoje ("Escolher X", "Tirar X", "Adicionar X"), o mesmo `aria-pressed` no "Escolher" e o mesmo `disabled`. O contador entre "Tirar" e "Adicionar" continua com a classe `flavor__count`.
- O `UiIconButton` precisa de `aria-pressed` e de `disabled`: o `disabled` já existe; passe o `aria-pressed` como atributo (ele cai no `button` raiz). Confira no teste.

**`RemoveFractionsDialog`:** sobre o `UiLayer` com o título de hoje; os sabores em `UiChoice type="checkbox"`; no `footer`, "Cancelar" (`UiButton` `secondary`) e o botão de confirmar de hoje (`UiButton` `primary`, `disabled` até marcar a quantidade certa). Esc, Fechar e o voltar do navegador valem como "Cancelar".

## Critérios

| # | Caso | Esperado |
|---|---|---|
| M1 | Abrir `/montar` | `h1` "Monte sua pizza"; `role="tablist"` "Passos" com duas abas, a segunda desabilitada |
| M2 | Escolher um tamanho | O botão do tamanho com `aria-pressed="true"`, e só ele |
| M3 | Adicionar Calabresa e Margherita na Média | O resumo com as duas metades; o desenho com dois `path`; "2 de 4 escolhidos" |
| M4 | Trocar para um tamanho de menos sabores com 3 escolhidos | Abre o `role="dialog"`; confirmar só com a quantidade certa marcada; Cancelar, Esc e voltar do navegador mantêm o tamanho anterior |
| M5 | Sabor esgotado | "Adicionar X" desabilitado e "Esgotado hoje" no `li` |
| M6 | Categoria travada | A aba da outra categoria desabilitada e o aviso de hoje |
| M7 | Voltar | Vai para `/` |
| M8 | Erro · carregando | `role="alert"` com "Tentar de novo" · `[aria-busy="true"]` |
| M9 | `grep -n "q-btn\|q-tabs\|q-tab \|q-dialog\|q-checkbox\|q-spinner\|\-\-ff-color-" ` nos arquivos da lista (menos `BuilderFooter` e `OptionGroupPicker`) | Nada |
| M10 | Prints do passo 1 em 360 px e 1280 px, com 0, 2 e 4 sabores, e o diálogo de tirar sabor | Conferidos pelo usuário na etapa 5 |
| M11 | `npm test` e `npm run e2e` (o `montador.spec.ts` sem mudança) | Passam, só com as mudanças de "Testes que mudam" |

### Testes que mudam

| Arquivo | Mudança | Por quê |
|---|---|---|
| `BuilderPage.step1.test.ts` e `BuilderPage.soldout.test.ts` | O "Remover sabores" do diálogo: de `[role="checkbox"]` (q-checkbox) para os `input[type="checkbox"]` do `UiChoice`, lendo `checked` | O `UiChoice` usa o `input` nativo |
| `BuilderPage.step1.test.ts` | Se algum caso procurar o selo por `SoldOutBadge`/classe: busca por texto "Esgotado hoje" no `li` | O selo vira `UiBadge` |
| `BuilderSummary.test.ts` | Nenhuma mudança esperada; se a estrutura `.summary li` mudar, pare e relate | — |

As abas (`[role="tab"]`), os `aria-label` dos botões de sabor, o grupo "Tamanho", o `footer` e o `svg`/`path` do desenho continuam como estão. Se qualquer outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- O passo 2, a escolha por fração e a barra de ação (`loja/montador-adicionais`).
- A coluna do carrinho no montador (`loja/carrinho`).

## Ao terminar

Relatório da etapa 5: M1 a M11, um a um. Prints do M10 com o Playwright contra o `npm run dev -w @foodflow/loja`: diga onde estão. Commit local, sem push.
