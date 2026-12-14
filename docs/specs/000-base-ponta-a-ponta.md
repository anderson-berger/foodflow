# Spec 000 — Base de ponta a ponta

> **Status:** Proposta · **Implementa:** decisões 6–28 e 42–57 do `decisoes.md` · **Vem antes de:** Spec 001 (catálogo e montador)
> **Revisão obrigatória pelo Opus:** tarefas T02, T04, T06, T07, T08, T09 (tenant, auth, migrations).
> **v3.6 (30/11/2026):** com o repositório privado, prod sem aprovação obrigatória no GitHub; o papel de deploy de stage confia no environment `stage`; caminho dos parâmetros do SSM (seção 13).
> **v3.5 (28/11/2026):** `closeDb()` zera a instância, e os arquivos de concorrência trocam o pool no `beforeAll`. **Aprovada sem pendências.**
> **v3.4 (28/11/2026):** seção 6.4 (onde o banco e as dependências são montados: `initDb`/`getDb`, `createApp(deps)`, arquivos `*.concurrency.test.ts`) e bullet da 6.1 de volta ao lugar.
> **v3.3 (28/11/2026):** regra contra consultas aninhadas com `max: 1` e timeout de conexão, logout sem o middleware `session` (A9), `outboxPending.run`, caminho da requisição apontando para 7.5, lista completa de colunas de tempo, IPv6 por `/64` (A3l) e `migrate:down` dos privilégios padrão. **Aprovada pelo Opus para quebra em tarefas.**
> **v3.2 (28/11/2026):** limite de login cobrado antes de verificar a senha (A3j, A3k), privilégios padrão movidos do bootstrap para a primeira migration, esboço do `withTenant` com o disparo do worker (`WeakSet` + `AsyncLocalStorage`), tabela de middlewares por prefixo.
> **v3.1 (28/11/2026):** menores da segunda revisão: `own_memberships_read` restrita a transações sem tenant (I9), hash fixo com os parâmetros atuais, medição da latência do scrypt, A3f com `originSecret` ligado, retentativa real do outbox explicada, justificativa do G4 corrigida.
> **v3 (28/11/2026):** segunda revisão do Opus: `next_attempt_at` gravado com o relógio injetado, `Clock` falso em vez de `vi.useFakeTimers()`, mecanismo do disparo do worker (`AsyncLocalStorage`), regras completas do `auth_throttle`, smoke pelo CloudFront, `reservedConcurrency` do worker e detalhes do Postgres 18 no Docker.
> **v2 (28/11/2026):** incorpora a revisão do Opus no Claude Code: escopo só de conta (`withAccount`), `TenantTx` do worker, limite de login sem revelar e-mail, relógio injetado, privilégios padrão do Postgres, papéis do Neon, `version` no abrir/fechar, disparo do worker sem acordar o stage, hash de senha sem binário nativo, headers do CloudFront, artefatos em S3 e versões fixadas. Os slugs de cliente real foram trocados por marcas fictícias (`forno-alto`, `nonna-verde`).

---

## Leia só isto

**O que a base entrega.** Um fluxo fino que atravessa todas as camadas, em local, stage e prod:

1. O dono entra no admin com e-mail e senha.
2. Cadastra uma unidade e a marca como **aberta**.
3. A loja pública (`forno-alto.eatwise.com.br`) mostra a unidade como **"Aberta agora"**.
4. A mudança gera um evento no outbox, e o worker o processa.
5. Um dono de outro tenant não vê nada disso, e o CI prova isso a cada PR.

O módulo **Unidades** é o gabarito: a Spec 001 e todas as seguintes copiam a estrutura dele.

**Decisões novas que esta spec propõe** (entram no `decisoes.md` como Proposta):

| # | Proposta | Por quê, em uma linha |
|---|---|---|
| 42 | Módulo de referência = **Unidades** (CRUD no admin, abrir/fechar, leitura pública na loja, evento no outbox) | É pequeno, já faz parte da base (decisão 1) e exercita todas as camadas |
| 43 | API em **Hono**: um Lambda para a API inteira e outro para o worker; o mesmo `app` roda local em Node puro, sem serverless-offline | Menos emulação local, cold start pequeno, validação com Zod nativa |
| 44 | Dados com **Kysely** (tipos gerados do banco por `kysely-codegen`); migrations em **SQL puro com dbmate**; lint com **squawk** | É o equivalente TS do jOOQ: SQL explícito e tipado, sem ORM; SQL puro dá para lintar |
| 45 | Auth da equipe: **e-mail + senha (scrypt do `node:crypto`)**, sessão opaca guardada no Postgres, cookie `__Host-` por app; **o tenant ativo fica na sessão**, nunca num header | Revogável, sem Cognito, sem binário nativo no Lambda, e o cliente não consegue "escolher" o tenant numa requisição |
| 46 | **Mesma origem**: cada front publica a API em `/api/*` pelo próprio CloudFront (sem CORS). A loja descobre o tenant pelo host via `GET /api/public/stores/by-host/{host}` | Cookie host-only funciona sem configuração extra; domínio próprio depois é só uma linha em `tenant_domains` |
| 47 | Fronts em **Quasar + Vue 3 Composition API (`<script setup>`) + TS + Pinia**; contratos Zod compartilhados em `packages/contracts` | Melhor inferência de tipos com Zod, e a IA gera esse padrão de forma mais consistente. Contraria sua preferência geral por Options API; confirmada em 29/11/2026 |
| 48 | IaC com **Serverless Framework 4 + Compose em `serverless.ts`**; o zip da API e o build dos fronts são gerados **uma vez** e promovidos de stage para prod | Cumpre a decisão 23; os fronts não precisam de config por ambiente porque a API está sempre em `/api` |
| 49 | CI e deploy em **GitHub Actions** | O fluxo com Claude Code já assume GitHub |
| 50 | Testes com **Vitest** contra Postgres real; guardrails genéricos que leem o catálogo do Postgres (RLS forçado, FK composta); um smoke E2E com Playwright | Uma tabela nova sem RLS quebra o CI sem ninguém lembrar de escrever teste |
| 51 | Tenant e dono criados por **CLI** (`npm run tenant:create`); sem cadastro self-service no MVP | Planos e cobrança estão fora do MVP; o piloto é criado à mão |
| 52 | Postgres no **Neon**, um projeto para stage e outro para prod; a API usa a conexão com pooler e as migrations a conexão direta, rodando do CI | Sem VPC nem NAT para o Lambda, e sem Lambda de migration; continua sendo Postgres puro, portável por `pg_dump` |
| 53 | Região **`sa-east-1`** para Lambda e banco (certificados do CloudFront em `us-east-1`) | Menor latência para o cliente e dados no Brasil; a região do projeto Neon não muda depois de criado |
| 54 (conta mudada pela 218) | Domínios só depois de fechar o nome (INPI + Registro.br); `.com.br` no Registro.br, `.menu` no Route 53; DNS dos dois no Route 53, com `stage.` delegado à conta de stage | Evita prender a infraestrutura a um nome provisório |
| 55 (mudada pela 218) | AWS Organizations com 3 contas (gestão, stage, prod); IAM Identity Center para login; GitHub Actions por OIDC em cada conta; alarme de orçamento em stage e prod | Um erro em stage não alcança prod, e não existe chave de acesso guardada no CI |
| 56 | O worker do outbox é **disparado pela API** (invocação assíncrona) logo depois de um commit que gravou eventos; um agendamento de varredura recolhe o que sobrou (prod: a cada 10 min; stage: a cada 6 h) | Evento processado em segundos, e o banco de stage consegue escalar a zero |
| 57 (conta mudada pela 218) | Artefatos de build guardados num bucket S3 na conta de prod, indexado pelo SHA do commit | Os artefatos do GitHub Actions expiram, e promover um SHA antigo para prod precisa continuar funcionando |

**Em aberto (não bloqueia o início; bloqueia a T15b):** o nome definitivo do produto e, com ele, os domínios. Até lá, os hosts desta spec usam `foodflow` como marcador.

**Consequência registrada da decisão 48:** o Serverless Framework 4 exige login ou license key (gratuita abaixo de US$ 2 milhões de receita anual). O CI passa a ter um secret `SERVERLESS_ACCESS_KEY` e depende desse serviço para fazer deploy.

**Versões fixadas** (mudam o código gerado; não trocar sem ADR):

| Item | Versão |
|---|---|
| Node.js (local, CI e Lambda) | 24 LTS (`nodejs24.x`, arm64) |
| PostgreSQL (devcontainer, CI e Neon) | 18 (GA no Neon desde maio de 2026; a T15a confirma que a região `aws-sa-east-1` oferece a 18 na criação do projeto, e se não oferecer, cai para 17 nos três lugares) |
| Zod | 4 (`z.uuid()`, `z.iso.datetime()`; não usar as formas antigas `z.string().uuid()` e `z.string().datetime()`) |
| Kysely + kysely-codegen | `kysely-codegen --camel-case`, para bater com o `CamelCasePlugin` |
| Quasar / Vue | Quasar 2 (`@quasar/app-vite`) / Vue 3 |

---

## 1. Objetivo

Entregar o esqueleto completo do sistema com **uma** funcionalidade de verdade, revisado a fundo, para que toda fatia seguinte seja "copie o módulo `units` e troque o domínio". Cada padrão desta spec existe para ser copiado, e o que não for padrão fica fora.

Critério de pronto: os testes da seção 15 passam no CI, o smoke E2E passa contra o ambiente local e o fluxo vertical funciona em stage e em prod.

## 2. Fora do escopo

- KDS (o app nasce na fatia de pedidos; `sessions.app` já aceita `kds`)
- Pedidos, clientes (`customers`), checkout, cupons, catálogo
- Convite de equipe, recuperação de senha e envio de e-mail (a equipe de teste vem do seed)
- Impersonação de suporte (decisão 17): o modelo comporta, mas não é construída aqui
- Tema da loja e injeção de Open Graph na borda (ADR-001 e decisão 22): fatia própria
- Domínio próprio do restaurante (o modelo de `tenant_domains` já comporta)
- Exclusão ou arquivamento de unidade
- WebSocket, filas (SQS) e cache

