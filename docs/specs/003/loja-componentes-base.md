# `loja/componentes-base` — Componentes básicos do Balcão e a página de componentes

> Spec [003](../003-loja-standard.md) v2: seções 6.1, 6.4 e 6.7 · Decisões 66, 77 e 127 · Depende de: `loja/fontes-icones` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-componentes-base` · Commit: `feat(loja): componentes básicos do Balcão (loja/componentes-base)`
> Escrita contra a `main` em `ff27662` (PR #103), depois da revisão da `loja/fontes-icones`: os ícones vêm de `@quasar/extras/material-symbols-rounded` e o `body` já usa `--ff-font-body`.

## Objetivo

Criar os 11 componentes básicos do Balcão em `apps/loja/src/ui/` e uma página interna que mostra cada um em cada estado, nos 3 temas do PDF. Nenhuma tela da loja usa os componentes ainda: quem troca as telas é a 003c. O JS da primeira carga não pode mudar, porque nada disso entra no build de produção.

Referência visual: página 2 de [`direcao-balcao.pdf`](direcao-balcao.pdf) ("Botões", "Campos", "Navegação, badges e etiqueta").

## Arquivos

```
apps/loja/src/ui/UiButton.vue          novo
apps/loja/src/ui/UiIconButton.vue      novo
apps/loja/src/ui/UiQuantity.vue        novo
apps/loja/src/ui/UiField.vue           novo
apps/loja/src/ui/UiTextArea.vue        novo
apps/loja/src/ui/UiChoice.vue          novo
apps/loja/src/ui/UiChip.vue            novo
apps/loja/src/ui/UiSegmented.vue       novo
apps/loja/src/ui/UiBadge.vue           novo
apps/loja/src/ui/UiStatus.vue          novo
apps/loja/src/ui/UiPrice.vue           novo
apps/loja/src/dev/ComponentsPage.vue   novo: a página /_componentes
apps/loja/src/router/routes.ts         a rota, só em desenvolvimento
apps/loja/src/css/app.css              anel de foco, tipografia de base
apps/loja/src/__tests__/helpers.ts     mountUi (novo helper; nada muda nos que existem)
apps/loja/src/__tests__/ui/*.test.ts   novos
```

## Regras para todos os componentes

- **Só variáveis:** cor, raio, espaço, sombra e duração vêm de `var(--ff-*)` do `tokens.css`. Nenhuma cor literal (o lint reprova). Nenhum nome antigo (`--ff-color-*`): eles somem na `loja/aceite-balcao`.
- **CSS escopado** (`<style scoped>`), sem classes do Quasar, sem `q-btn`, `q-input` etc. Do Quasar, só o `QIcon` com SVG de `@quasar/extras/material-symbols-rounded` (decisão 127).
- **Alvo de toque ≥ 44 px** em altura e largura em todo controle.
- **Foco:** um anel global em `app.css`, que vale para todos:

  ```css
  :where(a, button, input, textarea, select, [tabindex]):focus-visible {
    outline: 3px solid var(--ff-ink);
    outline-offset: 2px;
  }
  ```

  Nenhum componente tira o `outline`.
- **Pressed:** `transform: scale(0.98)` no `:active`, em `var(--ff-duration-state)`. Com `prefers-reduced-motion: reduce`, sem `transform`.
- **Nenhum estado só por cor:** o estado escolhido tem também uma marca (borda mais grossa, ícone ou texto); o erro tem ícone e texto.
- **Tipografia:** o `body` já usa `--ff-font-body`. Rótulos de selo: 12 px, peso 700, caixa-alta. Preço: peso 700, `font-variant-numeric: tabular-nums`.
- **Ids** de rótulo e descrição com o `useId()` do Vue (3.5).
- Cada componente com um comentário de uma linha no topo: o que é e a seção da spec.

## Os componentes

As props são as listadas; nada além. `v-model` é `modelValue` + `update:modelValue`.

| Componente | Props | Comportamento e visual |
|---|---|---|
| `UiButton` | `variant`: `'primary' \| 'secondary' \| 'tertiary' \| 'destructive'` (padrão `primary`); `type`: `'button' \| 'submit'` (padrão `button`); `loading`, `disabled`, `block` (booleanos); slot padrão = rótulo | `<button>`. Altura mínima 48 px, raio `md`, 0 16 px de padding, 16 px peso 700. **Primário:** fundo `primary`, texto `on-primary`; hover `primary-hover`; `:active` `primary-pressed`. **Secundário:** fundo `surface`, borda 1,5 px `ink`, texto `ink`. **Terciário:** sem fundo, texto `primary` sublinhado. **Destrutivo:** sem fundo, texto `error`. **Loading:** `aria-busy="true"`, `disabled`, spinner + "Enviando" no lugar do rótulo, **sem mudar a largura** (o rótulo e o conteúdo de loading ficam na mesma célula de um grid; o que não aparece fica com `visibility: hidden`). **Disabled:** fundo `surface-sunken`, texto `ink-2`; quem chama passa o motivo como rótulo ("Escolha 1 sabor") |
| `UiIconButton` | `icon` (string SVG, obrigatória); `label` (obrigatória, vira `aria-label`); `variant`: `'primary' \| 'plain'` (padrão `plain`); `disabled` | 44 × 44 px, raio `pill`. `primary`: fundo `primary`, ícone `on-primary`. `plain`: fundo `surface`, borda 1 px `line`, ícone `ink` |
| `UiQuantity` | `v-model` (número); `min` (padrão 1); `max` (padrão 50); `label` (obrigatória, ex.: "Quantidade de Calabresa") | `role="group"` com `aria-label` = `label`. Botões "Diminuir" e "Aumentar" (`UiIconButton`, ícones `symRoundedRemove` e `symRoundedAdd`), desabilitados nos limites. O valor num `<output aria-live="polite">`. Borda 1 px `field-border`, raio `md`, altura 44 px |
| `UiField` | `v-model` (string); `label` (obrigatória); `type`: `'text' \| 'tel' \| 'email'`; `placeholder`, `autocomplete`, `inputmode`, `maxlength`, `error`, `hint`, `disabled` | Rótulo sempre visível acima (`<label for>`). Campo com altura 48 px, borda 1 px `field-border`, raio `md`, fundo `surface`. Foco: borda 2 px `primary` (além do anel). **Erro:** borda `error`, `aria-invalid="true"`, `aria-describedby` apontando para a mensagem; a mensagem tem o ícone `symRoundedError` e o texto em `error`. `hint` em `ink-2`, também ligado por `aria-describedby`. **Disabled:** fundo `surface-sunken`, texto `ink-2` |
| `UiTextArea` | Iguais ao `UiField`, sem `type`/`inputmode`; `maxlength` obrigatório; `rows` (padrão 3) | O mesmo visual. Contador "n/max" à direita, embaixo, em `ink-2`, ligado por `aria-describedby` |
| `UiChoice` | `type`: `'radio' \| 'checkbox'`; `name` (para rádio); `checked`; `label` (obrigatória); `description`; `price` (texto pronto, ex.: "+ R$ 12,00"); `soldOut`; `limitReached`; emite `change` | Um `<label>` em cartão que contém o `<input>` nativo (o clique no cartão inteiro marca). Cartão: fundo `surface`, borda 1 px `line`, raio `md`, altura mínima 56 px. **Marcado:** borda 2 px `primary`, fundo `primary-soft`, preço em `primary`. **Esgotado:** input `disabled`, nome riscado, "Esgotado" no lugar do preço (rótulo de selo, `ink-2`). **Limite atingido** (e não marcado): input `disabled`, "Limite atingido" no lugar do preço. Os dois textos fazem parte do nome acessível |
| `UiChip` | `active`; `count` (número opcional); `mode`: `'toggle' \| 'nav'` (padrão `toggle`); slot = rótulo; emite `click` | `<button type="button">`, altura 44 px, raio `pill`, padding 0 16 px. Inativo: fundo `surface`, borda 1 px `line`, texto `ink`. **Ativo: fundo `ink`, texto `surface`** (não a primária: funciona com qualquer tema). `toggle` usa `aria-pressed`; `nav` usa `aria-current="true"` quando ativo. `count` em texto menor ao lado do rótulo |
| `UiSegmented` | `v-model` (string); `options`: `{ value: string; label: string }[]`; `label` (obrigatória) | `role="radiogroup"` com `aria-label`, feito com `<input type="radio">` nativos escondidos visualmente (não com `display: none`), para as setas do teclado funcionarem. Trilho `surface-sunken`, raio `md`; a opção escolhida em `surface` com sombra `sm` e peso 700. Altura 48 px |
| `UiBadge` | `kind`: `'popular' \| 'discount' \| 'veg' \| 'new' \| 'soldout'`; slot = texto | Rótulo de selo, padding 2 8 px, raio `xs`. `popular`: `saffron` / `ink`. `discount`: `paprika` / `surface`. `veg`: `success-soft` / `success`. `new`: `info` / `surface`. `soldout`: `surface-sunken` / `ink-2` |
| `UiStatus` | `open` (booleano); slot = texto ("Aberto até 23h30") | Pílula com um ponto (`aria-hidden`) e o texto. Aberto: `success-soft` / `success`. Fechado: `error-soft` / `error` |
| `UiPrice` | `cents` (obrigatória); `from` (booleano: "a partir de"); `oldCents`; `size`: `'md' \| 'lg'` (padrão `md`) | Formata com `formatCents` do `@foodflow/store-core`. `from`: "a partir de" em 12 px `ink-2` antes do valor. `oldCents`: o preço antigo riscado em `ink-2`, com o texto para leitor de tela "de R$ X por" (`.sr-only`); o preço novo em `paprika`. **Preço em `paprika` só sobre `surface`** (sobre a Farinha não passa: PDF). `md` 16 px, `lg` 24 px |

## A página `/_componentes`

- **Rota só em desenvolvimento** em `routes.ts`:

  ```ts
  ...(import.meta.env.DEV
    ? [{ path: '/_componentes', component: () => import('../dev/ComponentsPage.vue') }]
    : []),
  ```

  Antes da rota `/:pathMatch(.*)*`. No build de produção, o `import.meta.env.DEV` é `false` e o chunk não existe (critério B9).
- **Três colunas**, uma por tema do PDF, cada uma num `<section>` com o nome do tema. O tema vai no próprio elemento da coluna: `applyTheme(deriveTheme(tokens), el)`, com `el` vindo de um `ref` de template. As variáveis do CSS herdam da coluna.

  | Coluna | Tokens |
  |---|---|
  | Esquina 42 (padrão Balcão) | `manjericao`, `farinha`, `bricolage-grotesque`, `arredondado` |
  | Brasa Burger | `anil`, `neutro`, `dm-sans`, `reto` |
  | Cantina Lume | `vinho`, `creme`, `fraunces`, `suave` |

- Um `UiSegmented` no topo troca a largura das colunas: "Celular" (360 px, uma coluna por vez, com abas por tema) e "Desktop" (as três lado a lado).
- Em cada coluna, um bloco por componente, com **todos os estados** da tabela, cada um com uma legenda curta ("Primário · loading"). Hover e pressed não precisam de exemplo fixo.
- A página não chama a API, não usa o `storefront` e não tem `<meta>` próprio.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| B1 | `UiButton` com `loading` | `aria-busy="true"`, `disabled`, mostra "Enviando"; a largura do botão (`offsetWidth` não roda no jsdom: confira que o rótulo continua no DOM com `visibility: hidden`) |
| B2 | `UiButton` `disabled` · clicado | Não emite `click` |
| B3 | `UiIconButton` sem `label` | Erro de tipo (`vue-tsc`); com `label`, o `aria-label` é ele |
| B4 | `UiQuantity` em 1 com `min` 1 · em 50 com `max` 50 · clicar "Aumentar" em 2 | "Diminuir" desabilitado · "Aumentar" desabilitado · emite 3; o grupo tem `aria-label` |
| B5 | `UiField` com `error` | `aria-invalid="true"`; o `aria-describedby` aponta para um elemento com o texto do erro; há um ícone |
| B6 | `UiTextArea` com 21 caracteres e `maxlength` 140 | Mostra "21/140"; o `aria-describedby` aponta para o contador |
| B7 | `UiChoice` esgotado · com limite atingido e não marcado · marcado | Input desabilitado e "Esgotado" no nome acessível · desabilitado e "Limite atingido" · `checked` e emite `change` ao clicar |
| B8 | `UiChip` `toggle` ativo · `nav` ativo · `nav` inativo | `aria-pressed="true"` · `aria-current="true"` · sem `aria-current` |
| B9 | `npm run build -w @foodflow/loja` e `npm run perf:size` | Passa; nenhum arquivo do `dist/spa` contém `ComponentsPage` ou o texto "Brasa Burger" (`grep -r`); o JS da primeira carga não muda em relação à `main` (diga os dois números) |
| B10 | `UiSegmented` | `role="radiogroup"` com `aria-label`; um rádio por opção; trocar emite o `value` |
| B11 | `UiPrice` com `from` e 3990 · com `oldCents` 4290 e `cents` 3640 | "a partir de" e "R$ 39,90" · "R$ 42,90" riscado, "de R$ 42,90 por" para leitor de tela e "R$ 36,40" |
| B12 | `ui/contrast.test.ts`: lê os hex do `tokens.css` e confere com `contrastRatio` | ≥ 4,5:1 em: `surface`/`paprika` (4,88), `surface`/`info` (6,64), `ink`/`saffron`, `success`/`success-soft`, `error`/`error-soft`, `ink-2`/`surface-sunken` (5,95), `error`/`surface`, `ink-2`/`surface`; ≥ 3:1 em `field-border`/`surface` (3,65, borda de campo) |
| B13 | `grep -rn "\-\-ff-color-\|q-btn\|q-input" apps/loja/src/ui apps/loja/src/dev` | Nada |
| B14 | `npm test` e `npm run e2e` | Passam sem mudança |

Os testes de componente usam o `mountUi(component, props, slots?)`, um helper novo em `helpers.ts` no molde do `mountPage` (com o Quasar, sem Pinia nem rotas), e procuram por papel, nome acessível e atributo `aria-*`, nunca por classe. Nenhum teste sem asserção nem `console.*`.

### Testes que mudam

Nenhum.

## Fora do escopo

- Card de produto, barra de ação, toast, alerta, barra do carrinho, vazios e camada (`loja/componentes-camadas`).
- Usar os componentes nas telas (003c).
- Faixa de cupom (008).

## Ao terminar

Relatório da etapa 5: B1 a B14, um a um. Um print da página `/_componentes` em "Desktop", com as três colunas, tirado com o Playwright do e2e (`npx playwright screenshot` contra o `npm run dev -w @foodflow/loja`, ou um script de uso único fora do repositório). Diga onde está o arquivo. Commit local, sem push.
