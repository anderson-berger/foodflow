-- migrate:up

-- Cardápio unificado (spec 013, seções 4.1 a 4.5 e 5; decisões 169 a 176).
-- Regras do squawk desligadas só neste arquivo:
-- Cria 14 tabelas novas e vazias e troca dois checks do order_items. Em stage e prod ainda não
-- há pedidos: não há tráfego para travar nem linhas para validar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- squawk-ignore-file constraint-missing-not-valid
-- Os drops ficam no migrate:down, que desfaz o que este arquivo criou.
-- squawk-ignore-file ban-drop-table
-- Os checks kind e size do order_items são trocados; o down volta aos antigos.
-- squawk-ignore-file ban-drop-constraint
-- version, números e valores em integer, como nas specs 001 e 004 a 007.
-- squawk-ignore-file prefer-bigint-over-int
--
-- Fica para o serviço (cardapio/api-admin), com a trava por tenant:
-- a faixa e os preços próprios do produto na grade da categoria;
-- grupo de grade ligado só a categoria ou produto da mesma grade;
-- grupo com opção de combo só em produto sem grade;
-- preços completos;
-- nome de ingrediente único.

-- ── Grade, tamanho e faixa (4.1) ─────────────────────────────────────────

create table menu_size_grids (
  id                       uuid not null,
  tenant_id                uuid not null references tenants (id),
  name                     text not null check (length(name) between 1 and 40),
  part_label               text not null default 'sabor' check (length(part_label) between 1 and 20),
  part_label_plural        text not null default 'sabores' check (length(part_label_plural) between 1 and 20),
  pricing_rule             text not null default 'highest' check (pricing_rule in ('highest', 'average')),
  fraction_option_pricing  text not null default 'full' check (fraction_option_pricing in ('full', 'proportional')),
  allow_mixed_categories   boolean not null default true,
  sort                     integer not null default 0,
  version                  integer not null default 1,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id)
);

create table menu_sizes (
  id           uuid not null,
  tenant_id    uuid not null references tenants (id),
  grid_id      uuid not null,
  name         text not null check (length(name) between 1 and 40),
  diameter_cm  integer check (diameter_cm between 10 and 80),
  slices       integer check (slices between 1 and 24),
  max_parts    integer not null default 1 check (max_parts between 1 and 4),
  sort         integer not null default 0,
  active       boolean not null default false,   -- nasce inativo (4.1)
  version      integer not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  unique (tenant_id, grid_id, id),
  foreign key (tenant_id, grid_id) references menu_size_grids (tenant_id, id)
);

create table menu_tiers (
  id          uuid not null,
  tenant_id   uuid not null references tenants (id),
  grid_id     uuid not null,
  name        text not null check (length(name) between 1 and 40),
  sort        integer not null default 0,
  version     integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  unique (tenant_id, grid_id, id),
  foreign key (tenant_id, grid_id) references menu_size_grids (tenant_id, id)
);

