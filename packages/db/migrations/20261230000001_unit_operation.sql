-- migrate:up

-- Funcionamento da loja (spec 005, seção 6; decisões 92 a 97).
-- Regras do squawk desligadas só neste arquivo:
-- Cria tabelas novas e vazias e acrescenta colunas com default constante a tabelas pequenas
-- (tenants e units têm poucas linhas): não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- O check do fuso só olha a coluna que nasce neste arquivo, com default que passa.
-- squawk-ignore-file constraint-missing-not-valid
-- Os drops ficam no migrate:down, que desfaz o que este arquivo criou.
-- squawk-ignore-file ban-drop-table, ban-drop-column
-- version, sort, minutos e preços em integer, como nas specs 001 e 004.
-- squawk-ignore-file prefer-bigint-over-int

-- ── Fuso do restaurante (decisão 94) e pausa (decisão 93) ────────────────

alter table tenants
  add column time_zone text not null default 'America/Sao_Paulo',
  add constraint tenants_time_zone_check check (time_zone in (
    'America/Sao_Paulo', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande',
    'America/Porto_Velho', 'America/Boa_Vista', 'America/Rio_Branco', 'America/Belem',
    'America/Fortaleza', 'America/Recife', 'America/Maceio', 'America/Bahia',
    'America/Araguaina', 'America/Noronha'
  ));

alter table units
  add column paused_until timestamptz;    -- nulo = sem pausa (D4)

-- ── Turnos (D1) ────────────────────────────────────────────────────────────

-- Sem version: a semana é gravada inteira, numa transação (PUT /shifts).
create table unit_shifts (
  id          uuid not null,
  tenant_id   uuid not null,
  unit_id     uuid not null,
  weekday     integer not null check (weekday between 0 and 6),        -- 0 = domingo
  opens_at    integer not null check (opens_at between 0 and 1439),    -- minutos do dia
  closes_at   integer not null check (closes_at between 0 and 1439),   -- menor = vira o dia; igual = 24 h
  created_at  timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  foreign key (tenant_id, unit_id) references units (tenant_id, id) on delete cascade
);
create index unit_shifts_unit_idx on unit_shifts (tenant_id, unit_id);

-- ── Configurações (D6, D8, D9, D10, D11) ────────────────────────────────

-- Sem linha: entrega e retirada desligadas e nenhum pagamento (a unidade não vende).
create table unit_settings (
  tenant_id               uuid not null,
  unit_id                 uuid not null,
  delivery_mode           text not null default 'off' check (delivery_mode in ('fixed', 'neighborhoods', 'off')),
  delivery_fee_cents      integer check (delivery_fee_cents between 0 and 100000),
  pickup_enabled          boolean not null default false,
  min_order_cents         integer not null default 0 check (min_order_cents between 0 and 1000000),
  delivery_minutes_min    integer check (delivery_minutes_min between 1 and 300),
  delivery_minutes_max    integer check (delivery_minutes_max between 1 and 300),
  pickup_minutes_min      integer check (pickup_minutes_min between 1 and 300),
  pickup_minutes_max      integer check (pickup_minutes_max between 1 and 300),
  pay_cash                boolean not null default false,
  pay_pix                 boolean not null default false,
  pay_credit              boolean not null default false,
  pay_debit               boolean not null default false,
  pay_meal_voucher        boolean not null default false,
  pix_key_type            text check (pix_key_type in ('cpf', 'cnpj', 'email', 'phone', 'random')),
  pix_key                 text check (length(pix_key) between 1 and 77),
  pix_merchant_name       text check (length(pix_merchant_name) between 1 and 25),
  pix_merchant_city       text check (length(pix_merchant_city) between 1 and 15),
  version                 integer not null default 1,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  primary key (tenant_id, unit_id),
  foreign key (tenant_id, unit_id) references units (tenant_id, id) on delete cascade,
  -- As regras que cruzam campos e tabelas (D6, D9, D10, D11) são do service; aqui, só as de forma.
  check (delivery_mode <> 'fixed' or delivery_fee_cents is not null),
  check (delivery_minutes_min is null or delivery_minutes_max is null or delivery_minutes_min <= delivery_minutes_max),
  check (pickup_minutes_min is null or pickup_minutes_max is null or pickup_minutes_min <= pickup_minutes_max),
  check (not pay_pix or (pix_key_type is not null and pix_key is not null
                         and pix_merchant_name is not null and pix_merchant_city is not null))
);

-- ── Bairros (D7) ─────────────────────────────────────────────────────────

-- O nome único (sem acento e sem caixa) é regra do service: o unaccent não está instalado
-- e não serve a um índice (spec 005, seção 6).
create table unit_neighborhoods (
  id          uuid not null,
  tenant_id   uuid not null,
  unit_id     uuid not null,
  name        text not null check (length(name) between 1 and 60),
  fee_cents   integer not null check (fee_cents between 0 and 100000),
  sort        integer not null default 0,
  active      boolean not null default true,
  version     integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  -- Sem cascade: bairro não é apagado (D7, molde da decisão 61).
  foreign key (tenant_id, unit_id) references units (tenant_id, id)
);
create index unit_neighborhoods_unit_idx on unit_neighborhoods (tenant_id, unit_id);

-- ── RLS (spec 000, 5.5), nas três tabelas novas ──────────────────────────

alter table unit_shifts enable row level security;
alter table unit_shifts force row level security;
create policy tenant_isolation on unit_shifts
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table unit_settings enable row level security;
alter table unit_settings force row level security;
create policy tenant_isolation on unit_settings
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table unit_neighborhoods enable row level security;
alter table unit_neighborhoods force row level security;
create policy tenant_isolation on unit_neighborhoods
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

-- migrate:down

drop table unit_neighborhoods;
drop table unit_settings;
drop table unit_shifts;

alter table units
  drop column paused_until;

-- O drop column leva junto o check que usa a coluna.
alter table tenants
  drop column time_zone;