## 3. Visão geral

```mermaid
flowchart LR
  subgraph Navegador
    A["painel.eatwise.com.br<br/>Quasar SPA"]
    L["forno-alto.eatwise.com.br<br/>Quasar SPA"]
  end
  A -- "/api/staff/* + cookie de sessão" --> CFA[CloudFront admin]
  L -- "/api/public/*" --> CFL[CloudFront loja]
  CFA -- "/* → S3" --> S3A[(S3 admin)]
  CFL -- "/* → S3" --> S3L[(S3 loja)]
  CFA -- "/api/*" --> API["Lambda API · Hono"]
  CFL -- "/api/*" --> API
  API -- "BEGIN · set_config(app.tenant_id) · SQL · INSERT outbox · COMMIT" --> PG[("Postgres<br/>RLS forçado")]
  API -. "invoca (assíncrono) após o commit" .-> W
  W["Lambda worker<br/>disparado pela API + varredura"] -- "FOR UPDATE SKIP LOCKED" --> PG
```

Caminho de uma requisição autenticada, que todo módulo repete:

```
rota (Zod + permissão declarada)
  → middlewares do prefixo (a tabela de 7.5 é a fonte única)
  → service (regra de negócio, escopo de unidade, transação)
  → withTenant(ctx, tx => repository(tx) + outbox.append(tx))
  → Postgres com RLS
```

## 4. Estrutura do monorepo

```
foodflow/
├─ .devcontainer/              devcontainer.json, Dockerfile, docker-compose.yml (app + postgres:18)
├─ .github/workflows/          ci.yml, deploy-stage.yml, deploy-prod.yml
├─ apps/
│  ├─ api/
│  │  ├─ src/
│  │  │  ├─ app.ts             monta o Hono em /api e registra os módulos
│  │  │  ├─ lambda.ts          handler HTTP (hono/aws-lambda)
│  │  │  ├─ worker.ts          handler do worker do outbox
│  │  │  ├─ local.ts           servidor Node para dev (porta 3000) + loop do worker
│  │  │  ├─ cli/               tenant-create.ts, dev-seed.ts
│  │  │  ├─ platform/          infraestrutura compartilhada pelos módulos
│  │  │  │  ├─ clock.ts        relógio injetável (seção 6.3)
│  │  │  │  ├─ db/             kysely.ts, with-tenant.ts, with-account.ts, global-repos/
│  │  │  │  ├─ http/           route.ts, errors.ts, middlewares/
│  │  │  │  ├─ auth/           sessions, senha, rotas /api/auth/*
│  │  │  │  ├─ authz/          requirePermission, escopo de unidade
│  │  │  │  ├─ outbox/         append.ts, worker-loop.ts, handlers.ts, tenant-tx.ts, trigger.ts
│  │  │  │  └─ log.ts          pino
│  │  │  └─ modules/
│  │  │     └─ units/          ★ módulo de referência (seção 10)
│  │  └─ test/                 helpers: db de teste, fábrica de tenants, cliente HTTP de teste
│  ├─ admin/                   Quasar SPA (porta 9000)
│  └─ loja/                    Quasar SPA (porta 9002)
├─ packages/
│  ├─ contracts/               schemas Zod, tipos, códigos de erro, papéis e permissões
│  ├─ api-client/              cliente HTTP tipado usado pelos fronts
│  ├─ db/
│  │  ├─ bootstrap.sql         cria os papéis do Postgres; roda uma vez por banco (seção 5.1)
│  │  ├─ migrations/           *.sql (dbmate)
│  │  ├─ schema.sql            gerado pelo dbmate, commitado (a IA lê o schema daqui)
│  │  ├─ src/types.ts          gerado pelo kysely-codegen, commitado
│  │  └─ global-tables.txt     tabelas sem RLS, uma por linha, com justificativa
│  └─ config/                  tsconfig.base.json, eslint.config.js
├─ infra/
│  ├─ serverless-compose.yml
│  ├─ certs/serverless.ts      ACM em us-east-1 (exigência do CloudFront)
│  ├─ api/serverless.ts        Lambda API + HTTP API + Lambda worker + agendamento
│  └─ web/serverless.ts        S3 + CloudFront de admin e loja
├─ e2e/                       Playwright + serve.ts (estático dos builds + proxy de /api)
├─ docs/
│  ├─ specs/  decisions/  domains/  guides/  runbooks/
└─ package.json                npm workspaces (decisão 21)
```

**Regras de dependência** (checadas pelo dependency-cruiser no CI):

| De | Pode importar | Não pode importar |
|---|---|---|
| `apps/*` | `packages/*` | outro `apps/*` |
| `packages/contracts` | `zod` | qualquer outro pacote do repo |
| `apps/api/src/modules/X` | `platform/*`, `packages/*`, `modules/Y/index.ts` | arquivos internos de `modules/Y` |
| qualquer arquivo da API | `platform/db/with-tenant.ts` | `platform/db/kysely.ts` (só `platform/db/*`, `platform/outbox/*`, `platform/auth/*` e `cli/*`) |
| qualquer arquivo da API | — | `platform/db/with-account.ts` (só `platform/auth/*`) |
| qualquer arquivo da API | — | `platform/outbox/tenant-tx.ts` (só `platform/outbox/*`) |
| `apps/admin`, `apps/loja` | `packages/contracts`, `packages/api-client`, `packages/pizza-pricing` | `packages/db`, `apps/api` |
| `packages/pizza-pricing` | `packages/contracts`, `zod` | qualquer outro pacote do repo |

Configuração TS: `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`. Código, banco e API em inglês; textos da interface em português.

## 5. Banco de dados

### 5.1 Papéis do Postgres

| Papel | Uso | Pode |
|---|---|---|
| `foodflow_owner` | migrations | DDL no schema `public`; é dono das tabelas |
| `foodflow_app` | API e worker | só DML nas tabelas; **sem** `BYPASSRLS`; não é dono de nada; sem `CREATE` no schema |

`FORCE ROW LEVEL SECURITY` em toda tabela com RLS, para que nem o dono escape da policy por engano.

**Os dois papéis são criados por SQL, nunca pelo console, pela API ou pela CLI do Neon.** No Neon, os papéis criados pelo console, pela API ou pela CLI entram no `neon_superuser`, que tem `BYPASSRLS`. No Postgres, atributos de papel como `BYPASSRLS` e `SUPERUSER` não passam por herança; o risco é que um membro do `neon_superuser` pode fazer `SET ROLE neon_superuser` e ganhar esses atributos na hora. Os papéis criados por SQL não são membros dele e recebem só os privilégios básicos de um Postgres comum.

`packages/db/bootstrap.sql` roda uma vez por banco, como o papel administrador (local e CI: `postgres`; Neon: `neondb_owner`). As senhas chegam como variáveis do `psql`. O `docker-entrypoint-initdb.d` executa arquivos `.sql` sem passar `-v`, então local e CI montam um `packages/db/bootstrap.sh` nessa pasta, e ele chama `psql -v owner_password="$FOODFLOW_OWNER_PASSWORD" -v app_password="$FOODFLOW_APP_PASSWORD" -f /bootstrap/bootstrap.sql` (as senhas vêm do `docker-compose.yml`). No Neon, o mesmo comando roda à mão pelo runbook da T15a.

**Volume do Postgres 18 no Docker:** a imagem `postgres:18` guarda os dados num subdiretório por versão. O volume do compose monta `/var/lib/postgresql`, e não `/var/lib/postgresql/data` como nas versões anteriores.

```sql
-- psql -v owner_password=... -v app_password=... -f bootstrap.sql
create role foodflow_owner login password :'owner_password'
  nosuperuser nobypassrls nocreaterole nocreatedb;
create role foodflow_app login password :'app_password'
  nosuperuser nobypassrls nocreaterole nocreatedb;

revoke create on schema public from public;
grant usage, create on schema public to foodflow_owner;
grant usage on schema public to foodflow_app;
```

**Os privilégios padrão ficam na primeira migration, não no bootstrap.** O `alter default privileges for role foodflow_owner` exige ter os privilégios do `foodflow_owner`. A partir do Postgres 16, um papel que não é superusuário, ao criar outro papel, recebe só `ADMIN OPTION` sobre ele, sem `INHERIT` nem `SET`. O comando funcionaria localmente, onde o `postgres` é superusuário, e quebraria no Neon, onde o `neondb_owner` não é. Na migration, ele roda como o próprio `foodflow_owner` e dispensa o `for role`:

```sql
-- início do 20261201000001_platform_globals.sql (roda como foodflow_owner)
-- migrate:up
alter default privileges in schema public
  grant select, insert, update, delete on tables to foodflow_app;
alter default privileges in schema public
  grant usage, select on sequences to foodflow_app;
-- garantia: o dbmate já criou a schema_migrations antes deste comando, então ela não recebeu o padrão acima
revoke all on schema_migrations from foodflow_app;

-- … funções e tabelas globais (5.3 e 5.4) …

-- migrate:down
-- … drop das tabelas e funções globais, na ordem inversa …
alter default privileges in schema public
  revoke usage, select on sequences from foodflow_app;
alter default privileges in schema public
  revoke select, insert, update, delete on tables from foodflow_app;
```

A `schema_migrations` também entra no `global-tables.txt`. Os testes G5 e G6 provam os dois efeitos.

### 5.2 Convenções

- IDs `uuid` gerados na aplicação (UUIDv7, ordenável).
- Datas `timestamptz` em UTC; colunas `created_at` e `updated_at` em toda tabela.
- Dinheiro em centavos `integer` (não aparece nesta spec, mas vale para todas).
- Nomes em `snake_case` no banco e `camelCase` no TS (plugin `CamelCasePlugin` do Kysely).
- Enums como `text` + `check`, e não `create type`, porque é mais fácil de alterar numa migration.
- Tabela de tenant: `tenant_id uuid not null`, `primary key (id)`, `unique (tenant_id, id)`; toda FK para outra tabela de tenant é composta `(tenant_id, x_id)` (decisão 12).
- Concorrência otimista em entidades editáveis pelo admin: coluna `version integer not null default 1`.

