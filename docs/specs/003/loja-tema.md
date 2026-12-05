# `loja/tema` — `deriveTheme`, tokens do Balcão e o tema aplicado na loja

> Spec [003](../003-loja-standard.md) v2: seções 6.1, 6.2 e 6.5 · Decisões 66, 77, 123 e 125 · Depende de: nada · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/loja-tema` · Commit: `feat(loja): tema do restaurante aplicado pela deriveTheme (loja/tema)`
> Escrita contra a `main` em `ddaca8f`.

## Objetivo

A loja passa a usar o tema que o restaurante gravou na Aparência (spec 007). Uma função pura no `store-core`, a `deriveTheme`, transforma os 4 tokens em variáveis CSS; um teste confere o contraste AA de toda combinação das listas. O `tokens.css` passa a ter os tokens de sistema do Balcão, e os nomes antigos ficam como apelidos: as telas de hoje já mudam de cor sem mudar de código.

## Arquivos

```
packages/store-core/src/theme/color.ts            novo: mix, contrastRatio
packages/store-core/src/theme/deriveTheme.ts      novo
packages/store-core/src/index.ts                  exporta deriveTheme, contrastRatio, THEME_SYSTEM_COLORS
packages/store-core/test/theme.test.ts            novo
apps/loja/src/css/tokens.css                      reescrito (Balcão + apelidos)
apps/loja/src/modules/store/applyTheme.ts         novo
apps/loja/src/App.vue                             aplica o tema
apps/loja/src/__tests__/theme.test.ts             novo
```

## Contrato

**`theme/color.ts`**:

```ts
/** Mistura canal a canal em sRGB: c + (alvo − c) × t, arredondado. Hex `#RRGGBB` maiúsculo. */
export function mix(hex: string, target: string, t: number): string;
/** Razão de contraste WCAG 2.x entre duas cores `#RRGGBB`. */
export function contrastRatio(a: string, b: string): number;
```

A luminância segue a fórmula que está no teste do `packages/contracts/test/appearance.test.ts`. Não mude aquele teste; ele continua com a cópia dele.

**`theme/deriveTheme.ts`**:

```ts
import { BACKGROUNDS, FONTS, PRIMARY_COLORS, type ThemeTokens } from '@foodflow/contracts';

/** As cores de sistema que a deriveTheme precisa para o teste de contraste (spec 003, 6.1). */
export const THEME_SYSTEM_COLORS = { surface: '#FFFFFF', ink: '#1C1A17' } as const;

export function deriveTheme(tokens: ThemeTokens): Record<`--ff-${string}`, string>;
```

Devolve exatamente estas chaves:

| Chave | Valor |
|---|---|
| `--ff-primary` | Hex da cor da lista |
| `--ff-primary-hover` | `mix(primária, '#000000', 0.2)` |
| `--ff-primary-pressed` | `mix(primária, '#000000', 0.4)` |
| `--ff-primary-soft` | `mix(primária, '#FFFFFF', 0.88)` |
| `--ff-on-primary` | `#FFFFFF` |
| `--ff-background` | Hex do fundo da lista |
| `--ff-font-display` | `'<Nome> Variable', system-ui, sans-serif` (o nome é o `label` da lista de fontes; é o nome de família que o `@fontsource-variable` registra) |
| `--ff-radius-xs`, `-md`, `-lg`, `-xl`, `-pill` | Tabela da seção 6.2 da spec, em `px` |

Um id que não está na lista lança erro (não deveria acontecer: o `PublicStore` já valida).

**`applyTheme.ts`** (na loja):

```ts
export function applyTheme(vars: Record<string, string>, el: HTMLElement = document.documentElement): void;
```

Chama `el.style.setProperty` para cada chave.

**`App.vue`**: um `watch` no `useStorefrontStore().store?.appearance.theme`, com `immediate: true`, que chama `applyTheme(deriveTheme(theme ?? DEFAULT_THEME))`.

## `tokens.css`

Reescreva o arquivo com três blocos, nesta ordem, e o comentário do topo atualizado (decisões 66 e 77, spec 003 seção 6):

1. **Tema padrão:** as chaves da `deriveTheme(DEFAULT_THEME)` escritas à mão, para a loja ter cor antes de carregar e na loja não encontrada. Um teste confere que batem com a função (T6).
2. **Sistema (Balcão):**

   | Variável | Valor |
   |---|---|
   | `--ff-paprika`, `--ff-paprika-soft` | `#C8441D`, `#FBE4D9` |
   | `--ff-saffron` | `#F2B33D` |
   | `--ff-surface`, `--ff-surface-sunken` | `#FFFFFF`, `#EDE8E0` |
   | `--ff-ink`, `--ff-ink-2`, `--ff-ink-3` | `#1C1A17`, `#5C564E`, `#6E675E` |
   | `--ff-line`, `--ff-field-border` | `#E2DCD2`, `#8C857B` |
   | `--ff-error`, `--ff-error-soft` | `#B3261E`, `#FBE3E1` |
   | `--ff-info` | `#2B5BA8` |
   | `--ff-success`, `--ff-success-soft` | `#1E6B47`, `#E3EFE7` (fixos: "aberto" fica verde com qualquer tema) |
   | `--ff-photo-pizza`, `--ff-photo-drink`, `--ff-photo-sweet` | `#F3DFCB`, `#DCEAE1`, `#F2DEDB` |
   | `--ff-font-body` | `'DM Sans Variable', system-ui, sans-serif` |
   | `--ff-space-1` a `--ff-space-8` | 4, 8, 12, 16, 24, 32, 48, 64 px |
   | `--ff-shadow-sm`, `-md`, `-lg` | `0 1px 2px rgb(28 26 23 / 8%)`, `0 4px 12px rgb(28 26 23 / 12%)`, `0 -8px 24px rgb(28 26 23 / 16%)` |
   | `--ff-duration-state`, `-layer`, `-price` | 150 ms, 240 ms, 320 ms |
   | `--ff-color-crust` e `--ff-flavor-fallback-1` a `-8` | Como estão hoje (o desenho da pizza) |
   | `--q-primary` | `var(--ff-primary)` |

