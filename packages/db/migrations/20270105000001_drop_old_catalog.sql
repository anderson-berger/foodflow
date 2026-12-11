-- migrate:up

-- Remove o cardápio antigo (spec 013, seção 11, C10; decisões 170 e 176).
-- Apaga as 14 tabelas do catálogo de pizza (001) e do catálogo geral (004). O `catalog_settings`
-- (modo do esgotado) fica, e o `order_items` não muda: os pedidos antigos continuam abrindo.
-- É seguro: stage e prod ainda não têm cardápio antigo em uso (decisão 177: a 013 vem antes
-- do deploy de stage). O `order_items` não tem chave estrangeira para estas tabelas.
-- Regras do squawk desligadas só neste arquivo:
-- Só apaga tabelas que nenhum código lê mais: não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- O drop é o objetivo da migration.
-- squawk-ignore-file ban-drop-table
-- O migrate:down recria as tabelas de antes, com os tipos de antes (version, sort e preços em
-- integer, como nas specs 001 e 004).
-- squawk-ignore-file prefer-bigint-over-int

-- Do produto (004): as filhas antes das mães.
drop table product_option_group_links;
drop table product_option_items;
drop table product_option_groups;
drop table product_variants;
drop table products;
drop table product_categories;

-- Da pizza (001).
drop table option_item_prices;
drop table option_items;
drop table option_groups;
drop table pizza_flavors;
drop table price_tier_prices;
drop table price_tiers;
drop table pizza_settings;
drop table pizza_sizes;

-- migrate:down

-- Recria as 14 tabelas VAZIAS, como estavam antes (migrations 20261210000001 e 20261220000001,
-- com o esgotado e o destaque que a 004 acrescentou à pizza e a foto que a appearance acrescentou). Os dados NÃO voltam.

-- ── Da pizza (001) ────────────────────────────────────────────────────────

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


-- ── Do produto (004) ──────────────────────────────────────────────────────

create table product_categories (
  id            uuid not null,
  tenant_id     uuid not null references tenants (id),
  name          text not null check (length(name) between 1 and 40),
  sort          integer not null default 0,
  active        boolean not null default true,
  version       integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id)
);

create table products (
  id              uuid not null,
  tenant_id       uuid not null references tenants (id),
  category_id     uuid not null,
  name            text not null check (length(name) between 1 and 60),
  description     text not null default '' check (length(description) <= 300),
  featured        boolean not null default false,
  sort            integer not null default 0,
  active          boolean not null default true,
  sold_out        boolean not null default false,
  sold_out_until  timestamptz,                         -- null com sold_out = até reativar (D8)
  version         integer not null default 1,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  check (sold_out or sold_out_until is null),
  -- Sem cascade: nada do cardápio é apagado (decisão 61).
  foreign key (tenant_id, category_id) references product_categories (tenant_id, id)
);
create index products_category_idx on products (tenant_id, category_id);

create table product_variants (
  id              uuid not null,
  tenant_id       uuid not null references tenants (id),
  product_id      uuid not null,
  name            text not null check (length(name) between 1 and 40),
  price_cents     integer not null check (price_cents between 0 and 1000000),
  sort            integer not null default 0,
  active          boolean not null default true,
  sold_out        boolean not null default false,
  sold_out_until  timestamptz,
  version         integer not null default 1,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  check (sold_out or sold_out_until is null),
  foreign key (tenant_id, product_id) references products (tenant_id, id)
);
create index product_variants_product_idx on product_variants (tenant_id, product_id);

create table product_option_groups (
  id            uuid not null,
  tenant_id     uuid not null references tenants (id),
  name          text not null check (length(name) between 1 and 40),
  min_select    integer not null check (min_select >= 0),
  max_select    integer not null check (max_select >= 1),
  sort          integer not null default 0,
  active        boolean not null default true,
  version       integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  check (min_select <= max_select)
);

create table product_option_items (
  id              uuid not null,
  tenant_id       uuid not null references tenants (id),
  group_id        uuid not null,
  name            text not null check (length(name) between 1 and 60),
  price_cents     integer not null check (price_cents between 0 and 1000000),
  sort            integer not null default 0,
  active          boolean not null default true,
  sold_out        boolean not null default false,
  sold_out_until  timestamptz,
  version         integer not null default 1,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  check (sold_out or sold_out_until is null),
  foreign key (tenant_id, group_id) references product_option_groups (tenant_id, id)
);
create index product_option_items_group_idx on product_option_items (tenant_id, group_id);

-- A ligação é a única coisa do cardápio que se apaga: desligar um grupo não apaga item (seção 6).
create table product_option_group_links (
  tenant_id     uuid not null,
  product_id    uuid not null,
  group_id      uuid not null,
  sort          integer not null default 0,
  created_at    timestamptz not null default now(),
  primary key (tenant_id, product_id, group_id),
  foreign key (tenant_id, product_id) references products (tenant_id, id),
  foreign key (tenant_id, group_id) references product_option_groups (tenant_id, id)
);
create index product_option_group_links_group_idx on product_option_group_links (tenant_id, group_id);


-- ── Esgotado e destaque na pizza (decisões 88 e 90) ──────────────────────

alter table pizza_flavors
  add column featured boolean not null default false,
  add column sold_out boolean not null default false,
  add column sold_out_until timestamptz,
  add constraint pizza_flavors_sold_out_check check (sold_out or sold_out_until is null);

alter table option_items
  add column sold_out boolean not null default false,
  add column sold_out_until timestamptz,
  add constraint option_items_sold_out_check check (sold_out or sold_out_until is null);

-- ── Foto (spec 007, migration appearance) ───────────────────────────────

alter table pizza_flavors
  add column photo_key text check (photo_key ~ '^t/[0-9a-f-]{36}/photo/[0-9a-f-]{36}\.(webp|jpg)$');

alter table products
  add column photo_key text check (photo_key ~ '^t/[0-9a-f-]{36}/photo/[0-9a-f-]{36}\.(webp|jpg)$');

-- ── RLS (spec 000, 5.5) ───────────────────────────────────────────────────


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

alter table product_categories enable row level security;
alter table product_categories force row level security;
create policy tenant_isolation on product_categories
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table products enable row level security;
alter table products force row level security;
create policy tenant_isolation on products
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table product_variants enable row level security;
alter table product_variants force row level security;
create policy tenant_isolation on product_variants
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table product_option_groups enable row level security;
alter table product_option_groups force row level security;
create policy tenant_isolation on product_option_groups
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table product_option_items enable row level security;
alter table product_option_items force row level security;
create policy tenant_isolation on product_option_items
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table product_option_group_links enable row level security;
alter table product_option_group_links force row level security;
create policy tenant_isolation on product_option_group_links
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
