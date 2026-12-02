# Como criar um módulo novo

O gabarito é o módulo **Unidades**. Este guia mostra os passos com um módulo fictício, o cadastro de **mesas** (`dining-tables`), que **não existe** no repositório. Para entender a base que o módulo usa, leia o [documento da plataforma](../domains/platform.md).

Convenção deste guia: um caminho no meio do texto, entre crases, existe no repositório, e o `npm run lint` confere. Os arquivos que você vai criar aparecem só nos blocos de código.

Código, banco e API em inglês; textos da interface em português.

## Visão geral

| Passo | O que fazer | O que copiar |
|---|---|---|
| 1 | Migration | `packages/db/migrations/20261201000002_tenant_tables.sql` |
| 2 | Contrato | `packages/contracts/src/units.ts` |
| 3 | Permissões | `packages/contracts/src/authz.ts` |
| 4 | API | `apps/api/src/modules/units/index.ts` e os arquivos ao lado dele |
| 5 | Eventos, se houver | `apps/api/src/modules/units/units.events.ts` |
| 6 | Testes | `apps/api/src/modules/units/__tests__/units.isolation.test.ts` e os outros da pasta |
| 7 | Front | `apps/admin/src/modules/units/useUnits.ts` e a pasta dele |
| 8 | Docs | `docs/domains/platform.md` ou um arquivo novo na mesma pasta |

Os arquivos do exemplo:

```
packages/db/migrations/AAAAMMDDHHMMSS_dining_tables.sql
packages/contracts/src/dining-tables.ts
apps/api/src/modules/dining-tables/
  index.ts
  dining-tables.routes.ts
  dining-tables.service.ts
  dining-tables.repository.ts
  dining-tables.mapper.ts
  __tests__/dining-tables.isolation.test.ts
```

## 1. Migration

Crie o arquivo em `packages/db/migrations`, com data e hora posteriores às da última migration. Toda tabela de um restaurante tem:

- `tenant_id uuid not null`, `primary key (id)` e `unique (tenant_id, id)`;
- FK **composta** `(tenant_id, x_id)` para qualquer outra tabela de tenant;
- o bloco de RLS: habilitado, **forçado** e com a policy `tenant_isolation`;
- `version`, se o admin edita o registro; `created_at` e `updated_at`.

IDs são gerados na aplicação, dinheiro é `integer` em centavos, datas são `timestamptz` e enums são `text` com `check`.

```sql
-- migrate:up

-- Regras do squawk desligadas só neste arquivo:
-- Só cria tabela nova e vazia: não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- O drop fica no migrate:down, que desfaz o que este arquivo criou.
-- squawk-ignore-file ban-drop-table
-- version e contadores pequenos em integer.
-- squawk-ignore-file prefer-bigint-over-int

create table dining_tables (
  id          uuid not null,
  tenant_id   uuid not null references tenants (id),
  name        text not null check (length(name) between 1 and 40),
  seats       integer not null check (seats between 1 and 30),
  version     integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id)
);

alter table dining_tables enable row level security;
alter table dining_tables force row level security;
create policy tenant_isolation on dining_tables
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

-- migrate:down

drop table dining_tables;
```

O `unique (tenant_id, id)` já serve de índice para as consultas por tenant. Crie índice para as FKs e para os filtros que não começam por ele.

Aplique e regenere o schema e os tipos:

```bash
npm run db:up -w @foodflow/db
npm run db:types -w @foodflow/db
npm run lint:sql
```

`packages/db/schema.sql` e `packages/db/src/types.ts` mudam e entram no mesmo commit: o CI reprova se estiverem desatualizados. Uma migration que já foi para a `main` precisa continuar compatível com o código anterior (primeiro amplia, depois remove).

Os guardrails de `packages/db/__tests__/guardrails.test.ts` reprovam a tabela sem RLS forçado, sem `tenant_id` ou com FK simples. Uma tabela **sem** `tenant_id` só passa se entrar em `packages/db/global-tables.txt`, com justificativa e revisão.

## 2. Contrato

Crie o arquivo em `packages/contracts/src`, com a entidade, as entradas e os parâmetros. Os limites repetem os do banco.

