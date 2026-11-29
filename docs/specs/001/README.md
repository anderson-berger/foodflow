# Spec 001 — tarefas

Fonte da verdade: [`../001-catalogo-montador.md`](../001-catalogo-montador.md) (v2). O gabarito é a [Spec 000](../000-base-ponta-a-ponta.md) (v3.5), com o módulo Unidades como referência. Cada tarefa aponta para as seções da spec em vez de copiá-las. **Se uma tarefa e a spec divergirem, vale a spec**, exceto nos ajustes listados abaixo.

Regra para quem executa (Sonnet): uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções que ela cita. Se precisar inventar estrutura que não está na tarefa nem nas specs, pare e pergunte.

Numeração: as tarefas seguem uma sequência só para a spec inteira. A 001a vai de T01 a T05; a 001b e a 001c continuam a partir da T06 quando forem quebradas.

## Fatia 001a — Motor de preço e leitura pública

| # | Tarefa | Depende de | Revisão Opus |
|---|---|---|---|
| [T01](tarefa-01.md) | Migration `pizza_catalog`, `schema.sql`, `types.ts`, testes de constraint | 000/T02 | ✔ |
| [T02](tarefa-02.md) | Contratos `pizza.ts` e erros `422` em `errors.ts` | 000/T03 | |
| [T03](tarefa-03.md) | Pacote `packages/pizza-pricing` (`quotePizza`, rótulos), P1–P19, regras do dependency-cruiser | T02 | |
| [T04](tarefa-04.md) | Escrita do catálogo para seed e testes; `dev:seed` do `forno-alto` | T01, T02, 000/T05 | |
| [T05](tarefa-05.md) | Módulo `pizza-catalog`: rotas públicas de catálogo e quote, Q1–Q6 | T03, T04, 000/T10 | ✔ |

A T01 e a T02 podem andar em paralelo, e a T03 em paralelo com a T04.

**A 001a só começa depois da T10 da 000**, porque a T05 reaproveita a resolução de host do `by-host`. Até lá, só a T01, a T02 e a T03 podem ser adiantadas.

## Ajustes em relação à spec 001

1. **Resolução de host compartilhada (T05).** A T10 da 000 resolve host → tenant dentro do módulo Unidades, e a regra `module-internals-are-private` impede que outro módulo use isso. A T05 extrai essa resolução para `platform/http/public-tenant.ts` e o schema do host para `packages/contracts/src/public.ts`, sem mudar o comportamento (o U6 continua verde).
2. **Gravação do catálogo nasce na 001a (T04).** A spec põe o CRUD na 001b, mas o seed e os testes de API da 001a precisam inserir catálogo. A T04 cria um único `insertPizzaCatalog(tx, data)` no repositório. A 001b não o substitui: ela usa as funções de CRUD por entidade dela, e esse insert continua servindo ao seed e aos testes.

## Pendências que bloqueiam

Nenhuma. A spec 001 v2 foi aprovada em 29/11/2026, com as decisões 58–61 e as regras de produto da 6.3 e da 6.4.

A única dependência externa é a da tabela acima: a T05 espera a T10 da 000.
