# Spec 003 — tarefas

Fonte da verdade: [`../003-loja-standard.md`](../003-loja-standard.md) (v1). O gabarito é a [Spec 000](../000-base-ponta-a-ponta.md). **Se uma tarefa e a spec divergirem, vale a spec**, exceto nos ajustes listados abaixo.

Regra para quem executa (Sonnet ou Haiku): uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções que ela cita. Se precisar inventar estrutura que não está na tarefa nem nas specs, pare e pergunte.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

O CI reprova o PR com arquivo fora do Prettier; para corrigir, use `npx prettier --write <arquivo>`. Nas tarefas que pedem o e2e, rode também `npm run e2e` (precisa do Postgres do devcontainer).

Numeração: uma sequência só para a spec inteira. Esta página cobre a fatia **003a** (T01–T04) e as duas tarefas que o roteiro põe logo depois dela (T05 e T06; [`ROADMAP.md`](../../ROADMAP.md), Marco 1, item 1). O status de cada tarefa fica no ROADMAP. A 003b e a 003c ganham tarefas quando chegarem a vez delas.

## Fatia 003a — Núcleo da loja (`packages/store-core`)

**É mudança de lugar, não de comportamento.** Nenhum teste muda de asserção; só mudam caminhos de import. A loja fica idêntica, e o e2e do montador passa sem mudança.

| # | Tarefa | Depende de | Modelo | Revisão Opus |
|---|---|---|---|---|
| [T01](tarefa-01.md) | Pacote `packages/store-core` vazio e as regras do dependency-cruiser, com testes | — | Sonnet | ✔ |
| [T02](tarefa-02.md) | Apoio de testes compartilhado (`/testing`), `format.ts` e `menu.ts` | T01 | Haiku | |
| [T03](tarefa-03.md) | `usePizzaBuilder` e o carrinho | T02 | Haiku ou Sonnet | |
| [T04](tarefa-04.md) | `storefront`, `useAddToCart`, docs e o aceite da 003a | T03 | Sonnet | |

Sequenciais: cada uma mexe nos mesmos imports da loja.

## Depois da 003a

| # | Tarefa | Depende de | Modelo | Revisão Opus |
|---|---|---|---|---|
| [T05](tarefa-05.md) | Carrinho persistente no aparelho | T04 | Sonnet | ✔ |
| [T06](tarefa-06.md) | Nome do produto num lugar só, com lint (decisão 82) | — | Haiku | |

A T06 não depende de nada e pode andar em paralelo com qualquer outra.

## Ajustes em relação à spec 003

1. **Sem separar regra pura e composable (4.2).** A spec sugere `state.ts` + `use-pizza-builder.ts`. A 003a só muda de lugar: o `usePizzaBuilder` vai inteiro, como está. Os testes dele já rodam sem montar componente. Separar fica para quando um front Custom precisar.
2. **Os nomes dos arquivos não mudam.** `usePizzaBuilder.ts` continua `usePizzaBuilder.ts`, para o git mostrar o PR como renomeação e a revisão ficar no diff dos imports.
3. **Estrutura final:**

   ```
   packages/store-core/
     package.json
     tsconfig.json
     src/
       index.ts                       a única entrada pública
       format.ts
       pizza-builder/menu.ts
       pizza-builder/usePizzaBuilder.ts
       pizza-builder/useAddToCart.ts
       cart/cart.ts
       storefront/storefront.ts
     test/                            os testes que vieram da loja
     testing/                         apoio de testes, exportado como @foodflow/store-core/testing
       index.ts
       catalog-fixture.ts
       fake-api.ts
   ```

4. **Imports relativos com `.js`.** O pacote compila com o `tsconfig.base.json` (NodeNext), como o `pizza-pricing`: `import { formatCents } from './format.js'`. A loja usa imports sem extensão; ao mover, acrescente o `.js`.
5. **`@foodflow/store-core/testing`.** O cardápio de teste (`DEMO_CATALOG`) e o fetch falso (`fakeApi`, `json`, `apiError`) são usados pelos testes do pacote e pelos da loja. Eles moram no pacote, numa entrada só para testes. O `mountPage` e os seletores ficam na loja, porque montam tela.
6. **`zod` entra na lista do 4.3** a partir da T05, que valida o carrinho salvo no aparelho.
7. **Carrinho persistente e nome do produto (T05, T06)** não estão na spec 003. Vieram do roteiro (decisão 80) e da decisão 82.