```ts
// packages/contracts/src/dining-tables.ts
import { z } from 'zod';

const tableName = z.string().trim().min(1).max(40);
const seats = z.number().int().min(1).max(30);

export const DiningTable = z.object({
  id: z.uuid(),
  name: z.string(),
  seats: z.number().int(),
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type DiningTable = z.infer<typeof DiningTable>;

export const CreateDiningTableInput = z.object({ name: tableName, seats });
export type CreateDiningTableInput = z.infer<typeof CreateDiningTableInput>;

export const UpdateDiningTableInput = z
  .object({
    version: z.number().int().positive(),
    name: tableName.optional(),
    seats: seats.optional(),
  })
  .refine((v) => Object.keys(v).length > 1, { message: 'Nada para alterar' });
export type UpdateDiningTableInput = z.infer<typeof UpdateDiningTableInput>;

export const DiningTableIdParams = z.object({ tableId: z.uuid() });
```

Exporte em `packages/contracts/src/index.ts`:

```ts
export * from './dining-tables.js';
```

Um código de erro novo vai em `packages/contracts/src/errors.ts`, com o status e a mensagem que o usuário lê. Regra de negócio violada numa entrada válida é `422` (decisão 59).

## 3. Permissões

Em `packages/contracts/src/authz.ts`, acrescente as permissões em `PERMISSIONS` e distribua-as em `ROLE_PERMISSIONS`. Quem pode o quê é uma decisão de produto: confirme antes. No exemplo:

| Papel | `tables.read` | `tables.manage` |
|---|---|---|
| owner e manager | sim | sim |
| attendant | sim | não |
| kitchen e courier | não | não |

Acrescente `'tables.read'` e `'tables.manage'` **no fim** da lista `PERMISSIONS` e no fim da lista de cada papel da tabela. As listas dos papéis precisam seguir a ordem de `PERMISSIONS`: o teste `apps/admin/src/__tests__/session.test.ts` compara as duas e reprova fora de ordem.

## 4. API

A pasta do módulo fica em `apps/api/src/modules`. Cada arquivo tem um papel:

| Arquivo | Faz | Não faz |
|---|---|---|
| rotas | `route()`, contrato e chamada do service | regra de negócio |
| service | casos de uso, escopo, `withTenant`, outbox | HTTP |
| repository | SQL com Kysely, sempre com `TenantTx` | regra de negócio |
| mapper | linha do banco para o contrato, campo a campo | |
| index | o que o resto da API pode importar | |

O repository filtra por `tenant_id` **além** do RLS:

```ts
// apps/api/src/modules/dining-tables/dining-tables.repository.ts
// SQL de dining_tables. Toda função recebe TenantTx e filtra por tenant_id, além do RLS.
import type { CreateDiningTableInput } from '@foodflow/contracts';
import type { DB } from '@foodflow/db';
import { sql, type Selectable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

export type DiningTableRow = Selectable<DB['diningTables']>;

/** Um campo ausente ou undefined não muda. */
export interface DiningTableChanges {
  name?: string | undefined;
  seats?: number | undefined;
}

export const diningTablesRepo = {
  list(tx: TenantTx): Promise<DiningTableRow[]> {
    return tx
      .selectFrom('diningTables')
      .selectAll()
      .where('tenantId', '=', tx.tenantId)
      .orderBy('name')
      .orderBy('id')
      .execute();
  },

  findById(tx: TenantTx, id: string): Promise<DiningTableRow | undefined> {
    return tx
      .selectFrom('diningTables')
      .selectAll()
      .where('tenantId', '=', tx.tenantId)
      .where('id', '=', id)
      .executeTakeFirst();
  },

  insert(tx: TenantTx, table: CreateDiningTableInput & { id: string }): Promise<DiningTableRow> {
    return tx
      .insertInto('diningTables')
      .values({ ...table, tenantId: tx.tenantId })
      .returningAll()
      .executeTakeFirstOrThrow();
  },

  /** Devolve undefined se nenhuma linha tinha esse id e essa versão. */
  update(
    tx: TenantTx,
    id: string,
    version: number,
    changes: DiningTableChanges,
  ): Promise<DiningTableRow | undefined> {
    return tx
      .updateTable('diningTables')
      .set({ ...changes, version: version + 1, updatedAt: sql<Date>`now()` })
      .where('tenantId', '=', tx.tenantId)
      .where('id', '=', id)
      .where('version', '=', version)
      .returningAll()
      .executeTakeFirst();
  },
};
```

O mapper copia campo a campo, para uma coluna nova não vazar na resposta:

