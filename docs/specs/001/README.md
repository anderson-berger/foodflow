# Spec 001 — tarefas

Fonte da verdade: [`../001-catalogo-montador.md`](../001-catalogo-montador.md) (v3). O gabarito é a [Spec 000](../000-base-ponta-a-ponta.md) (v3.5), com o módulo Unidades como referência. Cada tarefa aponta para as seções da spec em vez de copiá-las. **Se uma tarefa e a spec divergirem, vale a spec**, exceto nos ajustes listados abaixo.

Regra para quem executa (Sonnet): uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções que ela cita. Se precisar inventar estrutura que não está na tarefa nem nas specs, pare e pergunte.

Antes de cada commit, rode `npm run format:check`, `npm run lint`, `npm run typecheck` e os testes. O CI reprova o PR com arquivo fora do Prettier; para corrigir, use `npx prettier --write <arquivo>`.

Numeração: as tarefas seguem uma sequência só para a spec inteira. A 001a vai de T01 a T05, a 001c de T06 a T11, e a 001b de T12 a T21.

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

## Fatia 001b — Cadastro no admin

| # | Tarefa | Depende de | Revisão Opus |
|---|---|---|---|
| [T12](tarefa-12.md) | Contratos do admin em `pizza.ts` e permissões `catalog.read` / `catalog.manage` | T02 | ✔ |
| [T13](tarefa-13.md) | API: catálogo completo do admin e configurações; matrizes de permissão e isolamento | T12, T05 | |
| [T14](tarefa-14.md) | API: tamanhos e faixas; preços completos (6.3), trava e limite | T13 | |
| [T15](tarefa-15.md) | API: sabores, grupos e opções; matrizes completas com as 13 rotas | T14 | |
| [T16](tarefa-16.md) | Admin: api-client, página `/cardapio/pizzas`, estado compartilhado e aba Tamanhos | T12 | |
| [T17](tarefa-17.md) | Admin: aba Faixas e preços (matriz) | T16 | |
| [T18](tarefa-18.md) | Admin: aba Sabores, com a cor | T16 | |
| [T19](tarefa-19.md) | Admin: aba Bordas e adicionais | T17 | |
| [T20](tarefa-20.md) | Admin: aba Regras, com exemplo calculado pelo `pizza-pricing` | T16 | |
| [T21](tarefa-21.md) | `docs/domains/catalogo.md` no fim da fatia | T12–T20 | |

A T12 passa pela revisão do Opus antes de qualquer outra tarefa da 001b (seção 10 da spec). Depois dela, a API (T13 → T14 → T15, em sequência, porque as três mexem no mesmo service e nas mesmas matrizes de teste) e o admin (T16) andam em paralelo: o admin testa com o api-client simulado e só precisa da API para o teste manual. Depois da T16, a T17, a T18 e a T20 podem andar em paralelo, cada uma no seu arquivo de aba; a T19 espera a T17, porque reusa a matriz de preços.

## Ajustes em relação à spec 001

