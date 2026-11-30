# Spec 000 — tarefas

Fonte da verdade: [`../000-base-ponta-a-ponta.md`](../000-base-ponta-a-ponta.md) (v3.6). Cada tarefa aponta para as seções da spec em vez de copiá-las; **se uma tarefa e a spec divergirem, vale a spec**, exceto nos ajustes de ordem listados abaixo.

Regra para quem executa (Sonnet): uma tarefa por sessão, um PR. Leia a tarefa inteira, depois só as seções da spec que ela cita. Se precisar inventar estrutura que não está na tarefa nem na spec, pare e pergunte.

| # | Tarefa | Depende de | Revisão Opus |
|---|---|---|---|
| [T01](tarefa-01.md) | Monorepo, devcontainer, lint, testes, CI básico | — | |
| [T02](tarefa-02.md) | Papéis do Postgres, migrations, tipos, guardrails G1–G6 | T01 | ✔ |
| [T03](tarefa-03.md) | Esqueleto da API: `initDb`, `createApp`, erros, `route()`, health | T01 | |
| [T04](tarefa-04.md) | `withTenant`, `withAccount`, `bindTenant`, isolamento I1–I9 | T02, T03 | ✔ |
| [T05](tarefa-05.md) | Hash de senha, CLI `tenant:create` e `dev:seed` | T04 | |
| [T06](tarefa-06.md) | Auth: sessões, limite de tentativas, rotas `/api/auth/*`, A1–A9 | T05 | ✔ |
| [T07](tarefa-07.md) | Autorização: `requirePermission`, escopo de unidade, Z1 | T06 | ✔ |
| [T08](tarefa-08.md) | Módulo Unidades + `outbox.append`, U1–U5, U7, Z2, Z3 | T07 | ✔ |
| [T09](tarefa-09.md) | Worker do outbox e disparo pela API, O1–O6 | T08 | ✔ |
| [T10](tarefa-10.md) | `GET /api/public/stores/by-host/:host`, U6 | T08 | |
| [T11](tarefa-11.md) | `packages/api-client` | T10 | |
| [T12](tarefa-12.md) | Admin (Quasar) | T11 | |
| [T13](tarefa-13.md) | Loja (Quasar) | T11 | |
| [T14](tarefa-14.md) | `e2e/serve.ts` + smoke E1 no CI | T12, T13 | |
| [T15a](tarefa-15a.md) | Runbook de bootstrap AWS + Neon (manual) | T14 | |
| [T15b](tarefa-15b.md) | Infra Serverless + deploy de stage | T15a + nome e domínios | ✔ |
| [T16](tarefa-16.md) | Deploy de prod por SHA | T15b | |
| [T17](tarefa-17.md) | Docs de domínio e guia de novo módulo | T14 | |

T10 pode andar em paralelo com T09; T12 e T13 em paralelo.

## Ajustes de ordem em relação à seção 16 da spec

A quebra revelou três dependências que a tabela da seção 16 não previa. Nenhuma muda comportamento; só move trabalho entre tarefas:

1. **Hash de senha vai para a T05** (não T06). O `tenant:create` grava `password_hash`, então precisa do scrypt antes da T06. A T06 só usa o módulo.
2. **`authz.ts` (constantes de papéis e permissões) vai para a T06** (não T07). O `GET /api/auth/me` devolve `permissions`, que sai de `ROLE_PERMISSIONS`. A T07 fica com `requirePermission` e o escopo de unidade.
3. **Z3 vai para a T08** (não T07). O Z3 testa endpoints de Unidades, que só existem na T08.

Além disso, a T04 cria a parte de `trigger.ts` que o `withTenant` usa (`WeakSet` + `AsyncLocalStorage`, esboço de 6.1); a T09 completa o arquivo com o middleware e o `WorkerTrigger`.

### Deploy adiado (30/11/2026, decisão 62)

A T15a está concluída: a entrega dela é o runbook, que ainda **não foi executado**. A execução, a T15b e a T16 ficam para quando for preciso publicar o sistema. Antes de executar o runbook, confira de novo telas, planos e preços, e decida quem cria as zonas de DNS (spec 13), que nem o runbook nem a lista de arquivos da T15b cobrem.

A **T17 passa a depender só da T14** e vem antes do deploy. Enquanto ele não acontece, o status das decisões de deploy continua Proposta.

## Decisões pendentes que bloqueiam tarefas

Resolvida em 28/11/2026: o `~/foodflow` substitui o `~/comanda`.

Resolvida em 29/11/2026: e-mail já cadastrado no `tenant:create` reaproveita a conta e só cria a membership, sem mudar a senha.

Resolvida em 29/11/2026: o mínimo do nome da unidade conta caracteres como o banco, não unidades UTF-16 como o `min()` do Zod (contrato da 10.2 atualizado).

Resolvida em 29/11/2026 (Decisão 47): os fronts usam Composition API (`<script setup lang="ts">`), e não Options API. A T12 e a T13 estão liberadas.

Resolvida em 29/11/2026: o `GET /api/auth/me` devolve também `memberships` (como o login). Sem isso, a tela `/empresa` do admin não teria a lista depois de recarregar a página (spec 7.3 atualizada).

Resolvida em 30/11/2026: o repositório continua privado, em GitHub Pro ou Team, sem aprovação obrigatória em prod, que esses planos não oferecem em repositório privado. A trava é o deploy manual por SHA, com os environments limitados à `main` (spec 13, T15a e T16 atualizadas).

Resolvida em 30/11/2026: o papel de deploy de stage confia no environment `stage`, e não em `ref:refs/heads/main`. Um job com environment muda o `sub` do token, e o environment é o que isola o `DATABASE_URL_DIRECT` (spec 13 e T15a atualizadas).

Resolvida em 30/11/2026: os parâmetros do SSM ficam em `/foodflow/<stage>/<NOME>`.


| Pendência | Bloqueia |
|---|---|
| Nome do produto e domínios (INPI + Registro.br) | T15b |