```ts
// apps/api/src/modules/dining-tables/dining-tables.mapper.ts
import type { DiningTable } from '@foodflow/contracts';
import type { DiningTableRow } from './dining-tables.repository.js';

export function toDiningTable(row: DiningTableRow): DiningTable {
  return {
    id: row.id,
    name: row.name,
    seats: row.seats,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
```

No service, cada caso de uso é **uma** transação. Dentro do `withTenant`, consulte só pelo `tx`: o pool tem uma conexão, e outra consulta esperaria até dar timeout. Registro de outro tenant é `404`, nunca `403`.

```ts
// apps/api/src/modules/dining-tables/dining-tables.service.ts
// Casos de uso das mesas. A permissão é checada na rota. Nada de HTTP neste arquivo.
import type {
  CreateDiningTableInput,
  DiningTable,
  UpdateDiningTableInput,
} from '@foodflow/contracts';
import { withTenant } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import { newId } from '../../platform/ids.js';
import { toDiningTable } from './dining-tables.mapper.js';
import { diningTablesRepo } from './dining-tables.repository.js';

export function listDiningTables(ctx: ServiceContext): Promise<DiningTable[]> {
  return withTenant(ctx, async (tx) => (await diningTablesRepo.list(tx)).map(toDiningTable));
}

export function getDiningTable(ctx: ServiceContext, tableId: string): Promise<DiningTable> {
  return withTenant(ctx, async (tx) => {
    const table = await diningTablesRepo.findById(tx, tableId);
    if (!table) throw new AppError('not_found');
    return toDiningTable(table);
  });
}

export function createDiningTable(
  ctx: ServiceContext,
  input: CreateDiningTableInput,
): Promise<DiningTable> {
  return withTenant(ctx, async (tx) =>
    toDiningTable(await diningTablesRepo.insert(tx, { id: newId(), ...input })),
  );
}

export function updateDiningTable(
  ctx: ServiceContext,
  tableId: string,
  { version, ...changes }: UpdateDiningTableInput,
): Promise<DiningTable> {
  return withTenant(ctx, async (tx) => {
    const updated = await diningTablesRepo.update(tx, tableId, version, changes);
    if (updated) return toDiningTable(updated);
    // Nenhuma linha mudou: ou a versão é antiga, ou a mesa não existe neste tenant.
    const exists = await diningTablesRepo.findById(tx, tableId);
    throw new AppError(exists ? 'version_conflict' : 'not_found');
  });
}
```

O exemplo não tem **escopo de unidade**, porque as mesas são do tenant. Se o registro pertencer a uma unidade, filtre no service, como em `apps/api/src/modules/units/units.service.ts`, com as funções de `apps/api/src/platform/authz/unit-scope.ts`.

Toda rota passa por `route()` e declara `permission` **ou** `public: true`. Rota com permissão fica sob `/staff/`, onde sessão, tenant e proteção de origem já se aplicam.

```ts
// apps/api/src/modules/dining-tables/dining-tables.routes.ts
// HTTP das mesas: contrato, permissão e chamada do service. Nenhuma regra aqui.
import {
  CreateDiningTableInput,
  DiningTableIdParams,
  UpdateDiningTableInput,
} from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  createDiningTable,
  getDiningTable,
  listDiningTables,
  updateDiningTable,
} from './dining-tables.service.js';

const serviceContext = (c: Context<AppEnv>): ServiceContext => ({
  ...c.get('auth'),
  clock: c.get('clock'),
});

export function registerDiningTablesRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: '/staff/dining-tables', permission: 'tables.read' },
    {},
    async (c) => c.json({ items: await listDiningTables(serviceContext(c)) }),
  );

  route(
    app,
    { method: 'post', path: '/staff/dining-tables', permission: 'tables.manage' },
    { body: CreateDiningTableInput },
    async (c, { body }) => c.json(await createDiningTable(serviceContext(c), body), 201),
  );

  route(
    app,
    { method: 'get', path: '/staff/dining-tables/:tableId', permission: 'tables.read' },
    { params: DiningTableIdParams },
    async (c, { params }) => c.json(await getDiningTable(serviceContext(c), params.tableId)),
  );

  route(
    app,
    { method: 'patch', path: '/staff/dining-tables/:tableId', permission: 'tables.manage' },
    { params: DiningTableIdParams, body: UpdateDiningTableInput },
    async (c, { params, body }) =>
      c.json(await updateDiningTable(serviceContext(c), params.tableId, body)),
  );
}
```

