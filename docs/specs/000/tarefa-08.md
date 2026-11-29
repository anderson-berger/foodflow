# T08 — Módulo Unidades (o gabarito)

> Spec: seção 10 (inteira), 11 (só o primeiro bullet, `outbox.append`), 8, 15 (U1–U5, U7, Z2, Z3) · Depende de: T07 · **Revisão Opus: sim**

Este é o módulo que toda fatia futura copia. Clareza vale mais que esperteza: nada de abstração genérica "para reaproveitar depois".

## Arquivos

Exatamente os de 10.1, mais:

```
packages/contracts/src/units.ts                 o bloco de 10.2, literal
packages/contracts/src/authz.ts                 sem mudança (as permissões de units já existem)
apps/api/src/platform/outbox/append.ts          outbox.append(tx, event, clock)
apps/api/src/platform/http/service-context.ts   ServiceContext (abaixo)
apps/api/src/app.ts                             registra registerUnitsRoutes
```

## Como o relógio chega ao service

```ts
// platform/http/service-context.ts
export interface ServiceContext extends AuthContext { readonly clock: Clock }
// na rota: const ctx: ServiceContext = { ...c.get('auth'), clock: c.get('clock') };
```

Os services recebem `ServiceContext` como primeiro argumento. Como ele estende `AuthContext`, `withTenant(ctx, …)` continua funcionando igual ao esboço de 10.4. Todo módulo futuro segue esta assinatura.

## `outbox.append`

- Grava com `id = newId()`, `tenant_id = tx.tenantId`, `occurred_at = next_attempt_at = clock.now()` (6.3, 11).
- Chama `markTxHasOutboxEvents(tx)` (T04). Nada mais; o disparo do worker é da T09.
- O evento é montado por `units.events.ts` (`unitStatusChanged(unit, changedBy)`), com o tipo de 10.5.

## Repositório

- Toda função recebe `TenantTx` primeiro e filtra por `tenant_id = tx.tenantId` explicitamente, além do RLS (6.1).
- `findForUpdate` usa `for update`. `setOpen` muda só `is_open` e `updated_at` (10.3). `update` faz `where version = :v` e devolve `undefined` se nenhuma linha mudou; o service transforma isso em `409` (se a unidade existir e estiver no escopo) ou `404`.
- `list` aplica o escopo de unidade no SQL (`where id = any(:ids)` quando não é `'all'`) e ordena por nome.

## Testes (três arquivos, como em 10.1)

- `units.service.test.ts`: U1, U3, U4, U7 e O1 parcial (append numa transação que falha não deixa evento).
- `units.routes.test.ts`: U2 e Z2 (matriz completa papel × endpoint, gerada a partir de `ROLE_PERMISSIONS`, não escrita à mão).
- `units.isolation.test.ts`: U5 e Z3. O de isolamento cobre **todo** endpoint com `:unitId`.

## Critérios de aceite

U1–U5, U7, Z2 e Z3 passam. Nenhum arquivo do módulo importa `kysely.ts`, `getDb` ou `with-account.ts` (o dependency-cruiser já barra).

## Fora do escopo

Worker e disparo (T09), `by-host` (T10), telas.
