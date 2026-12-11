# 014 — Uma loja por tenant · tarefas

Spec: [`014-uma-loja-por-tenant.md`](../014-uma-loja-por-tenant.md). Spec aprovada no PR #184. O arquivo da tarefa 2 vai no PR da 1 (decisão 98).

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus |
|---|---|---|---|---|---|
| 1 | [`plataforma/unidade-no-cadastro`](plataforma-unidade-no-cadastro.md) | plataforma, unidades, db | — | Sonnet | ✔ |
| 2 | `admin/uma-loja` | admin, contratos, e2e | 1, `cardapio/remover-antigos-telas` | Sonnet | |

## 1 · `plataforma/unidade-no-cadastro`

O `createTenant` insere a unidade na mesma transação. O `dev:seed` usa essa unidade em vez de inserir a sua. Migration dá uma unidade a cada tenant sem nenhuma. Testes: criação pela plataforma e pelo `tenant:create`, falha sem unidade órfã, seed com uma unidade por tenant. Critérios 1 a 4 da spec.

## 2 · `admin/uma-loja`

`units.create` sai do dono e do `support`. O menu perde Unidades; as rotas levam a `/loja/dados`; `UnitsListPage` e `UnitFormPage` saem; os avisos de "sem unidade" mudam. "Trocar de empresa" no rodapé do menu. Os e2e E1 (`smoke.spec.ts`) e passo 6 (`plataforma.spec.ts`) passam a editar a unidade que já existe. Critérios 5 a 9 da spec.
