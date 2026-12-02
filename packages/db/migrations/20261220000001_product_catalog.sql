-- migrate:up

-- Catálogo geral e esgotado (spec 004, seção 6; decisões 85, 86, 88 e 90).
-- Regras do squawk desligadas só neste arquivo:
-- Cria tabelas novas e vazias e acrescenta colunas com default constante a tabelas pequenas
-- (o catálogo de pizza tem no máximo 200 linhas por tipo): não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- Os checks novos da pizza só olham colunas que nascem neste arquivo, com default que passa:
-- a varredura é de no máximo 200 linhas, e o NOT VALID não traria ganho.
-- squawk-ignore-file constraint-missing-not-valid
-- Os drops ficam no migrate:down, que desfaz o que este arquivo criou.
-- squawk-ignore-file ban-drop-table, ban-drop-column
-- version, sort e preços em integer, como na 001.
-- squawk-ignore-file prefer-bigint-over-int

-- ── Tabelas ───────────────────────────────────────────────────────────────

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

-- Sem linha = padrões; o primeiro PUT com version 0 cria a linha (como o pizza_settings).
create table catalog_settings (
  tenant_id      uuid not null references tenants (id),
  sold_out_mode  text not null default 'next_day' check (sold_out_mode in ('next_day', 'manual')),
  version        integer not null default 1,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (tenant_id)
);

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

-- ── RLS (spec 000, 5.5), nas sete tabelas novas ───────────────────────────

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

alter table catalog_settings enable row level security;
alter table catalog_settings force row level security;
create policy tenant_isolation on catalog_settings
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

-- migrate:down

-- O drop column leva junto o check que usa a coluna.
alter table option_items
  drop column sold_out_until,
  drop column sold_out;

alter table pizza_flavors
  drop column sold_out_until,
  drop column sold_out,
  drop column featured;

drop table catalog_settings;
drop table product_option_group_links;
drop table product_option_items;
drop table product_option_groups;
drop table product_variants;
drop table products;
drop table product_categories;
