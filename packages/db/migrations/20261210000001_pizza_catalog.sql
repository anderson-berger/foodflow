-- migrate:up

-- Catálogo de pizza (spec 001, seção 4; decisões 61 e 63).
-- Regras do squawk desligadas só neste arquivo:
-- Só cria tabelas novas e vazias: não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- Os drops ficam no migrate:down, que desfaz o que este arquivo criou.
-- squawk-ignore-file ban-drop-table
-- Os tipos vêm da spec 001 (seção 4): version, sort e preços em integer.
-- squawk-ignore-file prefer-bigint-over-int

-- ── Tabelas ───────────────────────────────────────────────────────────────

create table pizza_sizes (
  id            uuid not null,
  tenant_id     uuid not null references tenants (id),
  name          text not null check (length(name) between 1 and 40),
  diameter_cm   integer check (diameter_cm between 10 and 80),
  slices        integer not null check (slices between 1 and 24),
  max_flavors   integer not null check (max_flavors between 1 and 4),
  sort          integer not null default 0,
  active        boolean not null default false,       -- nasce inativo; ativar exige preços completos (6.3)
  version       integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id)
);

create table price_tiers (
  id            uuid not null,
  tenant_id     uuid not null references tenants (id),
  name          text not null check (length(name) between 1 and 40),
  sort          integer not null default 0,
  version       integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id)
);

create table price_tier_prices (
  tenant_id     uuid not null,
  tier_id       uuid not null,
  size_id       uuid not null,
  price_cents   integer not null check (price_cents between 0 and 1000000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (tenant_id, tier_id, size_id),
  foreign key (tenant_id, tier_id) references price_tiers (tenant_id, id) on delete cascade,
  foreign key (tenant_id, size_id) references pizza_sizes (tenant_id, id) on delete cascade
);
create index price_tier_prices_size_idx on price_tier_prices (tenant_id, size_id);

create table pizza_flavors (
  id            uuid not null,
  tenant_id     uuid not null references tenants (id),
  name          text not null check (length(name) between 1 and 60),
  description   text not null default '' check (length(description) <= 300),
  category      text not null check (category in ('savory', 'sweet')),
  tier_id       uuid not null,
  color         text check (color ~ '^#[0-9a-f]{6}$'), -- decisão 63; nula = paleta de reserva da loja
  sort          integer not null default 0,
  active        boolean not null default true,
  version       integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  -- Sem cascade: uma faixa com sabores não pode ser apagada (decisão 61: nada é apagado).
  foreign key (tenant_id, tier_id) references price_tiers (tenant_id, id)
);
create index pizza_flavors_tier_idx on pizza_flavors (tenant_id, tier_id);

create table option_groups (
  id                  uuid not null,
  tenant_id           uuid not null references tenants (id),
  name                text not null check (length(name) between 1 and 40),
  min_select          integer not null check (min_select >= 0),
  max_select          integer not null check (max_select >= 1),
  allow_per_fraction  boolean not null default false,
  sort                integer not null default 0,
  active              boolean not null default true,
  version             integer not null default 1,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  check (min_select <= max_select)
);

create table option_items (
  id            uuid not null,
  tenant_id     uuid not null references tenants (id),
  group_id      uuid not null,
  name          text not null check (length(name) between 1 and 60),
  sort          integer not null default 0,
  active        boolean not null default true,
  version       integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  -- Sem cascade, pelo mesmo motivo de pizza_flavors.tier_id.
  foreign key (tenant_id, group_id) references option_groups (tenant_id, id)
);
create index option_items_group_idx on option_items (tenant_id, group_id);

create table option_item_prices (
  tenant_id     uuid not null,
  item_id       uuid not null,
  size_id       uuid not null,
  price_cents   integer not null check (price_cents between 0 and 1000000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (tenant_id, item_id, size_id),
  foreign key (tenant_id, item_id) references option_items (tenant_id, id) on delete cascade,
  foreign key (tenant_id, size_id) references pizza_sizes (tenant_id, id) on delete cascade
);
create index option_item_prices_size_idx on option_item_prices (tenant_id, size_id);

-- Sem linha = padrões; o primeiro PUT com version 0 cria a linha (spec 001, seção 4).
create table pizza_settings (
  tenant_id                uuid not null references tenants (id),
  pricing_rule             text not null default 'highest' check (pricing_rule in ('highest', 'average')),
  fraction_option_pricing  text not null default 'full' check (fraction_option_pricing in ('full', 'proportional')),
  allow_mixed_categories   boolean not null default true,
  version                  integer not null default 1,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  primary key (tenant_id)
);

-- ── RLS (spec 000, 5.5), nas oito tabelas ─────────────────────────────────

alter table pizza_sizes enable row level security;
alter table pizza_sizes force row level security;
create policy tenant_isolation on pizza_sizes
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table price_tiers enable row level security;
alter table price_tiers force row level security;
create policy tenant_isolation on price_tiers
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table price_tier_prices enable row level security;
alter table price_tier_prices force row level security;
create policy tenant_isolation on price_tier_prices
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table pizza_flavors enable row level security;
alter table pizza_flavors force row level security;
create policy tenant_isolation on pizza_flavors
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table option_groups enable row level security;
alter table option_groups force row level security;
create policy tenant_isolation on option_groups
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table option_items enable row level security;
alter table option_items force row level security;
create policy tenant_isolation on option_items
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table option_item_prices enable row level security;
alter table option_item_prices force row level security;
create policy tenant_isolation on option_item_prices
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table pizza_settings enable row level security;
alter table pizza_settings force row level security;
create policy tenant_isolation on pizza_settings
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

-- migrate:down

drop table pizza_settings;
drop table option_item_prices;
drop table option_items;
drop table option_groups;
drop table pizza_flavors;
drop table price_tier_prices;
drop table price_tiers;
drop table pizza_sizes;
