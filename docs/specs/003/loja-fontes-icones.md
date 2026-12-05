# `loja/fontes-icones` — Fontes do tema auto-hospedadas e ícones em SVG

> Spec [003](../003-loja-standard.md) v2: seções 6.3 e 9 · Decisões 78, 125 e 126 · Depende de: `loja/linha-de-base`, `loja/tema` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-fontes-icones` · Commit: `feat(loja): fontes do tema e ícones em SVG (loja/fontes-icones)`
> Escrita contra a `main` em `58ca270`, depois da revisão das duas dependências (`b0ee000` e `8455027`): o `size.ts`, o `budget.json`, o `--ff-font-display` e o `--ff-font-body` citados aqui são os que elas deixaram.

## Objetivo

A loja passa a carregar as fontes do tema da própria origem e para de baixar Roboto e Material Icons. O navegador baixa só dois arquivos: a fonte dos títulos escolhida pelo restaurante e a DM Sans. O orçamento de fontes passa a valer no CI.

## Tamanhos medidos na escrita desta tarefa

Arquivo `files/<id>-latin-wght-normal.woff2` de cada pacote `@fontsource-variable/<id>` (versão 5.3.0):

| Fonte (id da lista) | Bytes | Com a DM Sans |
|---|---|---|
| `bricolage-grotesque` | 41 344 | 78 276 |
| `dm-sans` | 36 932 | — |
| `fraunces` | 36 620 | 73 552 |
| `nunito` | 39 128 | 76 060 |
| `outfit` | 32 292 | 69 224 |
| `lora` | 37 788 | 74 720 |
| `playfair-display` | 38 404 | 75 336 |

Todas cabem nos 100 KB (102 400 bytes). Os ids da lista em `packages/contracts/src/appearance.ts` são os nomes dos pacotes.

## Arquivos

```
apps/loja/package.json                    as 7 dependências @fontsource-variable/*, na versão ^5.3.0
package-lock.json
apps/loja/src/css/fonts.css               novo: os 7 @font-face
apps/loja/src/css/app.css                 body com --ff-font-body
apps/loja/quasar.config.ts                css com fonts.css; sem extras; iconSet SVG
apps/loja/src/**/*.vue                    os 6 ícones por import
tools/perf/size.ts, size.test.ts          conferência das fontes
tools/perf/budget.json                    fonts ligado
apps/loja/src/__tests__/fonts.test.ts     novo
```

## Fontes

**`fonts.css`**: um `@font-face` por fonte, só o arquivo latino de peso variável. Copie o `unicode-range` e o intervalo de `font-weight` do bloco `latin` do `wght.css` de cada pacote:

```css
/* Fontes do tema, servidas pela própria loja (decisão 78). O navegador só baixa a que
   uma regra usa: a do tema (--ff-font-display) e a DM Sans (--ff-font-body). */