### 5.3 Funções de contexto (migration `20261201000001_platform_globals`)

```sql
-- migrate:up
create function app_current_tenant() returns uuid
language sql stable as $$
  select nullif(current_setting('app.tenant_id', true), '')::uuid
$$;

create function app_current_account() returns uuid
language sql stable as $$
  select nullif(current_setting('app.account_id', true), '')::uuid
$$;
```

O `nullif` é obrigatório: depois que a variável foi usada uma vez na conexão, ela volta como `''` (e não `NULL`) nas transações seguintes, e `''::uuid` dá erro. Sem tenant definido, a função retorna `NULL` e a policy não devolve nenhuma linha (falha fechada).

### 5.4 Tabelas

```sql
-- ── Globais (sem RLS; listadas em global-tables.txt) ─────────────────────

create table tenants (
  id          uuid primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name        text not null check (length(name) between 2 and 80),
  status      text not null default 'active' check (status in ('active', 'suspended')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- host completo, minúsculo, sem porta. Ex.: 'forno-alto.eatwise.com.br', 'forno-alto.loja.localhost'
create table tenant_domains (
  host        text primary key check (host = lower(host)),
  tenant_id   uuid not null references tenants (id),
  kind        text not null check (kind in ('platform', 'custom')),
  created_at  timestamptz not null default now()
);

create table accounts (
  id                  uuid primary key,
  email               text not null unique check (email = lower(email)),
  name                text not null,
  password_hash       text not null,               -- 'scrypt$N$r$p$salt_b64$hash_b64'
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Contadores de falha de login (seção 7.4). A chave nunca contém e-mail em claro.
-- Ex.: 'email_ip:<sha256(email|ip)>', 'email:<sha256(email)>', 'ip:<ip>'
create table auth_throttle (
  key           text primary key,
  window_start  timestamptz not null,
  failures      integer not null default 0
);

create table sessions (
  id                uuid primary key,
  token_hash        bytea not null unique,          -- sha256 do token; o token em si só existe no cookie
  account_id        uuid not null references accounts (id) on delete cascade,
  app               text not null check (app in ('admin', 'kds')),
  active_tenant_id  uuid references tenants (id),
  user_agent        text,
  ip                inet,
  created_at        timestamptz not null default now(),
  last_seen_at      timestamptz not null default now(),
  expires_at        timestamptz not null,
  revoked_at        timestamptz
);
create index sessions_account_idx on sessions (account_id);

-- Global por design: o worker lê eventos de todos os tenants.
-- Só se escreve aqui via outbox.append(tx), que pega o tenant da transação.
create table outbox_events (
  id               uuid primary key,
  tenant_id        uuid not null references tenants (id),
  type             text not null,                   -- 'unit.status_changed'
  aggregate_type   text not null,                   -- 'unit'
  aggregate_id     uuid not null,
  payload          jsonb not null,
  occurred_at      timestamptz not null default now(),
  status           text not null default 'pending' check (status in ('pending', 'processed', 'dead')),
  attempts         integer not null default 0,
  next_attempt_at  timestamptz not null default now(),
  last_error       text,
  processed_at     timestamptz
);
-- O worker filtra e ordena por next_attempt_at (seção 11), então este índice atende às duas coisas.
create index outbox_pending_idx on outbox_events (next_attempt_at) where status = 'pending';

-- ── Por tenant (RLS forçado) ──────────────────────────────────────────────

create table units (
  id            uuid not null,
  tenant_id     uuid not null references tenants (id),
  name          text not null check (length(name) between 2 and 80),
  phone         text check (phone ~ '^\d{10,11}$'),
  address_line  text check (length(address_line) <= 200),
  is_open       boolean not null default false,
  version       integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id)
);

create table tenant_memberships (
  id          uuid not null,
  tenant_id   uuid not null references tenants (id),
  account_id  uuid not null references accounts (id),
  role        text not null check (role in ('owner', 'manager', 'attendant', 'kitchen', 'courier')),
  status      text not null default 'active' check (status in ('active', 'disabled')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  unique (tenant_id, account_id)
);

create table membership_units (
  tenant_id      uuid not null,
  membership_id  uuid not null,
  unit_id        uuid not null,
  created_at     timestamptz not null default now(),
  primary key (membership_id, unit_id),
  foreign key (tenant_id, membership_id) references tenant_memberships (tenant_id, id) on delete cascade,
  foreign key (tenant_id, unit_id)       references units (tenant_id, id) on delete cascade
);
```

Papéis no código ↔ decisão 18: `owner` = dono · `manager` = gerente · `attendant` = atendente · `kitchen` = cozinha · `courier` = entregador.

### 5.5 RLS (modelo que toda tabela de tenant copia)

```sql
alter table units enable row level security;
alter table units force row level security;
create policy tenant_isolation on units
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
```

Exceção única, em `tenant_memberships`: uma segunda policy, só de leitura, para o login listar as empresas da própria conta antes de existir um tenant ativo.

```sql
create policy own_memberships_read on tenant_memberships
  for select using (app_current_tenant() is null and account_id = app_current_account());
```

### 5.6 Regras de migration

- Arquivos em `packages/db/migrations/AAAAMMDDHHMMSS_descricao.sql`, com `-- migrate:up` e `-- migrate:down`. Cada PR traz só as migrations da própria tarefa. A T02 traz duas: `20261201000001_platform_globals.sql` (funções + tabelas globais) e `20261201000002_tenant_tables.sql` (tabelas de tenant + RLS).
- Sempre compatível com o código anterior (expand → deploy → contract), porque o código antigo roda durante o deploy.
- Depois de rodar: `dbmate dump` atualiza o `schema.sql` e `npm run db:types` regenera o `types.ts`. Os dois vão no mesmo PR; o CI falha se estiverem desatualizados.
- `squawk` no CI sobre os arquivos novos.

## 6. Contexto de tenant e transações

### 6.1 `withTenant` e `TenantTx`

`TenantTx` é um tipo "marcado": o código de negócio só o obtém por `withTenant`; a única outra fábrica é a do worker (6.2). Todo repositório de tabela de tenant recebe `TenantTx` como primeiro argumento, então não compila uma consulta sem tenant definido (camada 3 da decisão 11). O repositório **também** filtra por `tenant_id` explicitamente; o RLS é a camada 4, não a única.

```ts
// apps/api/src/platform/db/with-tenant.ts (esboço)
declare const brand: unique symbol;
export type TenantTx = Transaction<DB> & { readonly [brand]: true; readonly tenantId: string };

export interface TenantScope { tenantId: string; accountId: string | null }

export async function withTenant<T>(scope: TenantScope, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
  let tenantTx: TenantTx | undefined;
  const result = await db.transaction().execute(async (trx) => {
    await sql`select set_config('app.tenant_id', ${scope.tenantId}, true),
                     set_config('app.account_id', ${scope.accountId ?? ''}, true)`.execute(trx);
    tenantTx = Object.assign(trx, { tenantId: scope.tenantId }) as TenantTx;
    return fn(tenantTx);
  });
  // Só chega aqui depois do COMMIT. Uma transação que falhou lança exceção antes desta linha.
  if (tenantTx && txHasOutboxEvents(tenantTx)) markRequestPending();
  return result;
}
```

As duas funções vêm de `platform/outbox/trigger.ts` (seção 11):

```ts
// apps/api/src/platform/outbox/trigger.ts (esboço da parte usada pelo withTenant)
const txsWithEvents = new WeakSet<object>();               // não muta o TenantTx, que é readonly
export const markTxHasOutboxEvents = (tx: object) => { txsWithEvents.add(tx); };   // chamado pelo outbox.append
export const txHasOutboxEvents = (tx: object) => txsWithEvents.has(tx);

export const outboxPending = new AsyncLocalStorage<{ pending: boolean }>();
export function markRequestPending(): void {
  const store = outboxPending.getStore();
  if (store) store.pending = true;   // fora de uma requisição (CLI, testes de repositório, worker) não há store, e nada acontece
}
```

Um evento gravado por um handler do worker não dispara nada, e nem precisa: o worker continua processando até a fila de vencidos esvaziar.

- `set_config(..., true)` equivale a `SET LOCAL`: vale só até o fim da transação, o que é seguro com pooler em modo transação. **Nunca** usar `SET` de sessão.
- Pool com `max: 1` por instância de Lambda, apontando para o pooler, e `connectionTimeoutMillis: 5000`.
- Tabelas globais têm repositórios próprios em `platform/db/global-repos/`, os únicos que usam o `db` cru (via `getDb()`, 6.4).
- O `db` usado nos esboços é sempre `getDb()` (6.4), nunca uma instância importada como constante.

**Regra: nada de consulta dentro do callback de uma transação, a não ser pelo próprio `tx`.** Com `max: 1`, usar o `db` cru, um repositório global ou abrir outro `withTenant`/`withAccount` dentro do callback faz a segunda chamada esperar uma conexão que só será liberada quando a primeira terminar, e a requisição trava. Consultas globais acontecem **antes ou depois** da transação. Exemplos:

- o `by-host` busca o `tenant_domains` (global) primeiro, e só depois abre o `withTenant` com o tenant encontrado;
- o `tenantContext` lê sessão e memberships antes de qualquer `withTenant` da rota;
- um service que precisa de um dado global o recebe por parâmetro, carregado antes da transação.

Para o erro aparecer no CI, e não só no Lambda:

- o mesmo pool, com `max: 1` e o mesmo `connectionTimeoutMillis`, é usado no `local.ts` e nos testes de rota e de service. Um aninhamento vira erro de timeout em 5 s, e não uma espera sem fim;
- os testes de concorrência (A3h, A3j, O3) ficam em arquivos `*.concurrency.test.ts` e chamam `initDb` com um pool maior (6.4).

### 6.2 Os outros dois escopos de transação

**Só conta, sem tenant (`withAccount` / `AccountTx`).** O login, o `POST /api/auth/tenant` e o `GET /api/auth/me` precisam ler as memberships da conta antes de existir um tenant ativo, pela policy `own_memberships_read` (5.5).

