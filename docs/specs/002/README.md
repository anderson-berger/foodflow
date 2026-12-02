# Spec 002 — tarefas

Fonte da verdade: [`../002-hardening-sessao-isolamento.md`](../002-hardening-sessao-isolamento.md) (v1). **Se uma tarefa e a spec divergirem, vale a spec.**

Regra para quem executa (Sonnet): uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções que ela cita. Se precisar inventar estrutura que não está na tarefa nem nas specs, pare e pergunte.

Antes de cada commit, rode `npm run format:check`, `npm run lint`, `npm run typecheck` e os testes.

**Nada desta spec entra antes da demonstração do montador.**

| # | Tarefa | Prioridade | Depende de | Revisão Opus |
|---|---|---|---|---|
| [T01](tarefa-01.md) | Teste genérico de outro tenant nas FKs compostas, descobertas pelo `pg_catalog` | Média | — | |
| [T02](tarefa-02.md) | `config.ts` exige cookie `Secure` e `__Host-` em stage e prod | Alta | — | |
| [T03](tarefa-03.md) | Token novo ao trocar de empresa (decisão 65) | Média | — | ✔ |
| [T04](tarefa-04.md) | ADR-001: tema por loja só com tokens validados (decisão 66) | Média | — | |

As quatro são independentes e podem andar em paralelo. Ordem sugerida: T02 → T01 → T03 → T04. A T02 é a menor e protege o primeiro deploy. A T04 precisa estar pronta antes da fatia de tema por loja.

## Ajustes em relação ao pedido original

1. **Tarefa A virou a T01, com outro escopo.** O pedido era converter FKs simples em compostas e criar uma regra no lint de migrations. A conferência (spec, 3.1) mostrou que as 8 FKs entre tabelas de tenant já são compostas, e que o guardrail G2 já reprova FK simples direto no `pg_catalog`, o que é mais forte que uma regra do squawk. Sobrou provar no banco que um id de outro tenant é recusado em cada FK, com um teste que descobre as FKs sozinho. Por isso a prioridade caiu de alta para média.
2. **Geração genérica com um mapa de valores fixos (T01).** Gerar a linha de teste sem nenhum dado escrito à mão esbarra em CHECKs de lista (hoje `tenant_memberships.role` e `pizza_flavors.category`) e em FKs para tabelas globais (`tenants`, `accounts`). A T01 usa valores genéricos por tipo, um mapa explícito para essas colunas e criação fixa só das duas globais (escolha de 01/12/2026).

## Pendências que bloqueiam

Nenhuma. A seção 5 da spec lista o que fica para a spec de pedidos e KDS, incluindo um requisito obrigatório (5.1).
