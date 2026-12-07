# `loja/montador-adicionais` — O montador no Balcão: borda, adicionais e barra de ação

> Spec [003](../003-loja-standard.md) v2: seções 7.1 e 7.2 · Decisão 127 · Depende de: `loja/montador-sabores` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-montador-adicionais` · Commit: `feat(loja): montador no Balcão, adicionais e barra de ação (loja/montador-adicionais)`
> Escrita contra a `main` em `6451801` (PR #108). Na etapa 3, confira o `BuilderPage.vue` como a `loja/montador-sabores` o deixou.

## Objetivo

Refazer o passo 2 do montador: os grupos de opções (borda e adicionais) em `UiChoice`, a escolha por fração ("Onde vai X") e a barra de ação dos dois passos sobre a `UiActionBar`, com o preço vivo. Depois desta, o montador não tem mais `q-*` nem `--ff-color-*`.

## Arquivos

```
apps/loja/src/modules/pizza-builder/components/OptionGroupPicker.vue  refeito
apps/loja/src/modules/pizza-builder/components/FractionChooser.vue    refeito
apps/loja/src/modules/pizza-builder/components/BuilderFooter.vue      refeito sobre a UiActionBar
apps/loja/src/modules/pizza-builder/pages/BuilderPage.vue             o q-layout sai; a mensagem de erro em UiAlert
apps/loja/src/__tests__/BuilderPage.step2.test.ts                     ver "Testes que mudam"
apps/loja/src/__tests__/BuilderPage.step1.test.ts                     ver "Testes que mudam"
e2e/tests/montador.spec.ts                                            ver "Testes que mudam"
e2e/tests/produtos.spec.ts                                            ver "Testes que mudam"
```

## Os grupos

**`OptionGroupPicker`:** um `fieldset` por grupo, com a `legend` no lugar do `h2` atual (mesmo texto, mesmo visual de H2: 20/28, 700) e a dica do grupo abaixo, como hoje.

- Escolha única: `UiChoice type="radio"`, `name` = id do grupo, `price` = `+ R$ x,xx` quando maior que zero, `soldOut`.
- Várias escolhas: `UiChoice type="checkbox"`, com `limitReached` quando o grupo está cheio.
- As regras (o que marca, o que desmarca, o limite) continuam vindo do `PizzaBuilder`, sem mudança.
- Item marcado de um grupo que aceita fração (o que hoje mostra o `FractionChooser`): o `FractionChooser` aparece logo abaixo do `UiChoice`, recuado 16 px.

**`FractionChooser`:** continua `role="group"` com `aria-label="Onde vai X"`. Os `q-checkbox` viram `UiChip mode="toggle"` (`aria-pressed`): "Pizza inteira" e "1ª · Calabresa", "2ª · Margherita"... Mesma regra de hoje: "Pizza inteira" exclusivo, as frações combináveis.

## A barra de ação

O `BuilderFooter` passa a ser um `<footer>` fixo no rodapé (`position: fixed; bottom: 0`, largura da página, fundo `surface`, borda `line` em cima, `padding-bottom: env(safe-area-inset-bottom)`), com:

1. a `UiAlert kind="error"` com a mensagem do `useAddToCart`, quando houver (o `q-banner` de hoje);
2. a linha da composição do preço (o `breakdown` de hoje: "Pizza R$ 39,90 · Borda R$ 8,00"), em Pequeno `ink-2`, só no passo 2;
3. a `UiActionBar`: `label` "Continuar" no passo 1 e "Adicionar" no passo 2, `cents` = o preço unitário (`priceCents`), `disabled` com `disabledReason` ("Escolha um sabor" no passo 1 sem sabor; "Escolha as opções obrigatórias" no passo 2 sem cotação), `loading` durante o envio.

**Desktop (≥ 1024 px):** o rodapé deixa de ser fixo e fica no fim da coluna principal, com até 480 px, alinhado à direita (spec, 7.1: "no fim do conteúdo"). A coluna do carrinho é da `loja/carrinho`.

O `q-layout` e o `q-page-container` saem do `BuilderPage.vue`: a página reserva o espaço do rodapé com `padding-bottom` igual à altura dele no celular (use uma variável `--builder-footer-height`, medida por `ResizeObserver` no rodapé, com 96 px de reserva sem o observador).

## Critérios

| # | Caso | Esperado |
|---|---|---|
| A1 | Passo 2 com borda (escolha única) e adicionais (várias) | Um `fieldset` por grupo com a `legend`; rádios e checkboxes nativos dentro de `label` |
| A2 | Marcar Bacon numa pizza meio a meio | Aparece o `group` "Onde vai Bacon" com "Pizza inteira" (`aria-pressed="true"`), "1ª · Calabresa" e "2ª · Margherita" |
| A3 | Escolher só a 1ª fração | "Pizza inteira" desmarca; o preço da barra muda para o do adicional na metade |
| A4 | Grupo cheio | Os outros checkboxes desabilitados e "Limite atingido" |
| A5 | Barra no passo 1 sem sabor · com sabor | `footer button` desabilitado com "Escolha um sabor" · "Continuar" e o preço |
| A6 | Adicionar com sucesso | Volta para `/` e a barra do carrinho conta o item |
| A7 | O cardápio mudou | `footer [role="alert"]` com a mensagem de hoje |
| A8 | `grep -rn "q-\|\-\-ff-color-" apps/loja/src/modules/pizza-builder/` | Nada, a não ser `CartBar.vue` e `StoreHeader.vue` (são da `loja/carrinho` e da `loja/topo-loja`) |
| A9 | Prints do passo 2 em 360 px e 1280 px: com borda, com Bacon por fração, e a barra desabilitada | Conferidos pelo usuário na etapa 5 |
| A10 | O roteiro de [`guides/demo-montador.md`](../../guides/demo-montador.md) | Os mesmos valores em cada passo |
| A11 | `npm test` e `npm run e2e` | Passam, só com as mudanças de "Testes que mudam" |

### Testes que mudam

| Arquivo | Mudança | Por quê |
|---|---|---|
| `BuilderPage.step2.test.ts` | `controls(role)`: de `[role="radio"]`/`[role="checkbox"]` para os `label` que contêm `input[type="radio"]`/`input[type="checkbox"]`; `isChecked` lê o `input.checked` | O `UiChoice` usa o `input` nativo |
| `BuilderPage.step2.test.ts` | Dentro de `fractionsOf(name)`: os controles passam a ser `button[aria-pressed]`, e "marcado" é `aria-pressed="true"` | A fração vira `UiChip` |
| `BuilderPage.step2.test.ts` | Se algum caso procurar o título do grupo por `h2`: `legend` | O título vira `legend` do `fieldset` |
| `BuilderPage.step1.test.ts` e `step2` | `all('footer span')` e o texto do botão do rodapé: o rótulo e o preço continuam nas duas partes da `UiActionBar`; ajuste só a busca, não os valores | A barra é outra |
| `e2e/tests/montador.spec.ts` e `produtos.spec.ts` | `new RegExp(\`^${label}\\s+R\\$\\s${price}$\`)` → `new RegExp(\`^${label},?\\s+R\\$\\s${price}$\`)` | O nome acessível da `UiActionBar` é "Continuar, R$ 49,90" |
| `e2e/tests/montador.spec.ts` | `getByRole('checkbox', { name: /Bacon/ })` continua; o `group` "Onde vai Bacon" também | — |

Se qualquer outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- O passo 1 (`loja/montador-sabores`).
- A coluna do carrinho no montador (`loja/carrinho`).
- Quantidade no montador (a pizza entra com 1; spec, 6.6).

## Ao terminar

Relatório da etapa 5: A1 a A11, um a um. Prints do A9 com o Playwright contra o `npm run dev -w @foodflow/loja`: diga onde estão. Commit local, sem push.