```ts
// apps/api/src/platform/db/with-account.ts (esboço) — importável só por platform/auth/*
export type AccountTx = Transaction<DB> & { readonly [accountBrand]: true; readonly accountId: string };

export function withAccount<T>(accountId: string, fn: (tx: AccountTx) => Promise<T>): Promise<T> {
  return db.transaction().execute(async (trx) => {
    await sql`select set_config('app.account_id', ${accountId}, true)`.execute(trx);
    return fn(Object.assign(trx, { accountId }) as AccountTx);
  });
}
```

Com `AccountTx`, `app_current_tenant()` é `NULL`: a conta lê as próprias memberships e nenhuma linha de tabela de tenant. Os repositórios de memberships que servem ao login recebem `AccountTx`; os de tenant continuam exigindo `TenantTx`.

**Tenant do evento, dentro de uma transação já aberta (worker).** O worker trava o evento antes de saber o tenant (seção 11), então não pode abrir a transação pelo `withTenant`.

```ts
// apps/api/src/platform/outbox/tenant-tx.ts (esboço) — importável só por platform/outbox/*
export async function bindTenant(trx: Transaction<DB>, tenantId: string): Promise<TenantTx> {
  await sql`select set_config('app.tenant_id', ${tenantId}, true),
                   set_config('app.account_id', '', true)`.execute(trx);
  return Object.assign(trx, { tenantId }) as TenantTx;
}
```

O dependency-cruiser garante que `with-account.ts` e `tenant-tx.ts` não são importados fora de onde devem (seção 4).

### 6.3 Relógio injetado

Toda comparação de tempo com regra de negócio usa o relógio da aplicação, passado como parâmetro no SQL, e nunca o `now()` do Postgres. **Toda coluna que depois é comparada com o relógio também é gravada com ele**, explicitamente, e não pelo `default now()`: `sessions.expires_at`, `auth_throttle.window_start`, `outbox_events.occurred_at` e `outbox_events.next_attempt_at`. Senão, um relógio de teste no passado faria um evento recém-criado parecer "do futuro".

Nos testes, o tempo é controlado passando um `Clock` falso (`{ now: () => t }`), que o teste avança mudando `t`. **Não usar `vi.useFakeTimers()`**: por padrão ele também falsifica `setTimeout`, de que o driver `pg` depende para os timeouts, e os testes de integração travam. Se algum teste de unidade precisar dele, use só `vi.useFakeTimers({ toFake: ['Date'] })`.

```ts
// apps/api/src/platform/clock.ts
export interface Clock { now(): Date }
export const systemClock: Clock = { now: () => new Date() };
```

- Vale para todas as colunas de tempo que uma regra compara ou que são gravadas por uma regra: `sessions.expires_at`, `sessions.last_seen_at` e `sessions.revoked_at`; `auth_throttle.window_start`; `outbox_events.occurred_at`, `outbox_events.next_attempt_at` e `outbox_events.processed_at`. Ex.: `where expires_at > ${clock.now()}`. Novas colunas desse tipo entram nesta lista.
- O relógio chega aos services e ao worker por parâmetro (ou pelo contexto da requisição), nunca por import direto de `systemClock` fora de `app.ts`, `worker.ts` e `local.ts`.
- `default now()` nas colunas `created_at` e `updated_at` continua valendo, porque nenhuma regra compara esses valores.

### 6.4 Onde as dependências são montadas

Nada é passado por todo lado. Existem dois pontos de montagem:

**Banco: `platform/db/kysely.ts`.**

```ts
export interface DbConfig { connectionString: string; max: number; connectionTimeoutMillis: number }

let instance: Kysely<DB> | undefined;
export function initDb(config: DbConfig): Kysely<DB> { /* cria o Pool do pg e o Kysely com CamelCasePlugin; falha se já iniciado */ }
export function getDb(): Kysely<DB> { if (!instance) throw new Error('initDb não foi chamado'); return instance; }
export async function closeDb(): Promise<void> { /* encerra o pool e zera a instância (instance = undefined); usado nos testes e no CLI */ }
```

O `withTenant`, o `withAccount`, o worker e os repositórios globais chamam `getDb()`. Os services e os repositórios de tenant não conhecem o `db`: recebem o `tx`.

**Aplicação: `app.ts`.**

```ts
export interface AppDeps { clock: Clock; workerTrigger: WorkerTrigger; config: AppConfig }
export function createApp(deps: AppDeps): Hono { /* registra middlewares e módulos; injeta clock e config no contexto do Hono */ }
```

| Quem chama | `initDb` | `createApp` |
|---|---|---|
| `lambda.ts` | config do ambiente, `max: 1` | `systemClock`, `LambdaWorkerTrigger` |
| `worker.ts` | config do ambiente, `max: 1` | não usa; monta o worker com `systemClock` |
| `local.ts` | config local, `max: 1` | `systemClock`, `InProcessWorkerTrigger` |
| `cli/*` | config do ambiente, `max: 1` | não usa |
| testes de rota e de service | `max: 1` (setup do Vitest) | `Clock` falso, `WorkerTrigger` falso |
| `*.concurrency.test.ts` | no `beforeAll`: `await closeDb(); initDb({ ...config, max: 10 })`, trocando o pool `max: 1` que o setup global abriu | conforme o teste |

O `clock` e o `workerTrigger` chegam aos services pelo contexto da requisição (`c.get('clock')`), passados pela rota. O worker recebe o `clock` na própria montagem. O Vitest isola cada arquivo de teste por padrão (um processo ou thread por arquivo), então o pool maior de um arquivo de concorrência não afeta os outros. A configuração do Vitest não pode desligar esse isolamento.

## 7. Identidade e autenticação

### 7.1 Sessão e cookie

- Token: 32 bytes aleatórios em base64url, guardado no cookie; no banco fica só `sha256(token)`.
- Cookie em stage/prod: `__Host-ff_session` com `Secure; HttpOnly; SameSite=Lax; Path=/`. Local: `ff_session`, sem `Secure` (nome e flags vêm da config).
- Validade: 30 dias absolutos, comparados com o relógio injetado (6.3). `last_seen_at` é atualizado no máximo a cada 5 minutos.
- O app da sessão (`admin` ou `kds`) é derivado do `Origin` da requisição, pelo mapa `ALLOWED_ORIGINS`.

### 7.2 Proteção de origem (CSRF)

Em `POST/PUT/PATCH/DELETE`: o header `Origin` precisa estar em `ALLOWED_ORIGINS` e o `Content-Type` precisa ser `application/json`; senão a resposta é `403 forbidden`. Somado ao `SameSite=Lax` e à mesma origem, isso dispensa token CSRF.

### 7.3 Rotas `/api/auth/*`

| Rota | Entrada | Saída e efeito |
|---|---|---|
| `POST /api/auth/login` | `{ email, password }` | Aplica o limite de tentativas (7.4), cria a sessão e grava o cookie. Lê as memberships com `withAccount` (6.2). Devolve `{ account, memberships: [{ tenantId, tenantName, role }] }`. Com exatamente 1 membership ativa, já define o tenant ativo |
| `POST /api/auth/tenant` | `{ tenantId }` | Exige membership ativa nesse tenant e tenant `active`; define `active_tenant_id` |
| `GET /api/auth/me` | — | `{ account, memberships: [{ tenantId, tenantName, role }], activeTenant: { id, name, slug } \| null, role, permissions: string[], unitScope: 'all' \| string[] }` |
| `POST /api/auth/logout` | — | Não passa pelo middleware `session`. A rota lê o cookie por conta própria: se a sessão existir e estiver ativa, grava `revoked_at`; depois apaga o cookie. Sempre `204`, com ou sem sessão |

### 7.4 Regras de login

- E-mail normalizado para minúsculas antes de buscar.
- Senha mínima de 10 caracteres (vale para o CLI agora e para o convite depois).

**Hash de senha.** scrypt do `node:crypto`, sem dependência nativa: `N = 2^17, r = 8, p = 1`, sal de 16 bytes, chave de 32 bytes e `maxmem` de 256 MiB. É o mínimo do OWASP para scrypt; o OWASP prefere argon2id, mas o argon2 no Node exige binário nativo, o que complica o empacotamento para Lambda arm64 a partir de um CI x64. Os parâmetros ficam gravados no próprio hash (`scrypt$N$r$p$sal$hash`). Se um login certo encontrar parâmetros mais fracos que os atuais, a senha é re-hasheada. A comparação usa `timingSafeEqual`. Se a conta não existir, a senha é verificada contra um hash fixo, para o tempo de resposta não revelar isso. Esse hash fixo é uma constante no código, gerada com os **parâmetros atuais**; um teste de unidade falha se os parâmetros dele forem diferentes dos atuais, e assim ele acompanha qualquer aumento de custo. O Lambda da API roda com 1024 MB. A T15b mede a latência do login em stage (p50 e p95 de 20 logins); se o p95 passar de 1 s, o custo do scrypt ou a memória do Lambda é revisto numa ADR.

**Limite de tentativas.** Não existe bloqueio da conta: o limite é por chave na tabela `auth_throttle`, e as chaves contam igual para e-mail cadastrado e inexistente.

| Chave | Limite de falhas | Janela | Para que serve |
|---|---|---|---|
| `email_ip` | 5 | 15 min | Freia quem tenta senhas de um e-mail a partir de um IP |
| `email` | 30 | 1 h | Freia ataque distribuído contra um e-mail |
| `ip` | 50 | 1 h | Freia um IP que testa muitos e-mails |

A janela é **fixa**: começa na primeira tentativa cobrada e dura o tempo da tabela.

**Cobrar antes de verificar.** A tentativa é cobrada **antes** de verificar a senha. Se o limite fosse só checado antes e o contador aumentado depois da verificação (que leva centenas de ms com scrypt), 100 requisições em paralelo passariam todas pela checagem antes do primeiro incremento, e o atacante testaria 100 senhas numa janela de 5.

1. **Reserva.** Numa transação, para as três chaves, em ordem alfabética da chave (para duas transações não se travarem), roda o comando abaixo. Ele só aumenta o contador se a chave estiver abaixo do limite ou com a janela vencida. Com `on conflict … do update … where`, a linha fica travada durante a atualização, então tentativas simultâneas na mesma chave entram uma de cada vez.

