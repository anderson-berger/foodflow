-- migrate:up

-- Pedido (spec 006, seção 7; decisões 99, 100 e 102 a 112).
-- Regras do squawk desligadas só neste arquivo:
-- Cria tabelas novas e vazias e acrescenta a unit_settings (poucas linhas) uma coluna nula,
-- sem default: não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- Os drops ficam no migrate:down, que desfaz o que este arquivo criou.
-- squawk-ignore-file ban-drop-table, ban-drop-column
-- version, números, minutos e preços em integer, como nas specs 001, 004 e 005.
-- squawk-ignore-file prefer-bigint-over-int

-- ── Cancelamento automático (decisão 100, A1) ─────────────────────────────

alter table unit_settings
  add column auto_cancel_minutes integer check (auto_cancel_minutes between 5 and 60);  -- nulo = desligado

-- ── Contador do número do pedido (decisão 106) ────────────────────────────

-- Uma linha por unidade, criada no primeiro pedido: insert com last_number = 1,
-- on conflict do update set last_number = last_number + 1, returning last_number.
-- Sem cascade: a unidade com pedido não é apagada.
create table unit_order_counters (
  tenant_id    uuid not null,
  unit_id      uuid not null,
  last_number  integer not null default 0 check (last_number >= 0),
  primary key (tenant_id, unit_id),
  foreign key (tenant_id, unit_id) references units (tenant_id, id)
);

-- ── Pedido (seção 7; decisões 99, 103, 104, 107 e 112) ────────────────────

-- Pedido nunca é apagado: sem cascade a partir de units e sem delete na API.
create table orders (
  id                   uuid not null,
  tenant_id            uuid not null,
  unit_id              uuid not null,
  number               integer not null check (number >= 1),
  channel              text not null default 'storefront'
                         check (channel in ('storefront', 'pos', 'whatsapp', 'ifood')),
  status               text not null default 'pending'
                         check (status in ('pending', 'accepted', 'preparing', 'ready',
                                           'out_for_delivery', 'completed', 'rejected', 'cancelled')),
  payment_status       text not null default 'pending' check (payment_status in ('pending', 'paid')),
  fulfillment          text not null check (fulfillment in ('delivery', 'pickup')),
  payment_method       text not null
                         check (payment_method in ('cash', 'pix', 'credit', 'debit', 'meal_voucher')),
  change_for_cents     integer check (change_for_cents between 0 and 10000000),
  customer_name        text not null check (length(customer_name) between 2 and 80),
  customer_phone       text not null check (customer_phone ~ '^\d{10,11}$'),   -- o check de units.phone
  neighborhood_id      uuid,                                                    -- nulo na taxa fixa e na retirada
  neighborhood_name    text check (length(neighborhood_name) between 1 and 60),
  address_line         text check (length(address_line) between 5 and 200),
  address_details      text check (length(address_details) <= 200),
  notes                text check (length(notes) <= 280),
  subtotal_cents       integer not null check (subtotal_cents >= 0),
  delivery_fee_cents   integer not null default 0 check (delivery_fee_cents between 0 and 100000),
  total_cents          integer not null,
  minutes_min          integer not null check (minutes_min between 1 and 300),
  minutes_max          integer not null check (minutes_max between 1 and 300),
  pix_payload          text check (length(pix_payload) between 1 and 512),
  status_reason        text check (length(status_reason) between 3 and 200),
  auto_cancel_at       timestamptz,
  accepted_at          timestamptz,
  finished_at          timestamptz,
  paid_at              timestamptz,
  tracking_token_hash  bytea not null check (length(tracking_token_hash) = 32),  -- sha256 do token
  idempotency_key      uuid not null,
  version              integer not null default 1,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  unique (tenant_id, unit_id, number),
  unique (tenant_id, idempotency_key),
  unique (tracking_token_hash),
  foreign key (tenant_id, unit_id) references units (tenant_id, id),
  -- Bairro da mesma unidade é regra do service (P6); aqui, só do mesmo tenant.
  foreign key (tenant_id, neighborhood_id) references unit_neighborhoods (tenant_id, id),
  -- Valores (P11) e prazo.
  constraint orders_total_check check (total_cents = subtotal_cents + delivery_fee_cents),
  constraint orders_minutes_check check (minutes_min <= minutes_max),
  -- Entrega e retirada (P5, P6, P7).
  constraint orders_pickup_check check (
    fulfillment = 'delivery'
    or (address_line is null and address_details is null and neighborhood_id is null
        and neighborhood_name is null and delivery_fee_cents = 0)
  ),
  constraint orders_delivery_address_check check (fulfillment = 'pickup' or address_line is not null),
  constraint orders_neighborhood_check check ((neighborhood_id is null) = (neighborhood_name is null)),
  -- Pagamento (P10, P13).
  constraint orders_change_check check (
    change_for_cents is null or (payment_method = 'cash' and change_for_cents >= total_cents)
  ),
  constraint orders_pix_check check ((payment_method = 'pix') = (pix_payload is not null)),
  constraint orders_paid_check check ((payment_status = 'paid') = (paid_at is not null)),
  -- Status (S1, S3).
  constraint orders_reason_check check (status not in ('rejected', 'cancelled') or status_reason is not null),
  constraint orders_finished_check check (
    (status in ('completed', 'rejected', 'cancelled')) = (finished_at is not null)
  ),
  constraint orders_accepted_check check (
    status in ('pending', 'rejected', 'cancelled') or accepted_at is not null
  )
);
-- O painel lê por unidade e updated_at (decisão 108); a 010 agrupa pelo telefone (decisão 109).
create index orders_unit_updated_idx on orders (tenant_id, unit_id, updated_at);
create index orders_customer_phone_idx on orders (tenant_id, customer_phone);

-- ── Itens (P1, P2; decisão 102) ───────────────────────────────────────────

-- input = o que o cliente escolheu; quote = a cotação recalculada no checkout (retrato, decisão 14).
create table order_items (
  id                uuid not null,
  tenant_id         uuid not null,
  order_id          uuid not null,
  position          integer not null check (position between 0 and 29),
  kind              text not null check (kind in ('pizza', 'product')),
  quantity          integer not null check (quantity between 1 and 50),
  name              text not null check (length(name) between 1 and 300),   -- o summary da cotação
  size_name         text check (length(size_name) between 1 and 80),        -- só na pizza
  unit_price_cents  integer not null check (unit_price_cents >= 0),
  total_cents       integer not null check (total_cents >= 0),
  notes             text check (length(notes) <= 140),
  input             jsonb not null check (jsonb_typeof(input) = 'object'),
  quote             jsonb not null check (jsonb_typeof(quote) = 'object'),
  created_at        timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  unique (tenant_id, order_id, position),
  foreign key (tenant_id, order_id) references orders (tenant_id, id),
  constraint order_items_size_check check ((kind = 'pizza') = (size_name is not null)),
  constraint order_items_total_check check (total_cents = unit_price_cents * quantity)
);

-- ── RLS (spec 000, 5.5), nas três tabelas novas ──────────────────────────

alter table unit_order_counters enable row level security;
alter table unit_order_counters force row level security;
create policy tenant_isolation on unit_order_counters
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table orders enable row level security;
alter table orders force row level security;
create policy tenant_isolation on orders
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table order_items enable row level security;
alter table order_items force row level security;
create policy tenant_isolation on order_items
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

-- migrate:down

drop table order_items;
drop table orders;
drop table unit_order_counters;

-- O drop column leva junto o check da coluna.
alter table unit_settings
  drop column auto_cancel_minutes;
