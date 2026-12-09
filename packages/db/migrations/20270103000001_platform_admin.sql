-- migrate:up

-- Admin da plataforma (spec 010, seção 5; decisões 146, 152 a 154 e 157).
-- Regras do squawk desligadas só neste arquivo:
-- Três tabelas novas e vazias, e checks trocados em tabelas sem dado de cliente em stage e prod.
-- Não há tráfego para travar nem linhas para validar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- squawk-ignore-file constraint-missing-not-valid, adding-foreign-key-constraint
-- squawk-ignore-file require-concurrent-index-creation
-- Os drops ficam no migrate:down, que desfaz o que este arquivo criou.
-- squawk-ignore-file ban-drop-table, ban-drop-column, require-concurrent-index-deletion
-- Os checks de sessions e de tenant_memberships são trocados; o down volta aos antigos.
-- squawk-ignore-file ban-drop-constraint, ban-drop-not-null
-- password_hash volta a ser not null no down: só vale com nenhuma conta sem senha.
-- squawk-ignore-file adding-not-nullable-field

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

-- migrate:down

alter table orders drop column auto_cancelled;

delete from tenant_memberships where role = 'support';
alter table tenant_memberships drop constraint tenant_memberships_role_check;
alter table tenant_memberships add constraint tenant_memberships_role_check
  check (role in ('owner', 'manager', 'attendant', 'kitchen', 'courier'));

-- O drop column leva junto os checks das colunas.
alter table tenants
  drop column plan,
  drop column store_model,
  drop column notes;

delete from sessions where app = 'platform';
alter table sessions drop constraint sessions_app_check;
alter table sessions add constraint sessions_app_check check (app in ('admin', 'kds'));

alter table accounts alter column password_hash set not null;

drop table account_invites;
drop table platform_audit;
drop table platform_operators;