```sql
insert into auth_throttle (key, window_start, failures)
values (${key}, ${agora}, 1)
on conflict (key) do update set
  window_start = case when auth_throttle.window_start + ${janela}::interval <= ${agora}
                      then ${agora} else auth_throttle.window_start end,
  failures     = case when auth_throttle.window_start + ${janela}::interval <= ${agora}
                      then 1 else auth_throttle.failures + 1 end
where auth_throttle.window_start + ${janela}::interval <= ${agora}
   or auth_throttle.failures < ${limite}
returning failures;
```

2. **Limite estourado.** Se alguma das três chaves não devolver linha, faz `ROLLBACK` da transação (assim as outras chaves não são cobradas) e responde `429 too_many_attempts`. **O `429` não conta como tentativa**: o bloqueio termina no fim da janela, mesmo que o atacante continue tentando. **Isso vale também para a senha certa**, senão o limite deixaria de proteger.
3. **Com as três reservas feitas**, faz `COMMIT` e só então verifica a senha. Para e-mail inexistente, verifica contra o hash fixo.
4. **Senha errada ou e-mail inexistente** → mantém a cobrança e responde `401 invalid_credentials`.
5. **Senha certa** → numa transação, devolve 1 às chaves `email` e `ip` (`failures = greatest(failures - 1, 0)`) e apaga a chave `email_ip`. O login certo não consome a cota de ninguém.
6. `agora` vem do relógio injetado (6.3). A varredura do worker apaga as linhas com janela vencida há mais de 1 dia.

Resultado: as respostas são as mesmas para e-mail cadastrado e inexistente, e um atacante num IP só consegue travar o login daquele e-mail no próprio IP. Para atrapalhar o dono em outro IP, ele precisa de um ataque distribuído com mais de 30 falhas por hora.

**IP do cliente.** Em stage e prod vem do header `CloudFront-Viewer-Address` (formato `ip:porta`; em IPv6, o IP vem entre colchetes), aceito só em requisições que trazem o segredo de origem (seção 13). Local: endereço do socket.

**Normalização do IP para as chaves `ip` e `email_ip`:** IPv4 usa o endereço inteiro. IPv6 usa só o prefixo `/64` (os 4 primeiros grupos, já expandidos), porque um único cliente costuma ter um `/64` inteiro e trocaria de endereço a cada tentativa. Um IPv4 mapeado em IPv6 (`::ffff:a.b.c.d`) é tratado como IPv4. Teste A3l: dois endereços do mesmo `/64` somam na mesma chave; dois `/64` diferentes, não.

### 7.5 Middlewares por prefixo

| Prefixo | Middlewares, nesta ordem |
|---|---|
| toda a `/api` | `originSecret` → `requestId` → `outboxTrigger` |
| `/api/health` | só os de toda a `/api` |
| `/api/public/*` | só os de toda a `/api`. Nesta spec, a área pública só tem `GET`; quando ela ganhar `POST` (o checkout), a regra de origem para os hosts das lojas vira ADR na fatia de pedidos |
| `/api/auth/login` | os de toda a `/api` → `originGuard` |
| `/api/auth/logout` | os de toda a `/api` → `originGuard` (sem `session`; 7.3) |
| `/api/auth/tenant`, `/api/auth/me` | os de toda a `/api` → `originGuard` → `session` |
| `/api/staff/*` | os de toda a `/api` → `originGuard` → `session` → `tenantContext` |

O `originGuard` só age em `POST/PUT/PATCH/DELETE` (7.2); nos `GET` ele passa direto.

- `originSecret`: em stage e prod, sem o header `x-origin-secret` correto → `403 forbidden`. Isso garante que a requisição passou pelo CloudFront, e não chegou direto na URL do API Gateway com headers forjados. Desligado no ambiente local; os testes que precisam dele ligam pela config.
- `requestId`: lê `x-request-id` ou gera um; coloca no logger e na resposta.
- `outboxTrigger`: dispara o worker depois da resposta pronta, se a requisição comitou evento (seção 11).
- `originGuard`: 7.2.
- `session`: cookie → sessão válida (não revogada, não expirada) → conta. Senão `401 unauthenticated`.
- `tenantContext`: `active_tenant_id` definido, tenant `active` e membership `active`. Senão `403 tenant_not_selected`. Monta o `AuthContext`:

```ts
interface AuthContext {
  accountId: string;
  tenantId: string;
  membershipId: string;
  role: Role;
  unitScope: 'all' | readonly string[];   // owner → 'all'; demais → membership_units
}
```

## 8. Autorização

Papéis e permissões ficam em `packages/contracts/src/authz.ts`, para que a API autorize e os fronts escondam botões a partir da mesma fonte:

```ts
export const ROLES = ['owner', 'manager', 'attendant', 'kitchen', 'courier'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = ['units.read', 'units.create', 'units.update', 'units.toggle_open'] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner:     ['units.read', 'units.create', 'units.update', 'units.toggle_open'],
  manager:   ['units.read', 'units.update', 'units.toggle_open'],
  attendant: ['units.read', 'units.toggle_open'],
  kitchen:   ['units.read'],
  courier:   [],
};
```

> Proposta de produto embutida: só o dono cria unidade; o gerente edita; atendente e gerente abrem e fecham a loja. Ajuste a tabela se a regra for outra.

Regras:

- Toda rota declara **ou** `permission` **ou** `public: true`. O helper `route()` não aceita nenhum dos dois ausente, e um teste percorre as rotas registradas para confirmar isso.
- Escopo de unidade: com `unitScope !== 'all'`, só valem as unidades da lista. Uma unidade fora do escopo é tratada como inexistente.
- **Recurso de outro tenant ou fora do escopo → `404 not_found`**, nunca `403`, para não revelar que ele existe. `403 forbidden` só aparece quando falta a permissão para a ação.

## 9. Convenções da API

- Prefixos: `/api/auth/*` (sessão), `/api/staff/*` (equipe, com sessão e tenant), `/api/public/*` (loja, sem sessão), `/api/health`.
- JSON em `camelCase`; datas em ISO 8601 UTC.
- Toda entrada (body, params, query) é validada pelo schema Zod do `packages/contracts`; toda saída é montada a partir do tipo do contrato.
- `Cache-Control: no-store` em `/api/staff/*` e `/api/auth/*`; `public, max-age=10` em `/api/public/*`.
- Logs JSON (pino) com `requestId`, `tenantId`, `accountId`, rota, status e duração. Nunca logar senha, token, cookie ou body inteiro.

Formato de erro, único em toda a API:

```json
{
  "error": { "code": "validation_failed", "message": "Dados inválidos", "details": [{ "path": "name", "issue": "too_small" }] },
  "requestId": "01JD…"
}
```

| HTTP | `code` | Quando |
|---|---|---|
| 400 | `validation_failed` | Zod rejeitou a entrada |
| 401 | `unauthenticated` | Sem sessão válida |
| 401 | `invalid_credentials` | Login errado |
| 403 | `forbidden` | Falta permissão ou a origem é inválida |
| 403 | `tenant_not_selected` | Sessão sem tenant ativo válido |
| 404 | `not_found` | Não existe, é de outro tenant ou está fora do escopo |
| 409 | `version_conflict` | `version` diferente da atual |
| 429 | `too_many_attempts` | Limite de tentativas de login estourado (7.4) |
| 500 | `internal_error` | Qualquer outro; detalhes só no log |

Os códigos ficam em `packages/contracts/src/errors.ts`; a API lança `AppError(code, details?)` e um único `onError` converte para HTTP.

## 10. Módulo de referência: Unidades

### 10.1 Arquivos

```
apps/api/src/modules/units/
├─ index.ts                 API pública do módulo (só registerUnitsRoutes e tipos)
├─ units.routes.ts          HTTP: route() + contrato + chamada do service. Nenhuma regra aqui
├─ units.service.ts         casos de uso, escopo de unidade, withTenant, outbox
├─ units.repository.ts      SQL com Kysely; sempre recebe TenantTx
├─ units.events.ts          tipos e builders dos eventos do módulo
├─ units.mapper.ts          linha do banco → contrato
└─ __tests__/
   ├─ units.service.test.ts
   ├─ units.routes.test.ts
   └─ units.isolation.test.ts
packages/contracts/src/units.ts
```

### 10.2 Contrato (`packages/contracts/src/units.ts`)

```ts
import { z } from 'zod';

const phone = z.string().trim().regex(/^\d{10,11}$/, 'DDD + número, só dígitos');

// O min() do Zod conta unidades UTF-16 ("🍕" vale 2); o check do banco conta caracteres (vale 1).
const unitName = z.string().trim().max(80)
  .refine((v) => Array.from(v).length >= 2, { message: 'Mínimo de 2 caracteres' });

export const Unit = z.object({
  id: z.uuid(),
  name: z.string(),
  phone: z.string().nullable(),
  addressLine: z.string().nullable(),
  isOpen: z.boolean(),
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Unit = z.infer<typeof Unit>;

export const CreateUnitInput = z.object({
  name: unitName,
  phone: phone.nullable().default(null),
  addressLine: z.string().trim().max(200).nullable().default(null),
});

export const UpdateUnitInput = z.object({
  version: z.number().int().positive(),
  name: unitName.optional(),
  phone: phone.nullable().optional(),
  addressLine: z.string().trim().max(200).nullable().optional(),
}).refine((v) => Object.keys(v).length > 1, { message: 'Nada para alterar' });

export const UnitIdParams = z.object({ unitId: z.uuid() });

export const PublicStore = z.object({
  storeName: z.string(),
  units: z.array(Unit.pick({ id: true, name: true, phone: true, addressLine: true, isOpen: true })),
});
export type PublicStore = z.infer<typeof PublicStore>;
```

### 10.3 Endpoints