1. **Resolução de host compartilhada (T05).** A T10 da 000 resolve host → tenant dentro do módulo Unidades, e a regra `module-internals-are-private` impede que outro módulo use isso. A T05 extrai essa resolução para `platform/http/public-tenant.ts` e o schema do host para `packages/contracts/src/public.ts`, sem mudar o comportamento (o U6 continua verde).
2. **Gravação do catálogo nasce na 001a (T04).** A spec põe o CRUD na 001b, mas o seed e os testes de API da 001a precisam inserir catálogo. A T04 cria um único `insertPizzaCatalog(tx, data)` no repositório. A 001b não o substitui: ela usa as funções de CRUD por entidade dela, e esse insert continua servindo ao seed e aos testes.
3. **Regras do montador num composable (T08).** A spec descreve o montador como tela; a quebra põe todas as regras em `usePizzaBuilder`, testável sem tela, para que a T09 e a T10 sejam só ligação de componentes.
4. **`details` no formato da 000 (T02, T05).** O `quotePizza` devolve `details` como objeto, mas o `AppError` e o api-client só aceitam `{ path, issue }[]` (seção 9 da 000, que vale sobre esta spec). A T05 converte no service; o `ErrorDetail` não muda. A T02 traz as mensagens dos 15 códigos novos.
5. **Apoio aos testes da loja (T06).** Um fixture único do catálogo (`DEMO_CATALOG`) e um jeito único de montar página (`mountPage`, `fakeApi`), usados da T07 à T10.
6. **`details` do `prices_incomplete` no formato da 000 (T14, T15).** A spec escreve `{ missing: [{ tierId?, itemId? }] }`, mas o formato da seção 9 da 000 vale (como no ajuste 4): um `{ path: 'tierId' | 'itemId', issue: <id> }` por pendência ao ativar um tamanho, e um `{ path: 'sizeId', issue: <id> }` por tamanho ativo sem preço ao gravar uma faixa ou uma opção.
7. **Trocar os preços também precisa cobrir os tamanhos ativos (T14, T15).** A spec lista três pontos de 6.3; o `PATCH` com `prices` de uma faixa ou de uma opção substitui todos os preços e, sem a mesma checagem da criação, deixaria um tamanho ativo sem preço. Ele ganha a mesma checagem.
8. **Opções ativas de grupos inativos contam em 6.3 (T14, T15).** Ativar um tamanho exige preço em todo item ativo, de qualquer grupo. Assim, reativar um grupo não precisa de checagem.
9. **Trava por tenant nas gravações de preço (T14).** Ativar um tamanho e criar uma faixa sem esse preço, ao mesmo tempo, passariam os dois. A trava (hoje `lockCatalog`; nas tarefas, `lockCatalogPrices`) usa um `pg_advisory_xact_lock` por tenant, sem tabela nova. Um `for update` nas linhas de `pizza_sizes` não serve: num tenant sem tamanho, não travaria nada.
10. **`sizeId` de `prices` inválido é `422 size_not_found` (T14, T15).** É uma referência dentro do body (decisão 59), com o código que já existe em 6.5.
11. **`minSelect` e `maxSelect` vão juntos no `PATCH` do grupo (T12).** Assim o Zod confere o par, e o check do banco nunca vira `500`. Nenhum código de erro novo.
12. **`PizzaSettings` com datas nulas (T12).** Com `version: 0` não há linha, então `createdAt` e `updatedAt` são `null`.
13. **Admin sem teste de componente (T16–T20).** O projeto `admin` do Vitest não tem DOM. As regras ficam em composables e funções puras testadas, e os `.vue` só ligam campos; o resto é teste manual, descrito em cada tarefa. Depois de cada gravação, o admin recarrega o catálogo inteiro, em vez de juntar versões à mão.
14. **Grupo que a loja não consegue atender (revisão da 001b).** A spec e as tarefas deixavam o admin gravar um grupo exigindo mais opções do que as ativas, e a loja parava de vender. A API recusa com `option_group_unsatisfiable` (spec, 6.3). A trava passou a cobrir também desativar opção e mudar o mínimo ou o ativo de um grupo. Para montar um grupo que exige 2 ou mais, crie as opções com o mínimo menor, ou com o grupo desativado.
15. **Entradas que viravam `500` (revisão da 001b).** O body com byte nulo é `400 validation_failed` em todas as rotas (`route.ts`), e o `version` das entradas tem teto de 2.147.483.646 (`contracts/src/version.ts`). Vale também para Unidades.

## Pendências que bloqueiam

**Banco de desenvolvimento (antes da T04):** o `dev-seed.test.ts` roda contra o banco de desenvolvimento e falha se houver dado criado à mão (hoje, a unidade "Anderson" no `forno-alto`). Limpe ou recrie o banco e rode o `dev:seed` antes da T04; a T04 manda parar se esse teste já falhar no início.

Fora isso, nenhuma. A v3 foi fechada em 30/11/2026, com as decisões 63 e 64 e as escolhas da comparação com o mockup (seed de demonstração, `nonna-verde` com a regra da média, tema único, repetição por contador e página da loja com o cardápio).
