# `plataforma/restaurantes-api` — Criar, listar, editar e suspender restaurantes

> Spec [010](../010-admin-plataforma.md): seções 4.1 (A5), 4.2 (R1 a R6), 4.3 (I1 a I3, só a geração), 6, 7; decisões 151, 153 e 155 · Depende de: `plataforma/acesso` · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/plataforma-restaurantes-api` · Commit: `feat(plataforma): API de restaurantes da plataforma (plataforma/restaurantes-api)`
> Escrita contra a `feat/plataforma-acesso` em `fd8776d`, antes do merge dela.

## Objetivo

O operador cria, lista, vê, edita, suspende e reativa restaurantes pela API `/api/platform/tenants`. A criação é atômica e devolve o link de primeiro acesso do dono. O `tenant:create` e o `dev:seed` passam a usar o mesmo serviço. Nenhuma tela muda.

## Divisão em relação ao README

O README põe o convite inteiro na `auth/convite`. Mas a criação (R3, P4, P5) precisa gravar o convite na mesma transação. Por isso, a **geração** do convite (I1 a I3: token, hash, validade, propósito e invalidação do anterior) entra aqui. A `auth/convite` fica com a rota `POST /platform/tenants/:id/invite`, o `check`, o `accept` e a tela.

A **situação** (4.5) fica toda na `plataforma/situacao`. Aqui o `PlatformTenant` sai sem o campo `situation`. A 6 acrescenta o campo.

## Arquivos

| Arquivo | O que muda |
|---|---|
| `packages/contracts/src/platform.ts` | Novo: `RESERVED_SLUGS`, `TenantSlug`, `StoreModel`, `CreateTenantInput`, `UpdateTenantInput`, `PlatformTenant` (sem `situation`), `PlatformTenantDetail`, `PlatformAuditEntry`, `InviteLink`, `CreateTenantResult` (spec, seção 6) |
| `packages/contracts/src/index.ts` | Exporta o `platform.ts` |
| `packages/contracts/src/errors.ts` | `slug_reserved` (422), `slug_taken` (409), `invalid_status` (409). Se `invalid_status` já existir com outro status, pare e relate |
| `apps/api/src/platform/config.ts` | Env `ADMIN_URL` (155), obrigatória, `z.url()`; `AppConfig.adminUrl` |
| `apps/api/src/local.ts`, `apps/api/test/http.ts`, `e2e/playwright.config.ts` | `ADMIN_URL`: `http://localhost:9000` |
| `apps/api/src/cli/env.ts` | Não muda: o CLI não gera link (ver "CLI") |
| `apps/api/src/platform/auth/invites.repo.ts` | Novo: `create(db, { accountId, purpose, createdBy, now })`. Marca `used_at = now` nos convites abertos da conta e grava o novo; devolve o token e o `expiresAt`. Recebe a `tx` de quem chama |
| `apps/api/src/platform/auth/invites.ts` | Novo: `inviteUrl(adminUrl, token)` → `${adminUrl}/definir-senha?token=...` e `INVITE_TTL_HOURS = 72` |
| `apps/api/src/platform/db/global-repos/tenants.repo.ts` | `insert` aceita `plan`, `storeModel`, `notes`; `list()`; `update(db, id, patch)`; `setStatus(db, id, from, to)` (devolve false se o status não era `from`) |
| `apps/api/src/modules/platform-admin/` | Módulo novo (spec, seção 7): `index.ts`, `platform-admin.routes.ts`, `platform-admin.service.ts`, `platform-admin.repository.ts` (leitura do dono por `withTenant`), `platform-admin.mapper.ts` |
| `apps/api/src/app.ts` | Registra as rotas do módulo |
| `apps/api/src/cli/tenant-create.ts` | Vira uma casca do `createTenant` do módulo (151) |
| `apps/api/src/cli/dev-seed.ts` | Troca o `createTenantWithOwner` pelo `createTenant`, com senha |
| `docs/operacao.md` | `ADMIN_URL` na tabela de configuração |
| `docs/runbooks/bootstrap-aws-neon.md` | `ADMIN_URL` na lista da seção 9, ao lado do `STORE_BASE_DOMAIN` (parâmetro do Serverless, não SSM) |

