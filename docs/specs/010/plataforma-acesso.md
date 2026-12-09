# `plataforma/acesso` — Operador, sessão `platform` e migration da 010

> Spec [010](../010-admin-plataforma.md): seção 4.1 (A1 a A5), seção 5 inteira, seção 10 (isolamento); decisões 146, 152 a 154 e 157 · Depende de: — · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/plataforma-acesso` · Commit: `feat(plataforma): operador, sessão platform e migration da 010 (plataforma/acesso)`
> Escrita contra a `main` em `8509616` (PR #137), junto com a spec.

## Objetivo

Criar o operador da plataforma e a sessão `platform`, isolada da sessão do admin nas duas direções. A migration da 010 vai inteira aqui, para as tarefas seguintes não disputarem arquivo de migration. A única rota nova é `GET /platform/me`, que prova o `platformContext`. Nenhuma tela muda.

## Arquivos

| Arquivo | O que muda |
|---|---|
| `packages/db/migrations/20270103000001_platform_admin.sql` | Nova (seção "Migration") |
| `packages/db/global-tables.txt` | `platform_operators`, `platform_audit`, `account_invites`, com justificativa |
| `packages/db/schema.sql`, `packages/db/src/types.ts` | Regerados (`npm run db:check -w @foodflow/db`) |
| `apps/api/src/platform/config.ts` | `allowedOriginsSchema` aceita `platform`; tipo `AppName = 'admin' \| 'kds' \| 'platform'` exportado e usado no `AppConfig` |
| `apps/api/src/platform/http/context.ts` | `SessionContext` ganha `app: AppName`; `AppEnv` ganha `operator: { accountId: string }` |
| `apps/api/src/platform/auth/auth.service.ts` | `LoginContext.app: AppName`; regra A2 no `login`; `authenticate` devolve o `app`; `selectTenant` recusa sessão `platform` |
| `apps/api/src/platform/auth/operators.repo.ts` | Novo: `isActive(accountId)`, `add(accountId)`, `revoke(accountId, now)`, sobre `getDb()` (tabela global) |
| `apps/api/src/platform/auth/audit.repo.ts` | Novo: `append(db, { operatorAccountId, tenantId, action, details })`. Recebe a `tx` de quem chama (A5) |
| `apps/api/src/platform/http/middlewares/platform-context.ts` | Novo (A3) |
| `apps/api/src/platform/http/middlewares/tenant-context.ts` | Sessão `platform` → `401 unauthenticated`, antes do `resolveTenantAccess` (A4) |
| `apps/api/src/platform/http/route.ts` | `RouteDefinition` ganha a variante `{ platform: true }` |
| `apps/api/src/platform/auth/platform.routes.ts` | Novo: `GET /platform/me` |
| `apps/api/src/app.ts` | `app.use('/platform/*', noStore, originGuard, session, platformContext)` e o registro da rota |
| `apps/api/src/cli/platform-operator.ts` | Novo: `platform:operator-add` e `platform:operator-revoke` (A1) |
| `apps/api/package.json`, `package.json` | Scripts `platform:operator-add` e `platform:operator-revoke`, como o `tenant:create` |
| `apps/api/src/local.ts` | `ALLOWED_ORIGINS` ganha `'http://127.0.0.1:9100': 'platform'` (spec, 13.1) |
| `apps/api/test/routes.test.ts` | `MIDDLEWARE_PATHS` ganha `/api/platform/*`; Z1 aceita `platform` como terceira declaração |

Módulo de referência: o login e o `tenantContext` de hoje (`platform/auth/`), e o `tenant-create.ts` para o CLI.

## Migration

Um arquivo, no estilo da `20270102000001_coupons.sql`: cabeçalho com a spec e as decisões, `squawk-ignore-file` justificado (tabelas novas e vazias; checks trocados em tabelas sem dado de cliente em stage e prod), `migrate:down` que desfaz tudo.

```sql
-- Operadores da plataforma (A1). Revogar não apaga: o histórico fica.
create table platform_operators (
  account_id  uuid primary key references accounts (id),
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz
);

-- Auditoria da plataforma (A5). tenant_id nulo: ação sem restaurante.
create table platform_audit (
  id                   uuid primary key,
  operator_account_id  uuid not null references accounts (id),
  tenant_id            uuid references tenants (id),
  action               text not null check (action in ('tenant.create', 'tenant.update', 'tenant.suspend',
                         'tenant.reactivate', 'invite.create', 'support.enter', 'support.leave')),
  details              jsonb not null default '{}',
  at                   timestamptz not null default now()
);
create index platform_audit_tenant_idx on platform_audit (tenant_id, at desc);

-- Convite de uso único (I1 a I3). O token só existe no link; aqui, o sha256.
create table account_invites (
  token_hash  bytea primary key check (length(token_hash) = 32),
  account_id  uuid not null references accounts (id) on delete cascade,
  purpose     text not null check (purpose in ('first_access', 'password_reset')),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_by  uuid not null references accounts (id),
  created_at  timestamptz not null default now()
);
create index account_invites_open_idx on account_invites (account_id) where used_at is null;

alter table accounts alter column password_hash drop not null;                          -- 153

alter table sessions drop constraint sessions_app_check;
alter table sessions add constraint sessions_app_check check (app in ('admin', 'kds', 'platform'));

alter table tenants
  add column plan         text check (length(plan) between 1 and 40),
  add column store_model  text not null default 'standard' check (store_model in ('standard', 'custom')),
  add column notes        text check (length(notes) <= 2000);

alter table tenant_memberships drop constraint tenant_memberships_role_check;          -- 152
alter table tenant_memberships add constraint tenant_memberships_role_check
  check (role in ('owner', 'manager', 'attendant', 'kitchen', 'courier', 'support'));

alter table orders add column auto_cancelled boolean not null default false;            -- 154
update orders set auto_cancelled = true
  where status = 'cancelled' and status_reason = 'O restaurante não confirmou o pedido a tempo';
```

- Os nomes `sessions_app_check` e `tenant_memberships_role_check` foram conferidos no `schema.sql` em `8509616`.
- O texto do `update` é o `AUTO_CANCEL_REASON` de `packages/contracts/src/orders.ts`. Se forem diferentes, pare e relate.
- O `update` de `orders` roda como dono das tabelas, na migration: a RLS não o filtra.

## API

**Config e contexto.** `AppName` sai do `config.ts`. O `SessionContext` passa a ter `app`, lido de `sessions.app` no `authenticate`.

**Login (A2).** Em `login()`, depois da senha válida e antes do `refundOnSuccess`:

```ts
if (app === 'platform' && !(await operatorsRepo.isActive(account.id))) {
  throw new AppError('invalid_credentials'); // A2: não conta que a conta existe
}
```

Sem o refund, a tentativa conta no throttle como falha. Para `platform`, `memberships` é `[]` e `activeTenantId` é `null`. Com `password_hash` nulo, o `password.verify` já usa o hash fixo: a resposta é `invalid_credentials` no mesmo tempo (153). Ajuste só o tipo, no `needsRehash`.

**`platformContext` (A3).**

```ts
export const platformContext = createMiddleware<AppEnv>(async (c, next) => {
  const session = c.get('session');
  if (session.app !== 'platform') throw new AppError('unauthenticated');
  if (!(await operatorsRepo.isActive(session.account.id))) throw new AppError('unauthenticated');
  c.set('operator', { accountId: session.account.id });
  await next();
});
```

**`tenantContext` e `selectTenant` (A4).** Sessão com `app === 'platform'` → `401 unauthenticated`, antes de qualquer consulta de tenant.

**Rota.** `route()` aceita `{ method, path, platform: true }`. Nessa variante não há `requirePermission`; quem protege é o `platformContext`, montado no `app.ts`. `GET /platform/me` devolve `{ account }` (o `Account` dos contratos).

**CLI (A1).**

```
npm run platform:operator-add -- --email ana@exemplo.com --name "Ana"
npm run platform:operator-revoke -- --email ana@exemplo.com
```

- `add`: conta existente é reaproveitada, sem mudar senha nem nome. Conta nova pede a senha como o `tenant:create` (`FOODFLOW_OPERATOR_PASSWORD` ou prompt oculto), com 10 a 200 caracteres. Operador revogado volta a ativo (`revoked_at = null`). Já ativo: mensagem e saída 0.
- `revoke`: grava `revoked_at`. Sem operador ativo com esse e-mail: erro e saída 1.
- O CLI não grava em `platform_audit`: não há operador agindo. A spec só exige auditoria das rotas.
- Extraia o `promptHidden` do `tenant-create.ts` para `cli/prompt.ts` e use nos dois.

## Testes

`apps/api/src/platform/auth/__tests__/platform-access.test.ts`, com os helpers de `helpers.ts` e uma origem `PLATFORM_ORIGIN = 'http://127.0.0.1:9100'` no `testConfig` do teste.

| # | Caso | Esperado |
|---|---|---|
| M1 | Login da origem `platform` com operador ativo | `200`; `sessions.app = 'platform'`; `memberships: []` |
| M2 | Mesma origem, conta de dono comum (senha certa) | `401 invalid_credentials`; nenhuma sessão criada; a falha conta no throttle |
| M3 | Operador revogado | `401 invalid_credentials` |
| M4 | Conta com `password_hash` nulo, em qualquer origem | `401 invalid_credentials` |
| M5 | `GET /platform/me` com sessão `platform` · sem cookie | `200 { account }` · `401` |
| M6 | Sessão `admin` da conta de um operador em `/platform/me` | `401 unauthenticated` |
| M7 | Sessão `platform` em `GET /staff/units` e em `POST /auth/tenant` | `401` nos dois |
| M8 | Revogar o operador com a sessão `platform` aberta | Próxima requisição a `/platform/me`: `401` |
| M9 | Login da origem `admin` e `kds` | Igual a hoje: os testes de `login.test.ts` passam sem mudança |

`apps/api/src/cli/__tests__/platform-operator.test.ts`: conta nova, conta existente (senha intacta), reativar revogado, revogar inexistente (erro).

`packages/db/__tests__/platform-admin.constraints.test.ts`:

| # | Caso | Esperado |
|---|---|---|
| M10 | `sessions.app = 'platform'` · `'outro'` | Grava · erro de check |
| M11 | Membership com `role = 'support'` | Grava |
| M12 | `tenants` sem `store_model` · `store_model = 'x'` · `plan` com 41 caracteres | `standard` · erro · erro |
| M13 | `platform_audit` com `action = 'x'` | Erro de check |
| M14 | Pedido auto-cancelado antigo, depois da migration | `auto_cancelled = true`; os outros `false` |

### Testes que mudam

- `apps/api/test/routes.test.ts`: `MIDDLEWARE_PATHS` ganha `/api/platform/*`; a asserção de Z1 aceita exatamente um entre `public`, `permission` e `platform`.
- `guardrails.test.ts`: nenhuma mudança de asserção; as três tabelas novas passam por estar em `global-tables.txt`.

Se outro teste precisar mudar de asserção, ou o `typecheck` quebrar fora dos arquivos da tabela por causa do `passwordHash` anulável, pare e relate.

## Fora do escopo

- Contratos da plataforma, rotas de restaurante e slugs reservados (`plataforma/restaurantes-api`).
- Convite e tela "definir senha" (`auth/convite`).
- Papel `support` nos contratos (`ROLES`, `ROLE_PERMISSIONS`) e no escopo de unidades (`plataforma/suporte`). Aqui só o check do banco aceita o valor.
- Gravar `auto_cancelled` no cancelamento automático (`plataforma/situacao`). Aqui só a coluna e o backfill.
- `apps/platform` e a CSP de stage (`plataforma/app`).

## Ao terminar

Relatório da etapa 5: M1 a M14, um a um, a saída do `npm run lint:sql` e a do `npm run db:check -w @foodflow/db`. Commit local, sem push.