| Método e rota | Permissão | Comportamento |
|---|---|---|
| `GET /api/staff/units` | `units.read` | Unidades do escopo, por nome. `{ items: Unit[] }` |
| `POST /api/staff/units` | `units.create` | Cria fechada, com `version = 1`. `201 Unit` |
| `GET /api/staff/units/:unitId` | `units.read` | `Unit` ou `404` |
| `PATCH /api/staff/units/:unitId` | `units.update` | Atualiza se `version` bater, faz `version + 1` e `updated_at = now()`. `409` se não bater |
| `POST /api/staff/units/:unitId/open` | `units.toggle_open` | Idempotente. Só grava e gera evento se mudou. Devolve `Unit` |
| `POST /api/staff/units/:unitId/close` | `units.toggle_open` | Igual, ao contrário |
| `GET /api/public/stores/by-host/:host` | `public: true` | Host → `tenant_domains` → tenant `active` → unidades. `PublicStore` ou `404` |

Abrir e fechar **não** exigem `version` e **não alteram** o `version`: é um interruptor, e a última ação vale. Assim, quem está com o formulário da unidade aberto não leva `409` só porque o atendente abriu ou fechou a loja. O `version` protege só os dados cadastrais (nome, telefone, endereço). `setOpen` atualiza `is_open` e `updated_at`, e nada mais.

### 10.4 Service (padrão a copiar)

```ts
// units.service.ts (esboço)
export async function openUnit(ctx: AuthContext, unitId: string): Promise<Unit> {
  return withTenant(ctx, async (tx) => {
    const unit = await unitsRepo.findForUpdate(tx, unitId);
    if (!unit || !inUnitScope(ctx, unit.id)) throw new AppError('not_found');
    if (unit.isOpen) return toUnit(unit);
    const updated = await unitsRepo.setOpen(tx, unitId, true);
    await outbox.append(tx, unitStatusChanged(updated, ctx.accountId));
    return toUnit(updated);
  });
}
```

Regras do padrão:

- A permissão é checada na rota (declarativa) e o escopo de unidade no service, porque depende do recurso carregado.
- Uma transação por caso de uso; o evento entra na mesma transação do fato (decisão 15).
- O service não conhece HTTP; a rota não conhece SQL.

### 10.5 Evento

```ts
type UnitStatusChanged = {
  type: 'unit.status_changed';
  aggregateType: 'unit';
  aggregateId: string;           // unitId
  payload: { unitId: string; isOpen: boolean; changedBy: string | null };
};
```

Consumidor nesta spec: um handler que só registra no log. Ele existe para provar o caminho; consumidores reais chegam com pedidos.

### 10.6 Telas do admin

| Rota do front | Tela | Detalhes |
|---|---|---|
| `/login` | Login | E-mail e senha; mensagens para `invalid_credentials` e `too_many_attempts` |
| `/empresa` | Escolher empresa | Só aparece com mais de uma membership |
| `/unidades` | Lista | Nome, endereço e um interruptor **Aberta/Fechada** (some sem `units.toggle_open`); botão "Nova unidade" (só com `units.create`) |
| `/unidades/nova`, `/unidades/:id` | Formulário | Nome, telefone, endereço; em `409`, avisa que outra pessoa alterou e recarrega |

Layout com `QLayout` e menu lateral com um único item (Unidades) e o nome da empresa ativa. Guard de rota: sem sessão → `/login`; sem tenant → `/empresa`.

### 10.7 Tela da loja

`/`: chama `by-host` com `location.hostname` (sem a porta, porque `tenant_domains.host` não guarda porta; `location.host` quebraria no ambiente local, que roda na porta 9002) e mostra o nome da loja e cada unidade com o selo **Aberta agora** ou **Fechada**. Em `404`, mostra a página "Loja não encontrada". Sem tema nesta spec (vem com a ADR-001), mas sem cor fixa espalhada: as cores ficam em variáveis CSS num único arquivo, já preparado para os tokens.

## 11. Outbox e worker

- `outbox.append(tx: TenantTx, event)` grava com `tenant_id = tx.tenantId` e com `occurred_at = next_attempt_at = clock.now()` explícitos (6.3). É a única forma de escrever na tabela.

**Quando o worker roda (decisão 56).** Um agendamento de 1 em 1 minuto acordaria o banco do stage a cada minuto, e ele nunca escalaria a zero. Por isso:

- **Disparo pela API.** O worker é invocado de forma assíncrona (`InvocationType: 'Event'`), no máximo uma vez por requisição, e só se a requisição gravou evento numa transação que comitou. O caminho, todo em `platform/outbox/trigger.ts`:
  1. Um middleware `outboxTrigger` (logo depois do `requestId`) cria `store = { pending: false }` e roda o resto da requisição com `await outboxPending.run(store, () => next())`. Usar `run`, e nunca `enterWith`, para o estado não vazar entre requisições.
  2. `outbox.append(tx, …)` registra a transação num `WeakSet` (`markTxHasOutboxEvents(tx)`), sem mutar o `TenantTx`.
  3. O `withTenant`, **depois** que o `execute` da transação resolve (ou seja, depois do `COMMIT`), consulta o `WeakSet` e, se a transação está lá, chama `markRequestPending()`, que faz `pending = true` no `AsyncLocalStorage` quando há um. Transação que falhou não chega a esse ponto. O esboço completo está em 6.1.
  4. Depois do `await next()`, o middleware olha `pending`. Se for `true`, chama o `WorkerTrigger` injetado uma única vez e espera a chamada `Invoke` retornar antes de responder, porque o Lambda congela o processo depois da resposta. Com `Event`, isso leva poucos milissegundos, já que não espera o worker terminar.
  5. Se a invocação falhar, o middleware só registra no log: a resposta não muda, e a varredura recolhe o evento depois.

  `WorkerTrigger` é uma interface com duas implementações: `LambdaWorkerTrigger` (stage e prod) e `InProcessWorkerTrigger` (`local.ts`, que roda o worker no mesmo processo sem esperar). Os testes usam uma implementação falsa que conta as chamadas (O5).
- **Varredura agendada.** O mesmo Lambda roda por agendamento: `rate(10 minutes)` em prod e `rate(6 hours)` em stage (parâmetro por estágio no `serverless.ts`). Ela processa o que ficou pendente, os eventos com retentativa vencida e a limpeza do `auth_throttle`.
- **Local.** O `local.ts` usa o `InProcessWorkerTrigger` e roda a varredura a cada 30 s.
- **Cada execução** processa eventos até a fila de vencidos esvaziar ou até 50 s, o que vier primeiro.
- **Permissão.** O papel do Lambda da API ganha `lambda:InvokeFunction` só no ARN do worker.
- **Concorrência.** O Lambda do worker tem `reservedConcurrency: 2`. Cada execução abre uma conexão no Neon, e uma rajada de requisições com evento não pode virar uma rajada de conexões. O `SKIP LOCKED` resolve a disputa entre as duas execuções. Invocações assíncronas que excedem o limite ficam na fila interna do Lambda e são reexecutadas por ele; se ainda assim se perderem, a varredura recolhe os eventos.

**Um evento por transação**, com o tempo do relógio injetado (6.3) em `${agora}`:

1. `select … from outbox_events where status = 'pending' and next_attempt_at <= ${agora} order by next_attempt_at limit 1 for update skip locked`
2. `bindTenant(trx, evento.tenantId)` (6.2): o handler roda sob o tenant do evento, com um `TenantTx` de verdade.
3. Os handlers do tipo rodam dentro de um `SAVEPOINT`.
4. Sucesso: `status = 'processed'`, `processed_at = ${agora}`.
5. Falha: `ROLLBACK TO SAVEPOINT`; `attempts` passa a `n = attempts + 1`; grava `last_error`; `next_attempt_at = ${agora} + min(10 s × 2^(n − 1), 1 h)`. A 1ª falha espera 10 s, a 2ª 20 s, a 3ª 40 s, e assim por diante. Com `n = 8`, `status = 'dead'`.
6. `COMMIT`.

**Retentativa na prática.** O worker disparado pela API termina quando não há mais eventos vencidos, então ninguém espera os 10 s de uma retentativa. Quem a executa é a próxima execução depois de `next_attempt_at`: outro disparo da API ou a varredura (até 10 min em prod e até 6 h em stage). A fórmula define o **mínimo** entre tentativas, não o momento exato. Isso basta para a base, porque o único handler é o de log. Se um consumidor real precisar de retentativa rápida, isso vira uma ADR.

**Handlers.**

- Os handlers ficam num registro `type → handler[]` em `platform/outbox/handlers.ts`. A entrega é **pelo menos uma vez**: todo handler precisa ser idempotente. Efeitos só no banco acontecem exatamente uma vez, porque commitam junto com o `processed`.

## 12. Frontends

- Quasar 2 (Vite) + Vue 3 `<script setup lang="ts">` + Pinia + Vue Router.
- Nenhuma URL de API por ambiente: o front sempre chama `/api`. Em dev, o proxy do Vite manda `/api` para `localhost:3000`.
- Estrutura que a próxima fatia copia:

```
apps/admin/src/
├─ boot/api.ts               cria o api-client e trata 401 (vai para /login)
├─ router/                   routes.ts junta as rotas dos módulos; guards
├─ stores/session.ts         Pinia: me, permissões, can(permission)
├─ layouts/MainLayout.vue
└─ modules/units/
   ├─ routes.ts
   ├─ useUnits.ts            composable: estado e chamadas
   └─ pages/UnitsListPage.vue, UnitFormPage.vue
```

- `packages/api-client`: uma função por endpoint, que valida a resposta com o schema Zod e lança `ApiError { status, code, details }`. Os fronts nunca chamam `fetch` direto.
- Botões e itens de menu dependem de `session.can('units.create')`, nunca do nome do papel.

## 13. Infraestrutura e ambientes

> **Endereços (14/12/2026):** os domínios da tabela abaixo são exemplos da época. Valem os da [spec 034](034-colocar-no-ar.md) (decisões 214 e 215): `eatwise.com.br` para o painel e as lojas e `admineatwise.com.br` para a plataforma.

