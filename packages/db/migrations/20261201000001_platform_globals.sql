-- migrate:up

-- Regras do squawk desligadas só neste arquivo:
-- Migration inicial, num banco vazio: não há tráfego para travar, e o índice é em tabela nova.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout, require-concurrent-index-creation
-- Os drops ficam no migrate:down, que desfaz o que este arquivo criou.
-- squawk-ignore-file ban-drop-table, ban-drop-function
-- Os tipos vêm da spec 000 (5.4): contadores pequenos em integer.
-- squawk-ignore-file prefer-bigint-over-int

-- Privilégios padrão: ficam aqui, e não no bootstrap (spec 000, 5.1).
alter default privileges in schema public
  grant select, insert, update, delete on tables to foodflow_app;
alter default privileges in schema public
  grant usage, select on sequences to foodflow_app;
-- garantia: o dbmate já criou a schema_migrations antes deste comando, então ela não recebeu o padrão acima
revoke all on schema_migrations from foodflow_app;

-- Funções de contexto. O nullif é obrigatório: depois de usada uma vez na conexão,
-- a variável volta como '' (e não NULL), e ''::uuid dá erro.
create function app_current_tenant() returns uuid
language sql stable as $$
  select nullif(current_setting('app.tenant_id', true), '')::uuid
$$;

create function app_current_account() returns uuid
language sql stable as $$
  select nullif(current_setting('app.account_id', true), '')::uuid
$$;

-- ── Globais (sem RLS; listadas em global-tables.txt) ─────────────────────

create table tenants (
  id          uuid primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name        text not null check (length(name) between 2 and 80),
  status      text not null default 'active' check (status in ('active', 'suspended')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- host completo, minúsculo, sem porta. Ex.: 'forno-alto.foodflow.menu', 'forno-alto.loja.localhost'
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

-- migrate:down

drop table outbox_events;
drop table sessions;
drop table auth_throttle;
drop table accounts;
drop table tenant_domains;
drop table tenants;

drop function app_current_account();
drop function app_current_tenant();

alter default privileges in schema public
  revoke usage, select on sequences from foodflow_app;
alter default privileges in schema public
  revoke select, insert, update, delete on tables from foodflow_app;
