# T04 — Escopos de transação e isolamento

> Spec: seções 6.1, 6.2, 6.4, 4 (regras do dependency-cruiser), 15 (I1–I9) · Depende de: T02, T03 · **Revisão Opus: sim**

## Objetivo

As três formas de obter uma transação (`withTenant`, `withAccount`, `bindTenant`), os repositórios globais básicos e os testes que provam o isolamento entre tenants.

## Arquivos

```
apps/api/src/platform/db/with-tenant.ts         TenantTx, TenantScope, withTenant — esboço de 6.1, com getDb()
apps/api/src/platform/db/with-account.ts        AccountTx, withAccount — esboço de 6.2
apps/api/src/platform/outbox/tenant-tx.ts       bindTenant — esboço de 6.2
apps/api/src/platform/outbox/trigger.ts         SÓ a parte usada pelo withTenant: WeakSet, markTxHasOutboxEvents,
                                                txHasOutboxEvents, outboxPending (AsyncLocalStorage), markRequestPending
                                                (esboço de 6.1). Middleware e WorkerTrigger são da T09.
apps/api/src/platform/db/global-repos/tenants.repo.ts
apps/api/src/platform/db/global-repos/tenant-domains.repo.ts
apps/api/src/platform/db/global-repos/accounts.repo.ts
apps/api/test/factories.ts                      createTenant(), createAccount(), addMembership(), createUnitRaw()
apps/api/src/platform/db/__tests__/isolation.test.ts   I1–I9
.dependency-cruiser.cjs                         + regras de kysely.ts, with-account.ts e tenant-tx.ts (seção 4), cada uma com fixture de violação
```

- Repositórios de `sessions` e `auth_throttle` são da T06; o de `outbox_events`, da T08/T09.
- As factories usam os repositórios globais e `withTenant`; nunca SQL com o papel `foodflow_owner`. Cada teste cria seus próprios tenants (UUIDs novos), sem limpeza entre testes (seção 15).

## Regras que esta tarefa fixa (e que todo código seguinte segue)

- `TenantTx` e `AccountTx` só nascem nas três fábricas. Nenhum outro `as TenantTx` no código; um teste de lint (`no-restricted-syntax` ou grep no CI) falha se aparecer fora delas.
- Nada de consulta dentro do callback de uma transação, a não ser pelo próprio `tx` (6.1). Com `max: 1`, isso vira timeout de 5 s; os testes desta tarefa provam isso (ver abaixo).

## Critérios de aceite

- I1–I9 passam rodando como `foodflow_app`.
- **Aninhamento falha rápido:** um teste chama `getDb()` dentro do callback de um `withTenant` e espera erro de timeout de conexão em menos de 6 s (não uma espera infinita).
- `withTenant` chama `markRequestPending()` só depois do commit, só se a transação foi marcada, e não quebra sem `AsyncLocalStorage` ativo (teste fora de requisição).
- Cada regra nova do dependency-cruiser tem uma fixture que a viola e um teste que espera a violação.

## Fora do escopo

Sessões, login, permissões, o módulo Unidades, o `outbox.append` (T08).
