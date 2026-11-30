# T03 — Pacote `pizza-pricing`

> Spec 001: seções 5 (inteira), 7 (P1–P19), 9 (estrutura e regras de dependência), decisão 58 · Depende de: T02 · Revisão Opus: não

## Objetivo

Uma função pura que recebe o catálogo público e um item de pizza e devolve o quote ou o primeiro erro da ordem de 5.2. É o mesmo código que a API e a loja vão usar.

## Arquivos

```
packages/pizza-pricing/package.json        "@foodflow/pizza-pricing", type module, exports "./src/index.ts";
                                           única dependência: "@foodflow/contracts"
packages/pizza-pricing/tsconfig.json       copiar o de packages/contracts
packages/pizza-pricing/src/index.ts        export { quotePizza, type QuoteResult } e divHalfUp
packages/pizza-pricing/src/quote.ts        quotePizza (5.1 e 5.2)
packages/pizza-pricing/src/labels.ts       fractionLabel(k) e summary(...) (5.3)
packages/pizza-pricing/src/math.ts         divHalfUp(a, b)
packages/pizza-pricing/test/fixture.ts     catálogo dos testes P da seção 7 (não o seed da 7.1) como PublicPizzaCatalog
                                           literal, com UUIDs fixos e color: null em todos os sabores
packages/pizza-pricing/test/quote.test.ts  P1–P19
packages/pizza-pricing/test/labels.test.ts
tsconfig.json (raiz)                       + reference para packages/pizza-pricing
vitest.config.ts                           + projeto "pizza-pricing" (root packages/pizza-pricing, include test/**/*.test.ts)
.dependency-cruiser.cjs                    + regras abaixo
tools/depcruise/rules.test.ts              + um caso por regra nova (fixtures em tools/depcruise/fixtures)
docs/specs/000-base-ponta-a-ponta.md       seção 4: + linha de packages/pizza-pricing na tabela de dependências
package-lock.json                          regenerado DENTRO do devcontainer
```

## Assinatura

```ts
import type { PizzaErrorCode, PizzaItemInput, PizzaQuote, PublicPizzaCatalog } from '@foodflow/contracts';

export type QuoteResult =
  | { ok: true; quote: PizzaQuote }
  | { ok: false; error: PizzaErrorCode; details?: Record<string, unknown> };

export function quotePizza(catalog: PublicPizzaCatalog, input: PizzaItemInput): QuoteResult;
```

## Detalhes

- **O catálogo recebido só tem itens ativos.** "Não existe ou está inativo" é, para a função, "não está no catálogo". Um grupo sem nenhuma opção no catálogo não existe para a regra 13.
- **Ordem de 5.2 literal.** Escreva uma verificação por bloco, na ordem da tabela, cada uma com um comentário com o número dela. Nada de juntar verificações "para otimizar".
- **Só aritmética inteira.** `divHalfUp(a, b) = Math.floor((2 * a + b) / (2 * b))`. Nenhum `/` solto nem `Math.round` no cálculo de preço. Um teste de `divHalfUp` cobre `(5, 2) = 3`, `(4, 3) = 1`, `(800, 3) = 267` e `(20470, 3) = 6823`.
- **Regra 13.** Conte as opções **distintas** por grupo: uma opção com `fractions: [0, 1]` conta 1.
- **`quote.options`**, na ordem da entrada:
  - `fractions` vira `null` quando a opção é da pizza inteira;
  - `priceCents` já sai com `full`/`proportional` aplicado, e `m` é o tamanho de `fractions`.
- **`quote.fractions`** ordenado por `position`. `label` vem de `fractionLabel(k)`: `"Inteira"` para k = 1 e `"1/k"` nos outros casos.
- **`summary`** (5.3):
  - os sabores aparecem na ordem da menor posição de cada um;
  - a fração é `n/k` simplificada pelo MDC (`2/4` → `1/2`);
  - os itens são separados por `" · "`;
  - com um sabor só (k = 1 ou o mesmo sabor em todas as frações), o texto é `"<Nome> (inteira)"`.
- **`notes`** não entra no cálculo nem no quote. A `color` do sabor também não.
- **Pacote puro.** Sem I/O, sem `Date` e sem `throw` para erro de regra. Um `throw` só acontece em bug, por exemplo um sabor cujo `tierId` não existe no catálogo, o que o servidor nunca monta.

## Regras novas do dependency-cruiser

| Nome | Regra |
|---|---|
| `pizza-pricing-only-contracts` | `packages/pizza-pricing` só importa `packages/contracts` (pelo caminho ou por `@foodflow/contracts`) e `zod` (os testes do pacote ficam de fora, como em `contracts-only-zod`) |
| `contracts-only-zod` | sem mudança. Confirme que `@foodflow/contracts` não pode importar `@foodflow/pizza-pricing` |

A regra `frontends-no-backend` não muda: ela não bloqueia `pizza-pricing`. Na tabela da seção 4 da 000, mude a linha `apps/admin, apps/loja` para "Pode importar: `packages/contracts`, `packages/api-client`, `packages/pizza-pricing`".

## Critérios de aceite

- P1–P19 passam contra o `fixture.ts`. P7 e P17 alteram uma cópia do fixture (`structuredClone`), nunca o original.
- `labels.test.ts`: k = 1, 2, 3 e 4; o agrupamento de P3; `[A, B, A, B]` → `"1/2 A · 1/2 B"`.
- `npm run depcruise` verde; os casos novos em `tools/depcruise` provam que `pizza-pricing` → `packages/db` falha.
- `npm run typecheck` verde com o pacote novo referenciado.

## Fora do escopo

Carregar o catálogo do banco e as rotas (T05).
