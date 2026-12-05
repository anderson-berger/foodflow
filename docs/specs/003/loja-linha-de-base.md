# `loja/linha-de-base` — Orçamento de tamanho da loja, medido no CI

> Spec [003](../003-loja-standard.md) v2: seção 9 · Decisões 69 e 126 · Depende de: nada · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-linha-de-base` · Commit: `feat(tools): orçamento de tamanho da loja no CI (loja/linha-de-base)`
> Escrita contra a `main` em `ddaca8f`.

## Objetivo

Medir o JavaScript que a loja baixa na primeira visita a `/` e as fontes do build, fixar a linha de base de hoje e reprovar o CI quando a loja passar do limite. Toda tarefa da 003b e da 003c passa por esse teste: é o que impede o visual novo de engordar a loja sem ninguém ver.

## O que é medido

- **JS da primeira carga de `/` (gzip):** o chunk de entrada e os imports estáticos dele, mais o chunk da rota `/` (`src/pages/StorePage.vue`, importado de forma dinâmica pelo `router/routes.ts`) e os imports estáticos dele, cada arquivo contado uma vez. O tamanho de cada um é o `zlib.gzipSync` com nível 9. CSS, imagens e os chunks das outras rotas não entram.
- **Fontes:** todo `.woff2` do build, com o tamanho em bytes. Nesta tarefa, só **relata**: hoje a loja ainda carrega Roboto e Material Icons, e o limite de fontes (2 arquivos, 100 KB) só passa a valer com a `loja/fontes-icones`.

O caminho dos chunks vem do manifesto do Vite. Ligue o manifesto no build da loja:

```ts
// apps/loja/quasar.config.ts, dentro de extendViteConf
config.build = { ...config.build, manifest: true };
```

O manifesto sai em `apps/loja/dist/spa/.vite/manifest.json`. A entrada é o item com `isEntry: true`; a rota `/` é o item com a chave `src/pages/StorePage.vue`. Se o Quasar gerar as chaves com outro prefixo, procure pela chave que **termina** em `src/pages/StorePage.vue`, e diga isso no relatório.

## Arquivos

```
tools/perf/size.ts               novo: medição e conferência
tools/perf/size.test.ts          novo
tools/perf/fixtures/dist/        novo: um build de mentira para o teste (manifesto, 3 a 4 .js pequenos e 1 .woff2)
tools/perf/budget.json           novo: os limites
apps/loja/quasar.config.ts       manifesto ligado
package.json                     script perf:size
.github/workflows/ci.yml         passo depois do build
```

## Contrato

**`tools/perf/budget.json`**:

```json
{
  "loja": {
    "firstLoadJsGzipBytes": { "baseline": 0, "max": 0 },
    "fonts": null
  }
}
```

- `baseline` é o valor medido nesta tarefa, no build da `main`. `max` é `Math.ceil(baseline * 1.15)` (spec, seção 9).
- `fonts: null` quer dizer "só relata". A `loja/fontes-icones` troca por `{ "maxFiles": 2, "maxBytes": 102400 }` e diz como agrupar os arquivos por fonte.

**`tools/perf/size.ts`**, no mesmo padrão do `tools/lint/colors.ts` (funções exportadas para o teste e o bloco `if (process.argv[1] === fileURLToPath(import.meta.url))` para a linha de comando):

```ts
export interface Manifest { [key: string]: { file: string; isEntry?: boolean; imports?: string[]; dynamicImports?: string[] } }

/** Os arquivos .js da primeira carga de `/`, sem repetição, na ordem em que foram achados. */
export function firstLoadFiles(manifest: Manifest, routeKey: string): string[];

export interface SizeReport {
  firstLoadJsGzipBytes: number;
  firstLoadFiles: { file: string; gzipBytes: number }[];
  fonts: { file: string; bytes: number }[];
}
export function measure(distDir: string): SizeReport;

/** Mensagens de erro; vazio quando passa. */
export function check(report: SizeReport, budget: Budget['loja']): string[];
```

Uso: `node tools/perf/size.ts apps/loja/dist/spa`. Imprime uma tabela curta (cada arquivo da primeira carga, o total, o limite e as fontes) e sai com código 1 se `check` devolver erro. A mensagem de erro diz o valor, o limite e o arquivo a editar se o aumento for intencional (`tools/perf/budget.json`, com decisão no PR).

**`package.json` (raiz):** `"perf:size": "node tools/perf/size.ts apps/loja/dist/spa"`.

**CI:** em `.github/workflows/ci.yml`, logo depois de `- run: npm run build`, acrescente `- run: npm run perf:size`.

## Como fixar a linha de base

1. `npm run build -w @foodflow/loja` na `main` sem mudança de código (só com o manifesto ligado).
2. `node tools/perf/size.ts apps/loja/dist/spa` com o `budget.json` zerado: ele falha e imprime o total.
3. Grave o total em `baseline` e `Math.ceil(total * 1.15)` em `max`.
4. Rode de novo: passa.

Ponha no relatório e na mensagem do PR o total, a lista de arquivos da primeira carga e as fontes de hoje.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| P1 | `firstLoadFiles` no manifesto da fixture: entrada → `a.js` (estático), rota → `b.js` (estático), `a.js` e `b.js` importam `shared.js` | Entrada, `a.js`, rota, `b.js` e `shared.js`, cada um uma vez |
| P2 | Manifesto com outra rota em `dynamicImports` da entrada | O chunk da outra rota não entra |
| P3 | Manifesto sem a chave da rota | Erro que diz a chave procurada |
| P4 | `measure` na fixture | O total é a soma dos gzip de cada arquivo (confira com `gzipSync` no teste); as fontes trazem o `.woff2` da fixture |
| P5 | `check` com o total igual ao `max` · um byte acima | Passa · uma mensagem com o valor e o limite |
| P6 | `check` com `fonts: null` e fontes no relatório | Passa |
| P7 | `npm run build && npm run perf:size` na branch | Passa, com a linha de base gravada |

### Testes que mudam

Nenhum.

## Fora do escopo

- O limite de fontes (`loja/fontes-icones`).
- Lighthouse, LCP e CLS (`loja/aceite-balcao`, decisão 126).
- O admin: o orçamento é da loja.

## Ao terminar

Relatório da etapa 5: P1 a P7, um a um, com o total medido. Commit local, sem push.