Módulo de referência: `modules/coupons` (rotas, serviço, mapper) e `modules/units` (isolamento). O CLI pode importar o `index.ts` do módulo.

## Serviço `createTenant`

```ts
createTenant(input: CreateTenantInput & {
  operatorAccountId: string | null;   // null: CLI, sem auditoria nem convite
  ownerPassword?: () => Promise<string>; // só CLI e dev:seed
}, deps: { clock; storeBaseDomain; adminUrl: string | null }): Promise<CreateTenantResult>
```

1. Valida a entrada com `CreateTenantInput` (o slug já recusa a lista reservada: `422 slug_reserved`, com `details` no campo `slug`).
2. Slug em uso: `409 slug_taken`. A checagem é prévia, mas a garantia é o `unique` do banco: violação de `tenants_slug_key` (ou do host em `tenant_domains`) também vira `slug_taken`.
3. Conta do dono pelo e-mail (minúsculas, sem espaço), antes da transação, só para decidir:
   - não existe: conta nova. Com `ownerPassword`, grava o hash (10 a 200 caracteres) e não gera convite. Sem ele, `password_hash` nulo e convite `first_access`;
   - existe com senha: reaproveitada, sem convite (R4, P6);
   - existe sem senha: reaproveitada, convite `first_access` novo, que invalida o anterior (R4, I2). Pelo CLI (sem operador), sem convite; o CLI avisa que o acesso segue pendente.
4. **Uma transação só** (R3, P5): `withTenant({ tenantId: novo, accountId: null }, tx => ...)` e, dentro dela, pela mesma `tx`: `tenants`, `tenant_domains` (`platform`, `<slug>.<STORE_BASE_DOMAIN>`), `accounts` (se nova), `tenant_memberships` (`owner`), `account_invites` (se houver) e `platform_audit` (`tenant.create`, se houver operador). As tabelas globais aceitam a `tx` (os repos recebem `db`). Nada de `getDb()` dentro do callback: trava o pool.
5. O `details` da auditoria leva `slug`, `name`, `plan`, `storeModel` e `ownerEmail`. **Nunca o token nem o link** (spec, seção 10).
6. Devolve `{ tenant, invite }`. O `invite.url` vem do `adminUrl`. Sem convite, `invite: null`.

Se a sequência "tenant + membership na mesma transação do `withTenant`" bater em FK ou RLS, pare e relate. Não volte para duas transações.

## Rotas

Todas `platform: true`, sob o `platformContext` montado na `plataforma/acesso`. O `operator.accountId` vem de `c.get('operator')`.

| Rota | Resposta |
|---|---|
| `GET /platform/tenants` | `200 PlatformTenant[]`, por `created_at desc`. Uma consulta global (`tenants` + `tenant_domains` `platform`) |
| `POST /platform/tenants` | `201 CreateTenantResult` |
| `GET /platform/tenants/:id` | `200 PlatformTenantDetail`: dono por `withTenant` (membership `owner` ativa mais antiga + `accounts`), `notes`, 50 últimas linhas de `platform_audit` do tenant. Inexistente: `404 not_found` |
| `PATCH /platform/tenants/:id` | `200 PlatformTenant`. R6: nome, plano, modelo, observações. Auditoria `tenant.update` com `details: { before, after }` só dos campos enviados. Corpo vazio: `422` |
| `POST /platform/tenants/:id/suspend` | `200 PlatformTenant`. `active` → `suspended`; senão `409 invalid_status`. Auditoria `tenant.suspend` |
| `POST /platform/tenants/:id/reactivate` | `200 PlatformTenant`. `suspended` → `active`; senão `409 invalid_status`. Auditoria `tenant.reactivate` |

- `storeUrl`: `https://<host>` em `stage`/`prod` e `http://<host>` em `local`/`test`, pelo `config.env`.
- Mudança e auditoria na mesma transação (A5): `withTenant({ tenantId: id, accountId: null }, tx => ...)`, com o `tenantsRepo` e o `auditRepo` recebendo a `tx`, como na criação. O módulo não importa o `kysely.ts` (`api-db-instance-is-private`) e não precisa de helper novo.