```ts
// apps/api/src/modules/dining-tables/index.ts
// API pública do módulo: outros módulos só importam daqui.
export { registerDiningTablesRoutes } from './dining-tables.routes.js';
```

Registre o módulo em `apps/api/src/app.ts`, junto dos outros:

```ts
import { registerDiningTablesRoutes } from './modules/dining-tables/index.js';
// … dentro do createApp:
registerDiningTablesRoutes(app);
```

**Rota pública** (para a loja): fica sob `/public/stores/by-host/:host`, descobre o tenant com `apps/api/src/platform/http/public-tenant.ts` **antes** de abrir a transação e devolve só o que um visitante pode ver. O modelo é `apps/api/src/modules/units/units.public.routes.ts`.

## 5. Eventos

Só crie um evento quando houver quem o consuma. O modelo é `apps/api/src/modules/units/units.events.ts`:

1. declare o tipo e a função que monta o evento num arquivo de eventos do módulo;
2. no service, chame `outbox.append(tx, evento, ctx.clock)` **na mesma transação** da mudança;
3. registre o handler em `apps/api/src/platform/outbox/handlers.ts`.

A entrega é "pelo menos uma vez": **todo handler precisa ser idempotente**. Dentro do handler, use só o `tx` recebido.

## 6. Testes

Os testes usam o Postgres de verdade. Cada teste cria os próprios tenants, e nada é limpo depois. Os apoios comuns estão em `apps/api/test/factories.ts` e `apps/api/src/platform/auth/__tests__/helpers.ts`.

Um módulo **não importa os arquivos de outro, nem nos testes**: o `npm run depcruise` reprova. Os apoios de `apps/api/src/modules/units/__tests__/fixtures.ts` são do módulo Unidades. Copie para o seu módulo o que precisar.

Copie os testes de Unidades:

| Copie | O que prova |
|---|---|
| `apps/api/src/modules/units/__tests__/units.service.test.ts` | as regras, incluindo o `version` |
| `apps/api/src/modules/units/__tests__/units.routes.test.ts` | a matriz papel × rota e as entradas inválidas |
| `apps/api/src/modules/units/__tests__/units.isolation.test.ts` | que um tenant não alcança o outro. **Obrigatório** |
| `apps/api/src/modules/units/__tests__/units.public.test.ts` | as rotas públicas, se houver |
| `apps/api/src/modules/units/__tests__/units.concurrency.test.ts` | chamadas simultâneas, se houver trava |

O teste de isolamento precisa cobrir **toda** rota com `:id`. A primeira verificação abaixo falha quando alguém cria uma rota e esquece de listá-la:

```ts
// apps/api/src/modules/dining-tables/__tests__/dining-tables.isolation.test.ts
import { describe, expect, it, vi } from 'vitest';
import { addMembership, createTenant } from '../../../../test/factories.js';
import { authApp, createLogin, errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { registeredRoutes } from '../../../platform/http/route.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

/** Toda rota com :tableId. */
const BY_ID = [
  { method: 'GET', path: '/staff/dining-tables/:tableId' },
  { method: 'PATCH', path: '/staff/dining-tables/:tableId', body: { version: 1, seats: 9 } },
] as const;

it('a lista cobre toda rota com :tableId', () => {
  authApp();
  const registered = registeredRoutes
    .filter((r) => r.path.includes(':tableId'))
    .map((r) => `${r.method.toUpperCase()} ${r.path}`);
  expect(BY_ID.map((e) => `${e.method} ${e.path}`).sort()).toEqual(registered.sort());
});

/** Cria um tenant com um dono e devolve o cookie da sessão dele. */
async function signInOwner(app: ReturnType<typeof authApp>): Promise<string> {
  const account = await createLogin();
  await addMembership((await createTenant()).id, account.id, 'owner');
  return app.signIn(account.email);
}

describe('outro tenant', () => {
  it('recebe 404 em tudo, e a mesa não muda', async () => {
    const app = authApp();
    const ownerA = await signInOwner(app);
    const ownerB = await signInOwner(app);
    const created = await app.request('/staff/dining-tables', {
      method: 'POST',
      cookie: ownerA,
      body: { name: 'Mesa 1', seats: 4 },
    });
    const table = (await created.json()) as { id: string };

    for (const endpoint of BY_ID) {
      const res = await app.request(endpoint.path.replace(':tableId', table.id), {
        method: endpoint.method,
        cookie: ownerB,
        ...('body' in endpoint ? { body: endpoint.body } : {}),
      });
      expect({ status: res.status, code: await errorCode(res) }).toEqual({
        status: 404,
        code: 'not_found',
      });
    }

    const after = await app.request(`/staff/dining-tables/${table.id}`, { cookie: ownerA });
    expect(await after.json()).toEqual(table);
  });
});
```