@font-face {
  font-family: 'Bricolage Grotesque Variable';
  font-style: normal;
  font-display: swap;
  font-weight: 200 800;
  src: url('@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2') format('woff2-variations');
  unicode-range: U+0000-00FF, …;
}
```

- O `font-family` é `'<label> Variable'`, o mesmo nome que a `deriveTheme` escreve em `--ff-font-display` (T4 da `loja/tema`).
- Se o Vite não resolver o caminho do pacote dentro do `url()`, acrescente no `extendViteConf` um `resolve.alias` de `@fontsource-variable` para a pasta do pacote, resolvida com `createRequire(import.meta.url).resolve` ou `fileURLToPath(new URL(…))`. Não use caminho relativo para o `node_modules`.
- Não importe o `index.css` dos pacotes: ele declara também o latin-ext e outros subconjuntos.

**`app.css`**: o `body` usa `font-family: var(--ff-font-body)`. Nenhuma tela usa `--ff-font-display` ainda (é da 003c).

**`quasar.config.ts`**: `css: ['tokens.css', 'fonts.css', 'app.css']`; tira a linha `extras`; em `framework`, `iconSet: 'svg-material-symbols-rounded'` (os ícones internos do Quasar, como as setas das abas, passam a ser SVG).

## Ícones

Troque os nomes de ligadura pelos imports de `@quasar/extras/material-symbols-rounded`:

| Hoje | Import | Onde |
|---|---|---|
| `close` | `symRoundedClose` | `CartBar.vue`, `ProductDialog.vue`, `HoursDialog.vue` |
| `arrow_back` | `symRoundedArrowBack` | `CheckoutPage.vue`, `BuilderPage.vue` |
| `check`, `remove`, `add` | `symRoundedCheck`, `symRoundedRemove`, `symRoundedAdd` | `FlavorPicker.vue` |
| `chevron_right` | `symRoundedChevronRight` | `BuilderBanner.vue` |

Antes de fechar, rode `grep -rnE 'icon="[a-z_]+"|name="[a-z_]+"' apps/loja/src --include=*.vue` e confira que nenhum `q-icon`/`q-btn` ficou com nome de ligadura (os `name=` de campos de formulário não contam).

## Orçamento de fontes

No `budget.json`, troque `"fonts": null` por:

```json
"fonts": { "body": "dm-sans", "maxFilesPerStore": 2, "maxBytesPerStore": 102400 }
```

No `size.ts`, a conferência de fontes, quando ligada:

- Cada `.woff2` do build tem de casar com `^<id>-latin-wght-normal(-[\w-]+)?\.woff2$` (o sufixo é o hash do Vite), com `<id>` na lista `FONTS` de `@foodflow/contracts`. Um arquivo que não casa é erro (pega Roboto ou Material Icons de volta).
- A fonte `body` tem de existir.
- Para cada outra fonte: o arquivo dela mais o da `body` ≤ `maxBytesPerStore`, e 2 ≤ `maxFilesPerStore`. A mensagem de erro diz a fonte e a soma.
- O relatório impresso ganha uma linha por fonte com a soma com a `body`.

Se o `tools/` não puder importar `@foodflow/contracts` (depcruise ou tsconfig), escreva os ids no `budget.json` (`"ids": [...]`) e um teste em `tools/perf/size.test.ts` que confira que batem com `FONTS`. Diga no relatório qual caminho tomou.

A linha de base do JS **não** muda nesta tarefa. Se o JS da primeira carga crescer (os ícones SVG entram no bundle), ele tem de caber no `max` atual.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| F1 | `npm run build -w @foodflow/loja` e `npm run perf:size` | Passa; 7 arquivos `.woff2`, todos `*-latin-wght-normal*`; nenhum Roboto nem Material Icons; o JS cabe no `max` |
| F2 | `size.test.ts`: fixture com a `body` e duas fontes · uma fonte acima do limite · um `roboto-*.woff2` · sem a `body` | Passa · erro com a soma · erro com o nome do arquivo · erro |
| F3 | `fonts.test.ts`: lê o `fonts.css` | Um `@font-face` por id de `FONTS`; o `font-family` de cada um é o `label` + `' Variable'`; todos com `font-display: swap` |
| F4 | `grep` dos ícones (acima) | Nenhuma ligadura |
| F5 | `dist/spa/index.html` e os `.css` do build | Nenhuma referência a `fonts.googleapis.com`, `fonts.gstatic.com`, `Roboto` ou `Material Icons` |
| F6 | `npm run dev`, loja com o tema padrão, aba Rede | Carregam só `bricolage-grotesque-…` e `dm-sans-…` (o Bricolage só quando a 003c usar `--ff-font-display`; até lá, só a DM Sans) |
| F7 | `npm test` e `npm run e2e` | Passam sem mudança |

### Testes que mudam

Nenhum. Os testes de tela não procuram ícone por texto (conferido na escrita: nenhum `getByText` com `close`, `add` etc. em `apps/loja/src/__tests__` e `e2e/tests`).

## Fora do escopo

- Usar `--ff-font-display` e a tipografia do Balcão nas telas (003c).
- Lighthouse (`loja/aceite-balcao`).
- O admin, que continua com Roboto e Material Icons.

## Ao terminar

Relatório da etapa 5: F1 a F7, um a um, com a saída do `perf:size`. Commit local, sem push.