-- A faixa e o tamanho são da mesma grade: as duas FKs compostas levam o grid_id (seção 5).
create table menu_tier_prices (
  tenant_id    uuid not null references tenants (id),
  grid_id      uuid not null,
  tier_id      uuid not null,
  size_id      uuid not null,
  price_cents  integer not null check (price_cents between 0 and 1000000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (tenant_id, tier_id, size_id),
  foreign key (tenant_id, grid_id, tier_id) references menu_tiers (tenant_id, grid_id, id) on delete cascade,
  foreign key (tenant_id, grid_id, size_id) references menu_sizes (tenant_id, grid_id, id) on delete cascade
);
create index menu_tier_prices_size_idx on menu_tier_prices (tenant_id, size_id);

-- ── Categoria e produto (4.2 e 4.3) ──────────────────────────────────────

create table menu_categories (
  id          uuid not null,
  tenant_id   uuid not null references tenants (id),
  name        text not null check (length(name) between 1 and 40),
  grid_id     uuid,
  sort        integer not null default 0,
  active      boolean not null default true,
  version     integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  foreign key (tenant_id, grid_id) references menu_size_grids (tenant_id, id)
);

create table menu_products (
  id              uuid not null,
  tenant_id       uuid not null references tenants (id),
  category_id     uuid not null,
  name            text not null check (length(name) between 1 and 60),
  description     text not null default '' check (length(description) <= 300),
  color           text check (color ~ '^#[0-9a-f]{6}$'),   -- nula = paleta de reserva da loja
  photo_key       text check (photo_key ~ '^t/[0-9a-f-]{36}/photo/[0-9a-f-]{36}\.(webp|jpg)$'),
  tier_id         uuid,
  featured        boolean not null default false,
  active          boolean not null default true,
  sold_out        boolean not null default false,
  sold_out_until  timestamptz,                              -- null com sold_out = até reativar
  version         integer not null default 1,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  foreign key (tenant_id, category_id) references menu_categories (tenant_id, id),
  foreign key (tenant_id, tier_id) references menu_tiers (tenant_id, id),
  check (sold_out or sold_out_until is null)
);
create index menu_products_category_idx on menu_products (tenant_id, category_id);
create index menu_products_tier_idx on menu_products (tenant_id, tier_id);

create table menu_product_prices (
  tenant_id    uuid not null references tenants (id),
  product_id   uuid not null,
  size_id      uuid not null,
  price_cents  integer not null check (price_cents between 0 and 1000000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (tenant_id, product_id, size_id),
  foreign key (tenant_id, product_id) references menu_products (tenant_id, id) on delete cascade,
  foreign key (tenant_id, size_id) references menu_sizes (tenant_id, id) on delete cascade
);
create index menu_product_prices_size_idx on menu_product_prices (tenant_id, size_id);

create table menu_variants (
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
  foreign key (tenant_id, product_id) references menu_products (tenant_id, id),
  check (sold_out or sold_out_until is null)
);
create index menu_variants_product_idx on menu_variants (tenant_id, product_id);

-- ── Ingrediente (4.4) ────────────────────────────────────────────────────

-- O nome único (sem acento e sem caixa) é regra do service: o unaccent não está instalado
-- e não serve a um índice (spec 005, seção 6).
create table menu_ingredients (
  id          uuid not null,
  tenant_id   uuid not null references tenants (id),
  name        text not null check (length(name) between 1 and 40),
  version     integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id)
);

-- Apagar o ingrediente tira ele dos produtos (4.4).
create table menu_product_ingredients (
  tenant_id      uuid not null references tenants (id),
  product_id     uuid not null,
  ingredient_id  uuid not null,
  sort           integer not null default 0,
  created_at     timestamptz not null default now(),
  primary key (tenant_id, product_id, ingredient_id),
  foreign key (tenant_id, product_id) references menu_products (tenant_id, id) on delete cascade,
  foreign key (tenant_id, ingredient_id) references menu_ingredients (tenant_id, id) on delete cascade
);
create index menu_product_ingredients_ingredient_idx on menu_product_ingredients (tenant_id, ingredient_id);

-- ── Grupo de opções e combo (4.5) ────────────────────────────────────────

create table menu_option_groups (
  id              uuid not null,
  tenant_id       uuid not null references tenants (id),
  name            text not null check (length(name) between 1 and 40),
  min_select      integer not null check (min_select >= 0),
  max_select      integer not null check (max_select >= 1),
  grid_id         uuid,
  allow_per_part  boolean not null default false,
  sort            integer not null default 0,
  active          boolean not null default true,
  version         integer not null default 1,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  foreign key (tenant_id, grid_id) references menu_size_grids (tenant_id, id),
  check (min_select <= max_select),
  check (not allow_per_part or grid_id is not null)
);

create table menu_option_items (
  id              uuid not null,
  tenant_id       uuid not null references tenants (id),
  group_id        uuid not null,
  name            text check (length(name) between 1 and 60),
  price_cents     integer check (price_cents between 0 and 1000000),
  variant_id      uuid,
  sort            integer not null default 0,
  active          boolean not null default true,
  sold_out        boolean not null default false,
  sold_out_until  timestamptz,
  version         integer not null default 1,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  foreign key (tenant_id, group_id) references menu_option_groups (tenant_id, id),
  foreign key (tenant_id, variant_id) references menu_variants (tenant_id, id),
  -- Nome ou variação, nunca os dois e nunca nenhum (seção 5).
  check ((name is null) <> (variant_id is null)),
  -- O combo tem acréscimo (decisão 173).
  check (variant_id is null or price_cents is not null),
  check (sold_out or sold_out_until is null)
);
create index menu_option_items_group_idx on menu_option_items (tenant_id, group_id);
create index menu_option_items_variant_idx on menu_option_items (tenant_id, variant_id);

create table menu_option_item_prices (
  tenant_id    uuid not null references tenants (id),
  item_id      uuid not null,
  size_id      uuid not null,
  price_cents  integer not null check (price_cents between 0 and 1000000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (tenant_id, item_id, size_id),
  foreign key (tenant_id, item_id) references menu_option_items (tenant_id, id) on delete cascade,
  foreign key (tenant_id, size_id) references menu_sizes (tenant_id, id) on delete cascade
);
create index menu_option_item_prices_size_idx on menu_option_item_prices (tenant_id, size_id);

-- A ligação aponta para uma categoria ou para um produto, nunca os dois.
create table menu_option_group_links (
  id           uuid not null,
  tenant_id    uuid not null references tenants (id),
  group_id     uuid not null,
  category_id  uuid,
  product_id   uuid,
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  unique (tenant_id, group_id, category_id),
  unique (tenant_id, group_id, product_id),
  foreign key (tenant_id, group_id) references menu_option_groups (tenant_id, id),
  foreign key (tenant_id, category_id) references menu_categories (tenant_id, id),
  foreign key (tenant_id, product_id) references menu_products (tenant_id, id),
  check (num_nonnulls(category_id, product_id) = 1)
);
create index menu_option_group_links_category_idx on menu_option_group_links (tenant_id, category_id);
create index menu_option_group_links_product_idx on menu_option_group_links (tenant_id, product_id);

-- ── Pedido: kind = 'item' (decisão 176) ──────────────────────────────────

-- No item novo, o size_name guarda o rótulo do tamanho ou da variação, ou nulo na variação única.
alter table order_items
  drop constraint order_items_kind_check,
  drop constraint order_items_size_check,
  add constraint order_items_kind_check check (kind in ('pizza', 'product', 'item')),
  add constraint order_items_size_check check (
    (kind = 'pizza' and size_name is not null)
    or (kind = 'product' and size_name is null)
    or kind = 'item'
  );

-- ── RLS (spec 000, 5.5) ──────────────────────────────────────────────────

alter table menu_size_grids enable row level security;
alter table menu_size_grids force row level security;
create policy tenant_isolation on menu_size_grids
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_sizes enable row level security;
alter table menu_sizes force row level security;
create policy tenant_isolation on menu_sizes
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_tiers enable row level security;
alter table menu_tiers force row level security;
create policy tenant_isolation on menu_tiers
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_tier_prices enable row level security;
alter table menu_tier_prices force row level security;
create policy tenant_isolation on menu_tier_prices
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_categories enable row level security;
alter table menu_categories force row level security;
create policy tenant_isolation on menu_categories
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_products enable row level security;
alter table menu_products force row level security;
create policy tenant_isolation on menu_products
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_product_prices enable row level security;
alter table menu_product_prices force row level security;
create policy tenant_isolation on menu_product_prices
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_variants enable row level security;
alter table menu_variants force row level security;
create policy tenant_isolation on menu_variants
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_ingredients enable row level security;
alter table menu_ingredients force row level security;
create policy tenant_isolation on menu_ingredients
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_product_ingredients enable row level security;
alter table menu_product_ingredients force row level security;
create policy tenant_isolation on menu_product_ingredients
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_option_groups enable row level security;
alter table menu_option_groups force row level security;
create policy tenant_isolation on menu_option_groups
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_option_items enable row level security;
alter table menu_option_items force row level security;
create policy tenant_isolation on menu_option_items
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_option_item_prices enable row level security;
alter table menu_option_item_prices force row level security;
create policy tenant_isolation on menu_option_item_prices
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_option_group_links enable row level security;
alter table menu_option_group_links force row level security;
create policy tenant_isolation on menu_option_group_links
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

-- migrate:down

alter table order_items
  drop constraint order_items_kind_check,
  drop constraint order_items_size_check,
  add constraint order_items_kind_check check (kind in ('pizza', 'product')),
  add constraint order_items_size_check check ((kind = 'pizza') = (size_name is not null));

drop table menu_option_group_links;
drop table menu_option_item_prices;
drop table menu_option_items;
drop table menu_option_groups;
drop table menu_product_ingredients;
drop table menu_ingredients;
drop table menu_variants;
drop table menu_product_prices;
drop table menu_products;
drop table menu_categories;
drop table menu_tier_prices;
drop table menu_tiers;
drop table menu_sizes;
drop table menu_size_grids;
