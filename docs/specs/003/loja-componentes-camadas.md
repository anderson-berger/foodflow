# `loja/componentes-camadas` — Card, barras, avisos, vazios e a camada

> Spec [003](../003-loja-standard.md) v2: seções 6.4, 6.7 e 8 · Decisões 127 e 69 · Depende de: `loja/componentes-base` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/loja-componentes-camadas` · Commit: `feat(loja): card, barras, avisos e camada do Balcão (loja/componentes-camadas)`
> Escrita contra a `main` em `43c877b` (PR #105), depois da revisão da `loja/componentes-base` (`2be3c6d` e `41af791`): os componentes básicos, o `mountUi` e o glob `src/__tests__/**/*.test.ts` do projeto `loja` no `vitest.config.ts` são os que ela deixou.

## Objetivo

Completar os componentes do Balcão com os que as telas da 003c precisam além dos básicos: o card de produto, a barra de ação com o preço vivo, o toast com Desfazer, o alerta, a barra do carrinho, o vazio e a **camada** (bottom sheet no celular; modal ou drawer no desktop). A camada é a peça de maior risco: prende o foco, fecha com Esc, com o botão Fechar, arrastando para baixo e com o voltar do navegador.

Referência visual: página 2 de [`direcao-balcao.pdf`](direcao-balcao.pdf) ("Cards de produto", "Feedback", "Vazios", "Camadas").

## Arquivos

```
apps/loja/src/ui/UiProductCard.vue          novo
apps/loja/src/ui/UiProductCardSkeleton.vue  novo
apps/loja/src/ui/UiActionBar.vue            novo
apps/loja/src/ui/UiToastHost.vue            novo
apps/loja/src/ui/toast.ts                   novo: useToast()
apps/loja/src/ui/UiAlert.vue                novo
apps/loja/src/ui/UiCartBar.vue              novo
apps/loja/src/ui/UiEmpty.vue                novo
apps/loja/src/ui/UiLayer.vue                novo
apps/loja/src/ui/layerHistory.ts            novo: o voltar do navegador
apps/loja/src/App.vue                       <UiToastHost /> depois do <router-view />
apps/loja/src/dev/ComponentsPage.vue        os componentes novos, em todos os estados
apps/loja/src/__tests__/ui/*.test.ts        novos
```

As regras da `loja/componentes-base` ("Regras para todos os componentes") valem aqui sem mudança.

## Os componentes

| Componente | Props e eventos | Comportamento e visual |
|---|---|---|
| `UiProductCard` | `name` (obrigatória); `description`; `priceCents` (obrigatória); `from`; `photoUrl`; `photoTone`: `'pizza' \| 'drink' \| 'sweet'` (padrão `pizza`); `badge`: `{ kind, text }` do `UiBadge`; `unavailable`: texto do motivo (ex.: "Esgotado hoje"); `layout`: `'row' \| 'column'` (padrão `row`); slot `media` (a reserva quando não há foto); emite `select` | O card **inteiro é um `<button type="button">`**, com o nome acessível = `name`. O "+" (estilo `UiIconButton` primário, 36 px de desenho dentro dos 44 px do alvo) é decorativo dentro do botão (`aria-hidden`). Fundo `surface`, raio `lg`, sombra `sm`. **`row`** (celular): foto de 96 × 96 px à esquerda, raio `md`; nome (H3), descrição em 2 linhas no máximo (`ink-2`), `UiPrice` e o "+" embaixo. **`column`** (desktop): foto em cima, proporção 4:3; o resto embaixo. Foto com `loading="lazy"`, `alt=""` (o nome já está no card) e `object-fit: cover`; sem foto, o slot `media` sobre o fundo `--ff-photo-<tone>`, ou a inicial do nome em H2 `ink-2`. **Hover** (só com `@media (hover: hover)`): sombra `md`, a foto escala 1,03. **Indisponível:** `aria-disabled="true"`, não emite `select`, foto em escala de cinza, o "+" some, `UiBadge` `soldout` com o texto de `unavailable`. O `badge` aparece sobre a foto, no canto superior esquerdo |
| `UiProductCardSkeleton` | `layout` | Mesmo formato e medidas do card, em blocos `surface-sunken`; `aria-hidden="true"`. Pulso de opacidade (sem `transform`); com `prefers-reduced-motion`, parado |
| `UiActionBar` | `label` (obrigatória, ex.: "Adicionar"); `count` (número, opcional); `cents` (obrigatória); `disabled`; `disabledReason`; `loading`; emite `click` | Um `<button>` só, largura total, altura 56 px, fundo `primary`, raio `md`. À esquerda "Adicionar · 2" (o `· n` só com `count`); à direita o preço (`formatCents`, tabular). O nome acessível junta os dois ("Adicionar · 2, R$ 77,80"). **Preço que muda:** o novo entra com opacidade de 0 a 1 e deslocamento de 4 px em `var(--ff-duration-price)`; com `reduced-motion`, só a opacidade. **Disabled:** visual do `UiButton` desabilitado, com `disabledReason` no lugar do rótulo e sem preço. **Loading:** como o `UiButton` |
| `UiToastHost` + `useToast()` | `useToast().show({ message, actionLabel?, onAction?, timeout? })`; `timeout` padrão 5000 ms | Um toast por vez: o novo substitui o anterior. Fica embaixo, centrado, acima da barra do carrinho (deslocamento de 88 px no celular). Fundo `ink`, texto `surface`, raio `md`, sombra `lg`; ícone `symRoundedCheck`. A ação ("Desfazer") é um botão de texto em `primary-soft`, peso 700; clicar chama `onAction` e fecha. O contêiner é `role="status"` e `aria-live="polite"` e existe sempre (vazio quando não há toast), para o leitor de tela anunciar. O `useToast` guarda o estado num módulo (sem Pinia) |
| `UiAlert` | `kind`: `'error' \| 'info'`; slot = texto; slot `action` opcional | Caixa com ícone à esquerda. `error`: fundo `error-soft`, texto `error`, ícone `symRoundedError`, `role="alert"`. `info`: fundo `surface`, borda 1 px `line`, texto `ink`, ícone `symRoundedInfo` em `info`, `role="status"`. Raio `md`, padding 12 16 px |
| `UiCartBar` | `count`; `totalCents`; `label` (padrão "Ver carrinho"); emite `click` | Com `count` 0, não renderiza nada. Um `<button>` largura total, altura 56 px, fundo `primary`, raio `md`, sombra `lg`: à esquerda o contador numa caixa `surface` com texto `primary`, depois o rótulo; à direita o total. Nome acessível: "Ver carrinho, 3 itens, R$ 112,70". **Ao aparecer** e **quando o `count` aumenta:** sobe 8 px e volta, em `var(--ff-duration-layer)` (só `transform`); com `reduced-motion`, nada se move. A posição fixa no rodapé é de quem usa (003c), não do componente |
| `UiEmpty` | `icon` (string SVG, obrigatória); `title` (obrigatória); `text`; slot `action` | Bloco centrado, borda tracejada 1 px `line`, raio `lg`, padding 32 px. Ícone de 32 px em `ink`, título em H3, texto em `ink-2` |
| `UiLayer` | `v-model` (booleano); `title` (obrigatória); `variant`: `'modal' \| 'drawer'` (padrão `modal`); slots padrão e `footer` | Abaixo de 1024 px (`useQuasar().screen.lt.md`), é **bottom sheet**: `QDialog` com `position="bottom"`, largura total, altura máxima de 90 vh, raio `xl` em cima. A partir de 1024 px: `modal` é um `QDialog` centrado com 560 px de largura; `drawer` é um `QDialog` com `position="right"` e 400 px de largura, altura total. Cabeçalho com o `title` em H2 (ligado por `aria-labelledby`) e o `UiIconButton` "Fechar" (`symRoundedClose`). Corpo com rolagem própria; `footer` fixo embaixo (é onde a 003c põe a `UiActionBar`). **Foco preso e Esc** ficam com o `QDialog` (não reimplemente). **Arrastar para fechar** (só a sheet): uma alça de 36 × 4 px no topo, com área de toque de 44 px; `pointerdown` na alça, `pointermove` move a sheet com `transform: translateY`, `pointerup` fecha se passou de 96 px, senão volta. **Voltar do navegador:** ver abaixo |

## O voltar do navegador fecha a camada (`layerHistory.ts`)

Requisito da spec, seção 8: com a camada aberta, o voltar fecha a camada e não sai da página.

```ts
/** Ao abrir: empilha uma entrada no histórico. Devolve a função que a desfaz ao fechar. */
export function pushLayerEntry(onBack: () => void): () => void;
```

- Ao abrir: `history.pushState({ ...history.state, ffLayer: true }, '')`. A cópia do `history.state` mantém as chaves do vue-router (`back`, `current`, `forward`, `position`), para ele não se perder; a URL não muda.
- Escuta `popstate` uma vez: se o `history.state?.ffLayer` não for mais `true`, chama `onBack()` (que fecha a camada).
- A função devolvida (chamada quando a camada fecha por Esc, botão ou arrasto) tira o ouvinte e, se o `history.state?.ffLayer` ainda for `true`, chama `history.back()`. Para esse `back()` não fechar outra camada, o ouvinte já foi removido antes.
- O `UiLayer` chama `pushLayerEntry` num `watch` do `modelValue` (abrindo) e a função de volta ao fechar ou ao desmontar.

O vue-router também ouve o `popstate`. Como a URL é a mesma, a navegação de volta é para a rota atual e não troca de página. O e2e da `loja/produto` confere isso no navegador de verdade. Aqui, os testes usam o `window.history` do jsdom.

## A página `/_componentes`

Acrescente os componentes novos em cada coluna de tema, com todos os estados da tabela: card `row` e `column`, com e sem foto (use uma imagem local do `public/` da loja se houver; senão, o slot `media` com o `PizzaDrawing`), com selo, indisponível e o skeleton; a barra de ação normal, com `count`, desabilitada e em loading, e um botão que muda o preço (para ver a animação); um botão que dispara o toast com Desfazer; os dois alertas; a barra do carrinho com um botão "+1"; um vazio; e três botões que abrem a camada `modal`, a `drawer` e a camada com `footer`.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| C1 | `UiProductCard` clicado · indisponível clicado | Emite `select` · não emite; `aria-disabled="true"`; o texto de `unavailable` está no card |
| C2 | `UiProductCard` | Um `button` com nome acessível = `name`; o "+" é `aria-hidden`; sem `photoUrl`, nenhum `<img>` e o slot `media` aparece |
| C3 | `UiActionBar` com `count` 2 e 7780 | Nome acessível com "Adicionar · 2" e "R$ 77,80"; `disabled` com `disabledReason` mostra o motivo e não emite `click` |
| C4 | `useToast().show` com ação · clicar "Desfazer" · esperar o `timeout` (relógio falso do vitest) | O texto aparece dentro do `role="status"` · `onAction` chamado uma vez e o toast some · o toast some |
| C5 | Dois `show` seguidos | Só o segundo está na tela |
| C6 | `UiAlert` `error` · `info` | `role="alert"` · `role="status"`; os dois com ícone e texto |
| C7 | `UiCartBar` com `count` 0 · 3 | Nada no DOM · um `button` com "3", "Ver carrinho" e o total no nome acessível |
| C8 | `UiLayer` aberto | Há um `role="dialog"` com `aria-labelledby` apontando para o título; o botão "Fechar" fecha (emite `update:modelValue` com `false`) |
| C9 | `UiLayer` aberto, depois `history.back()` (esperar o `popstate`) | Fecha; o `history.length` não cresce a cada abrir e fechar (abrir e fechar pelo botão 3 vezes deixa o histórico como estava) |
| C10 | `UiLayer` aberto e fechado pelo botão | O `history.state.ffLayer` não fica `true`; um `popstate` depois não reabre nem fecha nada |
| C11 | `UiLayer`: arrasto simulado na alça (`pointerdown`, `pointermove` de 120 px, `pointerup`) · de 40 px | Fecha · continua aberto |
| C12 | `UiLayer` com a tela < 1024 · ≥ 1024 com `drawer` (mude o `Screen` do Quasar no teste, ou injete a largura) | `QDialog` com `position="bottom"` · `position="right"` |
| C13 | `npm run build && npm run perf:size` | Passa; o JS da primeira carga cresce no máximo 3 KB em relação à `main` (só o `UiToastHost` entra na `App`); diga os dois números |
| C14 | `grep -rn "\-\-ff-color-\|q-btn\|q-input\|q-card" apps/loja/src/ui apps/loja/src/dev` | Nada (o `q-dialog` só dentro do `UiLayer`) |
| C15 | `npm test` e `npm run e2e` | Passam sem mudança |

Testes por papel, nome acessível e atributo `aria-*`, nunca por classe. Nenhum teste sem asserção nem `console.*`.

### Testes que mudam

Nenhum. A `App.vue` ganha o `UiToastHost`: se o teste de tema (`apps/loja/src/__tests__/theme.test.ts`), que monta a `App`, quebrar por isso, pare e relate.

## Fora do escopo

- Usar os componentes nas telas e posicionar a barra do carrinho e a barra de ação (003c).
- O e2e do voltar com o vue-router (`loja/produto`).
- O vazio de busca (fora da spec, seção 11).

## Ao terminar

Relatório da etapa 5: C1 a C15, um a um. Um print da `/_componentes` em "Celular" com a sheet aberta e outro em "Desktop" com o drawer aberto, como na `loja/componentes-base`. Commit local, sem push.
