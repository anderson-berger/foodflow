# Spec 001 — tarefas

Fonte da verdade: [`../001-catalogo-montador.md`](../001-catalogo-montador.md) (v3). O gabarito é a [Spec 000](../000-base-ponta-a-ponta.md) (v3.5), com o módulo Unidades como referência. Cada tarefa aponta para as seções da spec em vez de copiá-las. **Se uma tarefa e a spec divergirem, vale a spec**, exceto nos ajustes listados abaixo.

Regra para quem executa (Sonnet): uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções que ela cita. Se precisar inventar estrutura que não está na tarefa nem nas specs, pare e pergunte.

Antes de cada commit, rode `npm run format:check`, `npm run lint`, `npm run typecheck` e os testes. O CI reprova o PR com arquivo fora do Prettier; para corrigir, use `npx prettier --write <arquivo>`.

Numeração: as tarefas seguem uma sequência só para a spec inteira. A 001a vai de T01 a T05, a 001c de T06 a T11, e a 001b continua a partir da T12 quando for quebrada.

**Ordem: 001a → 001c → 001b** (decisão 64). O objetivo da semana de 30/11/2026 é a demonstração do montador, com o catálogo vindo do `dev:seed`.

Mockup: [`mockups/loja-e-montador.pdf`](mockups/loja-e-montador.pdf). Páginas 1 e 2: Forno Alto (referência de tela). Páginas 3 e 4: Nonna Verde (só a regra `average`; o tema por loja fica para a ADR-001).

## Fatia 001a — Motor de preço e leitura pública

| # | Tarefa | Depende de | Revisão Opus |
|---|---|---|---|
| [T01](tarefa-01.md) | Migration `pizza_catalog` (com a cor do sabor), `schema.sql`, `types.ts`, testes de constraint | 000/T02 | ✔ |
| [T02](tarefa-02.md) | Contratos `pizza.ts` (com `FlavorColor`) e erros `422` em `errors.ts` | 000/T03 | |
| [T03](tarefa-03.md) | Pacote `packages/pizza-pricing` (`quotePizza`, rótulos), P1–P19, regras do dependency-cruiser | T02 | |
| [T04](tarefa-04.md) | Gravação do catálogo; `DEMO_PIZZA_SEED` (7.1) no `dev:seed` dos dois tenants | T01, T02, 000/T05 | |
| [T05](tarefa-05.md) | Módulo `pizza-catalog`: rotas públicas de catálogo e quote, Q1–Q7 | T03, T04, 000/T10 | ✔ |

A T01 e a T02 podem andar em paralelo, e a T03 em paralelo com a T04. A T10 da 000 já está pronta, então nada da 001a está bloqueado.

## Fatia 001c — Montador na loja

| # | Tarefa | Depende de | Revisão Opus |
|---|---|---|---|
| [T06](tarefa-06.md) | Base da loja: api-client de pizza, Pinia, stores `storefront` e `cart`, cores e tema único | T02, T03 | |
| [T07](tarefa-07.md) | Página da loja com o cardápio de pizzas e a barra do carrinho | T06 | |
| [T08](tarefa-08.md) | `usePizzaBuilder` (regras do montador) e o desenho em SVG | T03, T06 | |
| [T09](tarefa-09.md) | Montador, passo 1: tamanho, sabores com contador, troca de tamanho | T07, T08 | |
| [T10](tarefa-10.md) | Montador, passo 2: borda, adicionais por fração e Adicionar | T09 | |
| [T11](tarefa-11.md) | Smoke E2E (E2, E3, celular) e roteiro da demonstração | T10, T05 | |

A T06 só depende de contratos e do pacote de preço; ela pode começar antes da T04 e da T05. A T07 e a T08 podem andar em paralelo. Para o teste manual das telas (T07, T09, T10), as rotas da T05 precisam estar prontas.

Caminho crítico para a demonstração: T02 → T03 → T06 → T08 → T09 → T10 → T11, com T01 → T04 → T05 em paralelo e precisando terminar antes do teste manual da T07.

## Ajustes em relação à spec 001

1. **Resolução de host compartilhada (T05).** A T10 da 000 resolve host → tenant dentro do módulo Unidades, e a regra `module-internals-are-private` impede que outro módulo use isso. A T05 extrai essa resolução para `platform/http/public-tenant.ts` e o schema do host para `packages/contracts/src/public.ts`, sem mudar o comportamento (o U6 continua verde).
2. **Gravação do catálogo nasce na 001a (T04).** A spec põe o CRUD na 001b, mas o seed e os testes de API da 001a precisam inserir catálogo. A T04 cria um único `insertPizzaCatalog(tx, data)` no repositório. A 001b não o substitui: ela usa as funções de CRUD por entidade dela, e esse insert continua servindo ao seed e aos testes.
3. **Regras do montador num composable (T08).** A spec descreve o montador como tela; a quebra põe todas as regras em `usePizzaBuilder`, testável sem tela, para que a T09 e a T10 sejam só ligação de componentes.
4. **`details` no formato da 000 (T02, T05).** O `quotePizza` devolve `details` como objeto, mas o `AppError` e o api-client só aceitam `{ path, issue }[]` (seção 9 da 000, que vale sobre esta spec). A T05 converte no service; o `ErrorDetail` não muda. A T02 traz as mensagens dos 15 códigos novos.
5. **Apoio aos testes da loja (T06).** Um fixture único do catálogo (`DEMO_CATALOG`) e um jeito único de montar página (`mountPage`, `fakeApi`), usados da T07 à T10.

## Pendências que bloqueiam

**Banco de desenvolvimento (antes da T04):** o `dev-seed.test.ts` roda contra o banco de desenvolvimento e falha se houver dado criado à mão (hoje, a unidade "Anderson" no `forno-alto`). Limpe ou recrie o banco e rode o `dev:seed` antes da T04; a T04 manda parar se esse teste já falhar no início.

Fora isso, nenhuma. A v3 foi fechada em 30/11/2026, com as decisões 63 e 64 e as escolhas da comparação com o mockup (seed de demonstração, `nonna-verde` com a regra da média, tema único, repetição por contador e página da loja com o cardápio).