Outros testes já valem para o módulo sem você escrever nada: `apps/api/test/routes.test.ts` (toda rota declara `permission` ou `public`) e a matriz de `apps/api/src/platform/authz/__tests__/require-permission.test.ts`.

## 7. Front

1. **Cliente HTTP.** Uma função por rota, num arquivo novo em `packages/api-client/src`, no formato de `packages/api-client/src/units.ts`. Junte-o em `createApiClient`, em `packages/api-client/src/index.ts`. O front nunca chama `fetch` direto.
   Inclua cada função na tabela de `packages/api-client/__tests__/endpoints.test.ts`: um teste dela reprova se faltar alguma.
2. **Admin.** Copie a pasta de Unidades: o composable `apps/admin/src/modules/units/useUnits.ts`, as rotas `apps/admin/src/modules/units/routes.ts` e as telas `apps/admin/src/modules/units/pages/UnitsListPage.vue` e `apps/admin/src/modules/units/pages/UnitFormPage.vue`.
3. **Ligue o módulo:** as rotas em `apps/admin/src/router/routes.ts` e o item de menu em `apps/admin/src/layouts/MainLayout.vue`.
4. **Permissões:** botão, menu e rota perguntam por `session.can(...)` ou `meta.permission`, nunca pelo nome do papel. Isso é conforto de tela: quem protege os dados é a API.
5. **Conflito:** no `version_conflict`, recarregue o registro e avise, como o `useUnits` faz.

Na loja, o comportamento sem visual fica em `packages/store-core` (modelo: `packages/store-core/src/storefront/storefront.ts`); o app só tem telas. As cores ficam só em `apps/loja/src/css/tokens.css`, e o `npm run lint` reprova cor fora dele.

```ts
// packages/api-client/src/dining-tables.ts
import { DiningTable, type CreateDiningTableInput, type UpdateDiningTableInput } from '@foodflow/contracts';
import { z } from 'zod';
import type { Request } from './http.js';

const DiningTableList = z.object({ items: z.array(DiningTable) });

const tablePath = (tableId: string) => `/staff/dining-tables/${encodeURIComponent(tableId)}`;

export function diningTablesApi(request: Request) {
  return {
    listDiningTables: async () => (await request('/staff/dining-tables', DiningTableList)).items,

    createDiningTable: (input: CreateDiningTableInput) =>
      request('/staff/dining-tables', DiningTable, { method: 'POST', body: input }),

    getDiningTable: (tableId: string) => request(tablePath(tableId), DiningTable),

    updateDiningTable: (tableId: string, input: UpdateDiningTableInput) =>
      request(tablePath(tableId), DiningTable, { method: 'PATCH', body: input }),
  };
}
```

## 8. Docs e verificação

No fim da fatia, atualize `docs/domains/platform.md`, se a base mudou, ou o arquivo do domínio na mesma pasta, como `docs/domains/catalogo.md`.

Antes de cada commit:

```bash
npm run format:check
npm run lint
npm run typecheck
npm run depcruise
npm run lint:sql
npm test
```

Para arquivo fora do formato, use `npm run format`. As regras de dependência estão em `.dependency-cruiser.cjs`: um módulo só importa outro pelo `index` dele.

Revisão do Opus antes do merge quando o PR mexe em **tenant, autenticação, pagamento ou migration** (`docs/DEVELOPMENT_WORKFLOW.md`).

## Quando o gabarito não tem o padrão

Paginação, upload de arquivo, atualização em tempo quase real da cozinha, `POST` público que grava: nada disso existe no gabarito. **Pare e escreva uma ADR curta antes de implementar**, em `docs/decisions`, e registre a decisão em `docs/decisoes.md`. A ADR diz qual é o problema, o que foi decidido, o que foi descartado e por quê. O padrão novo não nasce dentro de uma tarefa.