## CLI

```
npm run tenant:create -- --slug forno-alto --name "Forno Alto" --owner-email dono@exemplo.com --owner-name "Nome"
```

- Mesmas opções de hoje. Chama `createTenant` com `operatorAccountId: null`, `plan: null`, `storeModel: 'standard'`, `notes: null` e `ownerPassword` (env `FOODFLOW_OWNER_PASSWORD` ou prompt). Erros `AppError` viram a mensagem do erro e saída 1.
- O `createTenantWithOwner` sai. O `dev:seed` chama `createTenant` com `DEV_PASSWORD`.

## Testes

`apps/api/src/modules/platform-admin/__tests__/platform-admin.routes.test.ts` (sessão `platform` como no `platform-access.test.ts`: copie o helper, não importe de outro módulo):

| # | Caso | Esperado |
|---|---|---|
| R1 | Criar com slug `admin` · com slug em uso · novo | `422 slug_reserved` · `409 slug_taken` · `201` com `invite.purpose = 'first_access'` e `url` começando por `ADMIN_URL/definir-senha?token=` (P4) |
| R2 | Depois de criar | Tenant, domínio, conta com `password_hash` nulo, membership `owner`, um convite aberto com `sha256(token)` e uma linha `tenant.create` sem o token em `details` |
| R3 | Falha forçada na membership (ex.: `vi.spyOn` no insert, ou trigger temporária no teste) | Nada gravado: tenant, domínio, conta, convite, auditoria (P5) |
| R4 | E-mail de dono com senha | Conta reaproveitada, `invite: null`, senha intacta (P6) |
| R5 | E-mail de dono sem senha, com convite aberto de outro restaurante | Convite novo; o anterior com `used_at` preenchido |
| R6 | Listar com dois tenants | Os dois, mais novo primeiro, com `storeUrl` |
| R7 | Detalhe | Dono, observações, auditoria; id inexistente `404` |
| R8 | `PATCH` plano e modelo · `store_model = 'x'` · corpo vazio | `200` e auditoria com antes e depois · `422` · `422` |
| R9 | Suspender · suspender de novo · reativar · reativar de novo | `200` · `409 invalid_status` · `200` · `409` |
| R10 | Suspender e chamar a loja pública do tenant | `404` (P9, parte da API) |
| R11 | Sessão `admin` do mesmo operador em `GET /platform/tenants` | `401` (P2) |

`apps/api/src/cli/__tests__/tenant-create.test.ts`: os casos de hoje, chamando o CLI novo; o "host já ocupado desfaz o tenant e a conta" segue valendo (agora pela transação única).

`packages/contracts`: teste do `TenantSlug` com cada item de `RESERVED_SLUGS` e com os limites da regex.

### Testes que mudam

- `apps/api/src/cli/__tests__/tenant-create.test.ts`: troca a chamada `createTenantWithOwner` pela nova; as asserções ficam. Se alguma precisar mudar, pare e relate.
- `apps/api/src/platform/__tests__/config-log.test.ts` e os testes que montam o env completo da API: ganham `ADMIN_URL`.
- `apps/api/test/http.ts` (`testConfig`): `adminUrl`.
- Contagem de exports dos contratos, se existir teste que conte (`grep -rn "Object.keys" packages/contracts/__tests__`).

Antes de começar, rode `grep -rn "createTenantWithOwner\|ALLOWED_ORIGINS\|STORE_BASE_DOMAIN" apps e2e --include=*.ts` e confira a lista acima. Se outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- `POST /platform/tenants/:id/invite`, `check`, `accept`, tela "definir senha" (`auth/convite`).
- Situação na lista (`plataforma/situacao`).
- Suporte (`plataforma/suporte`) e o aviso "conta suspensa" no admin.
- `apps/platform` (`plataforma/app`).

## Ao terminar

Relatório da etapa 5: R1 a R11 um a um, os testes do CLI, a saída de `npm run dev:seed` num banco limpo (ou o motivo de não ter rodado) e a verificação completa. Commit local, sem push.