| | Local | Stage | Prod |
|---|---|---|---|
| Admin | `http://localhost:9000` | `painel.stage.eatwise.com.br` | `painel.eatwise.com.br` |
| Loja | `http://forno-alto.loja.localhost:9002` | `forno-alto.stage.eatwise.com.br` | `forno-alto.eatwise.com.br` |
| API | `localhost:3000` (Node) | `/api/*` em cada CloudFront | igual |
| Banco | postgres:18 no devcontainer | Neon `aws-sa-east-1`, projeto `foodflow-stage` (escala a zero) | Neon `aws-sa-east-1`, projeto `foodflow-prod` |
| Worker | no mesmo processo do `local.ts` | Lambda disparado pela API + varredura a cada 6 h | Lambda disparado pela API + varredura a cada 10 min |
| `STORE_BASE_DOMAIN` | `loja.localhost` | `stage.eatwise.com.br` | `eatwise.com.br` |
| Conta AWS | — | `eatwise` | `eatwise` |
| Região | — | `sa-east-1` (certificados em `us-east-1`) | igual |

**Contas e acesso (decisão 55):**

- Uma conta AWS só, `eatwise`, com stage e prod juntos (decisão 218). O IAM Identity Center fica nela. Stage e prod se separam pelo nome dos recursos e pelo environment do GitHub.
- Na conta, um provedor OIDC e papéis IAM com trust restrito ao repositório: `github-deploy-stage` só para o environment `stage` do GitHub, `github-deploy-prod` só para o environment `production`. Os dois environments aceitam só a branch `main`. O repositório é privado, e nos planos Pro e Team ele não tem aprovação obrigatória: a trava de prod é o deploy manual por SHA. O `sub` das trust policies usa o prefixo que o GitHub informa para o repositório (passo 4.1 do runbook).
- Um alarme do AWS Budgets para a conta.

**Banco (decisões 52 e 53):**

- Duas strings de conexão por ambiente, ambas com `sslmode=require`:
  - `DATABASE_URL` (host com `-pooler`, papel `foodflow_app`): fica no SSM e é usada pela API e pelo worker.
  - `DATABASE_URL_DIRECT` (host sem pooler, papel `foodflow_owner`): fica só nos secrets do environment do GitHub e é usada só pelas migrations.
- Projetos Neon criados com **Postgres 18**, a mesma versão do devcontainer e do CI, para o `schema.sql` gerado não mudar entre ambientes.
- Os papéis `foodflow_owner` e `foodflow_app` são criados pelo `packages/db/bootstrap.sql` (5.1), rodado uma vez por projeto via `psql` com o `neondb_owner`. Esse script fica fora do dbmate porque cria papéis, não schema. Nunca criar esses papéis pelo console do Neon.
- Lambda fora de VPC: ele acessa o Neon pela internet com TLS.
- Na criação do projeto de prod, conferir se o plano permite desligar a escala a zero; se permitir, desligar.

**DNS (decisões 54 e 218):** duas zonas públicas no Route 53 da conta única, `eatwise.com.br` e `admineatwise.com.br`, sem delegação; os nomes `stage.…` são registros dentro delas. Os servidores NS das zonas são os do Registro.br. A validação dos certificados ACM é por DNS, nessas zonas.

O Chrome e o Firefox resolvem `*.localhost` para 127.0.0.1; em outro navegador, use o `/etc/hosts`. O `tenant:create` monta o host da plataforma como `<slug>.<STORE_BASE_DOMAIN>` e grava em `tenant_domains` com `kind = 'platform'`. O `dev:seed` usa o mesmo caminho e cria `forno-alto` e `nonna-verde`.

Serviços do Compose (cada um com deploy independente):

1. `certs` (us-east-1): certificados ACM de `eatwise.com.br` + `*.eatwise.com.br`, `*.stage.eatwise.com.br` e `admineatwise.com.br` + `*.admineatwise.com.br`.
2. `api`: Lambda HTTP (Node 24, arm64, 1024 MB) atrás de API Gateway HTTP API; Lambda do worker com a varredura agendada por estágio (decisão 56); segredos do SSM Parameter Store, em `/foodflow/<stage>/<NOME>` (`DATABASE_URL`, `ALLOWED_ORIGINS`, `SESSION_COOKIE_NAME`, `ORIGIN_SECRET`, `WORKER_FUNCTION_NAME`). O zip não tem dependência nativa (o hash de senha usa `node:crypto`, 7.4); se alguma for adicionada no futuro, ela precisa de ADR com a estratégia de empacotamento para arm64.
3. `web`: um bucket S3 privado e uma distribuição CloudFront por front.
   - **Comportamento `/api/*`** → origem API Gateway:
     - métodos `GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE`;
     - cache policy `CachingDisabled`;
     - **origin request policy própria**, com uma lista explícita de headers: `Origin`, `Content-Type`, `Accept`, `User-Agent`, `X-Request-Id` e `CloudFront-Viewer-Address`, mais todos os cookies e todas as query strings. O `Host` fica de fora, senão o API Gateway recusa a requisição. A política gerenciada `AllViewerExceptHostHeader` não serve porque repassa só headers do navegador, e o `CloudFront-Viewer-Address` é um header do CloudFront (o IP de 7.4);
     - **header de origem personalizado** `x-origin-secret`, com o valor de `ORIGIN_SECRET`, conferido pelo middleware `originSecret` (7.5).
   - **Comportamento padrão** → S3, com uma CloudFront Function que reescreve rotas sem extensão para `/index.html`.

**Um artefato, promovido** (decisão 23):

- **Bucket de artefatos (decisão 57):** `foodflow-artifacts`, na mesma conta, com versionamento ligado e sem permissão de `DeleteObject` para ninguém do CI. Estrutura: `<sha>/api.zip`, `<sha>/admin.tar.gz`, `<sha>/loja.tar.gz`, `<sha>/migrations.tar.gz`. Os objetos expiram depois de 1 ano.
- A cada merge na `main`, o CI gera esses arquivos **uma vez** e os envia para o bucket, por um papel `github-artifacts` (OIDC, só a branch `main`, só `s3:PutObject` nesse bucket). Os papéis `github-deploy-stage` e `github-deploy-prod` leem o bucket pela política do próprio papel, na mesma conta.
- `deploy-stage.yml` (em seguida ao upload): baixa os artefatos do SHA → `dbmate up` com `DATABASE_URL_DIRECT` → deploy de `api` com `package.artifact` apontando para o zip → sync dos `dist/` → invalidação do CloudFront → smoke em `https://painel.stage.eatwise.com.br/api/health`, **pelo CloudFront**. Chamada direto na URL do API Gateway, ela leva `403` do `originSecret`, e é esse o comportamento esperado.
- `deploy-prod.yml` (manual, recebe o SHA, roda no environment `production`): os mesmos artefatos, baixados do bucket, e os mesmos passos.
- O deploy usa o secret `SERVERLESS_ACCESS_KEY` (consequência da decisão 48).
- Toda diferença entre ambientes fica no SSM e nos parâmetros do Serverless, nunca no código.

## 14. CI (`ci.yml`, em todo PR)

1. `npm ci`
2. `tsc -b` (todos os workspaces)
3. ESLint + Prettier (check)
4. dependency-cruiser (regras da seção 4)
5. squawk nas migrations novas
6. Postgres 18 de serviço → `bootstrap.sql` → `dbmate up` (como `foodflow_owner`) → confere se `schema.sql` e `types.ts` estão atualizados
7. Vitest (unidade + integração)
8. Build dos 3 artefatos
9. Smoke E2E com Playwright contra a stack local: Postgres de serviço, API em Node (`local.ts`) na porta 3000 e os builds dos fronts servidos pelo `e2e/serve.ts`. Esse script (Node puro, sem framework) serve cada `dist/` na porta do app, devolve `index.html` nas rotas sem extensão e encaminha `/api/*` para a porta 3000 preservando cookies. É o papel que o CloudFront faz em stage e prod.

## 15. Testes obrigatórios (critérios de aceite)

Testes de integração usam Postgres real com o papel `foodflow_app`. Cada teste cria os próprios tenants com UUIDs novos, então não há limpeza entre testes.

**Guardrails de banco** (genéricos, valem para tabelas futuras):

- G1. Toda tabela com coluna `tenant_id` que não está em `global-tables.txt` tem RLS **habilitado e forçado** e pelo menos uma policy.
- G2. Toda FK de uma tabela de tenant para outra tabela de tenant inclui `tenant_id`.
- G3. Toda tabela fora de `global-tables.txt` tem `tenant_id`.
- G4. `foodflow_app` não é dono de nenhuma tabela, não é superusuário e não tem `BYPASSRLS`, **nem por ser membro de um papel que tenha esses atributos** (atributos não são herdados, mas um membro pode fazer `SET ROLE` e ganhá-los). O teste percorre `pg_roles` e falha se existir algum papel com `rolsuper` ou `rolbypassrls` do qual o `foodflow_app` seja membro (`pg_has_role('foodflow_app', r.oid, 'member')`). Faz a mesma checagem para o `foodflow_owner`.
- G5. `foodflow_app` não tem nenhum privilégio em `schema_migrations` e não tem `CREATE` no schema `public`.
- G6. Uma tabela nova criada pelo `foodflow_owner` num teste já nasce com `SELECT, INSERT, UPDATE, DELETE` para o `foodflow_app` (prova os privilégios padrão).

**Isolamento** (`withTenant`, `withAccount`, `bindTenant`):

- I1. Com o tenant A definido, `select` em `units` não devolve linhas do tenant B.
- I2. Sem tenant definido, `select` em `units` devolve zero linhas, sem erro.
- I3. Com o tenant A definido, `insert` em `units` com `tenant_id` de B falha.
- I4. Depois de uma transação com o tenant A, a transação seguinte na mesma conexão sem `withTenant` não vê nada (prova o `nullif` e o `SET LOCAL`).
- I5. `membership_units` não aceita unidade de B numa membership de A (FK composta).
- I6. Com `withAccount(contaX)`, `tenant_memberships` devolve só as memberships da conta X, de todos os tenants, e `units` devolve zero linhas.
- I7. Com `withAccount(contaX)`, `update` ou `insert` em `tenant_memberships` falha (a policy da conta é só de leitura).
- I8. `bindTenant(trx, A)` dentro de uma transação aberta faz `app_current_tenant()` devolver A até o fim dela, e só até o fim dela.
- I9. Dentro de `withTenant` do tenant A, a conta X (que também é membro do tenant B) não vê a própria membership de B: a policy `own_memberships_read` só vale sem tenant definido.