3. **Apelidos (spec 6.5)**, com o comentário "Apagados na `loja/aceite-balcao`":

   | Nome antigo | Aponta para |
   |---|---|
   | `--ff-color-primary`, `--ff-color-on-primary` | `--ff-primary`, `--ff-on-primary` |
   | `--ff-color-background` | `--ff-background` |
   | `--ff-color-header` | `--ff-primary-soft` |
   | `--ff-color-surface` | `--ff-surface` |
   | `--ff-color-text`, `--ff-color-text-muted` | `--ff-ink`, `--ff-ink-2` |
   | `--ff-color-border` | `--ff-line` |
   | `--ff-color-dark`, `--ff-color-on-dark` | `--ff-ink`, `--ff-surface` |
   | `--ff-color-badge-background`, `--ff-color-badge-text` | `--ff-saffron`, `--ff-ink` |
   | `--ff-color-open-background`, `--ff-color-open-text` | `--ff-success-soft`, `--ff-success` |
   | `--ff-color-closed-background`, `--ff-color-closed-text` | `--ff-error-soft`, `--ff-error` |
   | `--ff-color-soldout-background`, `--ff-color-soldout-text` | `--ff-surface-sunken`, `--ff-ink-2` |

   Os pares novos passam no AA (conferido na escrita desta tarefa): Tinta sobre Açafrão 9,3:1, Sucesso sobre o claro 5,5:1, Erro sobre o claro 5,4:1, Tinta 2 sobre Afundado 6,0:1.

Nenhum outro arquivo da loja muda de CSS nesta tarefa. Se alguma tela ficar ilegível com os apelidos, relate; não ajuste a tela.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| T1 | Para cada cor × cada fundo das listas: branco sobre `primary`, `primary-hover` e `primary-pressed` | ≥ 4,5:1 |
| T2 | Idem: `primary` sobre o fundo e sobre `THEME_SYSTEM_COLORS.surface` | ≥ 4,5:1 |
| T3 | Idem: `primary` e `THEME_SYSTEM_COLORS.ink` sobre `primary-soft` | ≥ 4,5:1 |
| T4 | `deriveTheme(DEFAULT_THEME)` | `#1E6B47`, `#185639`, `#12402B`, `#E4EDE9`, `#FFFFFF`, `#F6F3EE`, `'Bricolage Grotesque Variable', system-ui, sans-serif`, raios 6/12/16/24/999 px |
| T5 | Raio `reto` · `suave` | 2/4/4/8/4 px · 4/8/12/16/999 px |
| T6 | O bloco 1 do `tokens.css` | Igual à `deriveTheme(DEFAULT_THEME)` (o teste lê o arquivo) |
| T7 | `contrastRatio('#1E6B47', '#FFFFFF')` · `mix('#1E6B47', '#000000', 0.2)` | Entre 6,4 e 6,5 · `#185639` |
| T8 | `deriveTheme` com uma cor fora da lista (via `as`) | Lança erro |
| T9 | Loja: `StorePage` montada com o `fakeApi` e o tema `anil` / `creme` / `reto` | `document.documentElement.style.getPropertyValue('--ff-primary')` é `#2C3D8D`; `--ff-background` é `#FAF5EF`; `--ff-radius-md` é `4px` |
| T10 | Loja: antes de a loja carregar | As variáveis do `style` vêm do `DEFAULT_THEME` |
| T11 | `npm run lint` | Passa: as cores literais só estão no `tokens.css` (o `store-core` não passa pelo lint de cores, e as cores dele vêm das listas ou de `#000000` e `#FFFFFF`) |
| T12 | `npm run e2e` | Passa sem mudança |

Os testes T1 a T3 dizem, na mensagem de falha, a cor, o fundo, o par e a razão.

### Testes que mudam

Nenhum. Se um teste de tela da loja procurar por cor ou classe e quebrar, pare e relate.

## Fora do escopo

- As fontes e os `@font-face` (`loja/fontes-icones`): até lá, `--ff-font-display` aponta para uma família que ainda não carrega, e vale a reserva `system-ui`. Nenhuma tela usa a variável ainda.
- Usar as variáveis novas nas telas (003c).
- Apagar os apelidos (`loja/aceite-balcao`).
- Mudar as listas em `packages/contracts`.

## Ao terminar

Relatório da etapa 5: T1 a T12, um a um, e um print da página da loja com o tema padrão e com `anil`/`creme`/`reto` (no dev, gravado pela Aparência do admin). Commit local, sem push.
