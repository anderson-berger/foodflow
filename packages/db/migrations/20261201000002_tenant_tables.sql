-- migrate:up

-- Regras do squawk desligadas só neste arquivo:
-- Só cria tabelas novas e vazias: não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- Os drops ficam no migrate:down, que desfaz o que este arquivo criou.
-- squawk-ignore-file ban-drop-table
-- Os tipos vêm da spec 000 (5.4): version em integer.
-- squawk-ignore-file prefer-bigint-over-int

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

-- ── RLS (spec 000, 5.5): modelo que toda tabela de tenant copia ───────────

alter table units enable row level security;
alter table units force row level security;
create policy tenant_isolation on units
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table tenant_memberships enable row level security;
alter table tenant_memberships force row level security;
create policy tenant_isolation on tenant_memberships
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
-- Exceção única: o login lista as empresas da própria conta antes de existir um tenant ativo.
create policy own_memberships_read on tenant_memberships
  for select using (app_current_tenant() is null and account_id = app_current_account());

alter table membership_units enable row level security;
alter table membership_units force row level security;
create policy tenant_isolation on membership_units
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

-- migrate:down

drop table membership_units;
drop table tenant_memberships;
drop table units;