**Auth:**

- A1. Login certo → `200`, cookie com as flags da config, sessão gravada só com o hash.
- A2. Senha errada e e-mail inexistente → o mesmo `401 invalid_credentials`.
- A3. Do mesmo IP, a 6ª tentativa seguida contra um e-mail → `429`, **inclusive com a senha certa**; com o relógio injetado avançado em 15 min, a senha certa volta a entrar.
- A3b. Repetir o A3 com um e-mail **inexistente** dá exatamente a mesma sequência de status (5× `401`, depois `429`). O limite não revela quais e-mails estão cadastrados.
- A3c. Depois de o IP 1 estourar o limite de um e-mail, o mesmo e-mail com a senha certa a partir do IP 2 → `200`.
- A3d. Depois de 30 falhas no mesmo e-mail, vindas de IPs diferentes, dentro de 1 h, a tentativa seguinte → `429` para esse e-mail em qualquer IP. Depois de 50 falhas de um IP com e-mails diferentes, a tentativa seguinte → `429` para esse IP.
- A3e. Um hash gravado com parâmetros mais fracos é regravado com os atuais depois de um login certo.
- A3f. Com o `originSecret` ligado pela config do teste (no ambiente local ele vem desligado), requisição sem `x-origin-secret` → `403`, e um `CloudFront-Viewer-Address` forjado sem o segredo não chega a ser lido.
- A3g. Tentativas que recebem `429` não aumentam `failures`: depois de 20 tentativas bloqueadas, quando o relógio passa do fim da janela, a senha certa entra.
- A3h. Duas falhas simultâneas na mesma chave (duas conexões) terminam com `failures` aumentado em 2.
- A3i. Uma falha depois do fim da janela recomeça a contagem: `failures = 1` e `window_start = agora`.
- A3j. 20 tentativas simultâneas com senha errada, do mesmo IP e para o mesmo e-mail, resultam em no máximo 5 verificações de senha (contadas por um espião no verificador) e em 15 respostas `429`.
- A3k. Depois de 3 falhas e um login certo do mesmo IP, a chave `email_ip` some, e as chaves `email` e `ip` ficam com `failures = 3`.
- A3l. Normalização do IP (7.4): dois endereços IPv6 do mesmo `/64` somam na mesma chave; dois `/64` diferentes, não; `::ffff:a.b.c.d` conta como o IPv4 `a.b.c.d`.
- A4. Uma membership → tenant ativo definido no login; duas → `tenant_not_selected` até chamar `POST /api/auth/tenant`.
- A5. `POST /api/auth/tenant` com tenant sem membership → `404`.
- A6. Sessão revogada → `401`; sessão com o relógio injetado avançado além de `expires_at` → `401`.
- A7. `POST` sem `Origin` permitido → `403`.
- A8. Membership `disabled` ou tenant `suspended` → `403 tenant_not_selected`.
- A9. `POST /api/auth/logout` sem cookie, com cookie de sessão já revogada e com sessão ativa → `204` nos três casos; no terceiro, a sessão passa a ter `revoked_at`.

**Autorização:**

- Z1. Toda rota registrada declara `permission` ou `public`.
- Z2. Matriz papel × endpoint de Unidades conforme `ROLE_PERMISSIONS` (falta de permissão → `403`).
- Z3. Atendente com escopo na unidade U1 recebe `404` em U2 do mesmo tenant e não vê U2 na lista.

**Unidades:**

- U1. Criar → `201`, `isOpen = false`, `version = 1`.
- U2. `name` com 1 caractere ou telefone `"12-3456"` → `400` com `details` apontando o campo.
- U3. `PATCH` com `version` antiga → `409`; com a atual → `200` e `version + 1`.
- U4. `open` numa fechada → `isOpen = true` e um evento `unit.status_changed`; `open` de novo → `200`, nenhum evento novo.
- U5. O dono do tenant B faz `GET`, `PATCH` e `open` numa unidade de A → `404` nos três, e a unidade não muda.
- U6. `by-host` com host conhecido → só as unidades daquele tenant; com host desconhecido ou tenant suspenso → `404`.
- U7. `open` e `close` não mudam o `version`: um `PATCH` com o `version` lido antes de um `open` → `200`.

**Outbox:**

- O1. Se a transação do caso de uso falha depois do `append`, o evento não existe.
- O2. Handler com sucesso → `processed`. Handler que falha → `attempts = 1` e `next_attempt_at = agora + 10 s`; na 2ª falha, `agora + 20 s`. Na 8ª falha → `dead`. Tudo com o relógio injetado.
- O3. Dois workers simultâneos nunca processam o mesmo evento.
- O4. O handler roda com `app_current_tenant()` igual ao `tenant_id` do evento.
- O5. Uma requisição que grava evento dispara o worker uma vez depois do commit (invocação simulada no teste). Uma requisição que não grava evento não dispara. Uma transação que falha não dispara.
- O6. Se o disparo falha, a requisição responde normalmente, e a varredura seguinte processa o evento.

**Smoke E2E (Playwright):**

- E1. O dono faz login no admin → cria "Centro" → liga "Aberta" → a loja `forno-alto.loja.localhost` mostra "Centro · Aberta agora" → a loja do outro tenant do seed não mostra "Centro".

## 16. Ordem das tarefas (uma sessão, um PR)

| # | Tarefa | Depende de | Revisão Opus |
|---|---|---|---|
| T01 | Monorepo, devcontainer, tsconfig/ESLint/Prettier/Vitest, dependency-cruiser, `ci.yml` com typecheck, lint e test | — | |
| T02 | `bootstrap.sql` + `bootstrap.sh` (local e CI), volume do Postgres 18 em `/var/lib/postgresql`, dbmate, as duas migrations de 5.6, `global-tables.txt` (com `schema_migrations` e `auth_throttle`), kysely-codegen `--camel-case`, squawk; testes G1–G6 | T01 | ✔ |
| T03 | API: `initDb`/`getDb`/`closeDb`, `createApp(deps)`, Hono em `/api`, `local.ts`, `lambda.ts`, `Clock`, `originSecret`, requestId, logger, `AppError` + `onError`, helper `route()`, `GET /api/health`; `packages/contracts` com erros | T01 | |
| T04 | `withTenant`/`TenantTx`, `withAccount`/`AccountTx`, `bindTenant`, regras do dependency-cruiser para os três, repositórios globais; testes I1–I9 | T02, T03 | ✔ |
| T05 | CLI `tenant:create` (usa `STORE_BASE_DOMAIN`) e `dev:seed` (`forno-alto` e `nonna-verde`, todos os papéis, um atendente com escopo de unidade) | T04 | |
| T06 | Auth: scrypt, sessões, cookie, `originGuard`, rotas `/api/auth/*`, `auth_throttle`; testes A1–A9 (com A3b–A3l) | T05 | ✔ |
| T07 | Autorização: `authz.ts` em contracts, `requirePermission`, escopo de unidade; testes Z1 e Z3 | T06 | ✔ |
| T08 | Módulo Unidades na API, com `outbox.append`; testes U1–U5, U7 e Z2 | T07 | ✔ |
| T09 | Worker do outbox (`bindTenant`, retentativa, varredura com limpeza do `auth_throttle`), disparo pela API (`trigger.ts`: middleware, `AsyncLocalStorage`, `WorkerTrigger`), registro de handlers, handler de log; testes O1–O6 | T08 | ✔ |
| T10 | `GET /api/public/stores/by-host/:host`; teste U6 | T08 | |
| T11 | `packages/api-client` | T10 | |
| T12 | Admin: login, escolher empresa, lista e formulário de unidades | T11 | |
| T13 | Loja: página da loja e "Loja não encontrada" | T11 | |
| T14 | `e2e/serve.ts` e smoke E2E E1 no CI | T12, T13 | |
| T15a | Bootstrap manual guiado (`docs/runbooks/bootstrap-aws-neon.md`): conta única, Identity Center, Route 53 e Registro.br, papéis OIDC, Budgets, conta no Serverless (`SERVERLESS_ACCESS_KEY`), projetos Neon em Postgres 18 e `bootstrap.sql` via `psql`. É um passo a passo para você executar, não código | T14 | |
| T15b | Infra `certs`, `api` e `web` (origin request policy própria, `x-origin-secret`, varredura por estágio), bucket `foodflow-artifacts` e papel `github-artifacts`; upload por SHA e `deploy-stage.yml` com migrations pela conexão direta | T15a + nome e domínios | ✔ |
| T16 | `deploy-prod.yml` manual, com promoção por SHA no environment `production`; `docs/runbooks/deploy.md` | T15b | |
| T17 | `docs/domains/platform.md` e `docs/guides/novo-modulo.md` (seção 17) | T16 | |

T12 e T13 podem andar em paralelo; T10 também pode andar em paralelo com T09.

## 17. Como uma fatia nova copia este gabarito

Este checklist vira o `docs/guides/novo-modulo.md` na T17. Para um módulo `X`:

1. **Migration:** tabela com `tenant_id`, `unique (tenant_id, id)`, FKs compostas e o bloco de RLS da seção 5.5. G1–G3 reprovam se faltar algo.
2. **Contrato:** `packages/contracts/src/x.ts` com entidade, entradas e params, no formato de `units.ts`.
3. **Permissões:** novas entradas em `PERMISSIONS` e `ROLE_PERMISSIONS`.
4. **API:** copiar `modules/units/` inteiro e renomear; registrar no `app.ts`.
5. **Eventos:** `x.events.ts` + `outbox.append` dentro do service.
6. **Testes:** copiar os três arquivos de `__tests__`; o de isolamento precisa cobrir todo endpoint com `:id`.
7. **Front:** copiar `apps/admin/src/modules/units/` e as funções correspondentes do `api-client`.
8. **Docs:** atualizar `docs/domains/` no fim da fatia.

Se a fatia precisa de algo que o gabarito não tem (paginação, upload, polling do KDS), o padrão novo nasce numa ADR curta antes de ser implementado, e não dentro de uma tarefa.
