# `pedidos/migration` — Tabelas do pedido

> Spec [006](../006-pedido.md): seção 7, P5–P13, S1, S3, A1; decisões 99, 100, 106, 107 e 112 · Depende de: nada · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/pedidos-migration` · Commit: `feat(pedidos): tabelas do pedido (pedidos/migration)`
> Pode correr em paralelo com `pedidos/contratos` e `carrinho/entrada-no-item`: não mexem nos mesmos arquivos.

## Objetivo

Criar no banco o pedido, os itens, o contador do número por unidade e a coluna do cancelamento automático. Nenhum código de API ou de front muda. Todos os testes atuais passam sem mudança.

## Arquivos

```
packages/db/migrations/20261231000001_orders.sql   novo
packages/db/schema.sql                             regenerado (db:up)
packages/db/src/types.ts                           regenerado (db:types)
packages/db/__tests__/orders.constraints.test.ts   novo
```

O molde é a [migration da 005](../../../packages/db/migrations/20261230000001_unit_operation.sql) e o [teste de constraints da 005](../../../packages/db/__tests__/unit-operation.constraints.test.ts). O passo a passo está no [guia de módulo novo](../../guides/novo-modulo.md), seção 1.

## Migration

**Copie como está.** A condutora já a validou num banco descartável: o squawk não acusa nada; `up`, `down` e `up` rodam; os guardrails G1–G6 passam; como `foodflow_app`, um pedido válido grava, e o RLS esconde as linhas sem tenant e de outro tenant. Se algo falhar do seu lado, pare e relate.

Duas regras ficam só no service, e não no banco (não é esquecimento):

- o bairro ser **da mesma unidade** do pedido (P6): a FK só garante o mesmo tenant;
- a ordem das transições (S1): o banco só garante a coerência das datas com o status.

O troco também é conferido no service, antes de gravar, para devolver o `change_too_small` (P10); o check do banco é a rede de segurança.

**O contador começa em 1 no insert.** Com o default (0), o primeiro pedido sairia com número 0, e o check `number >= 1` recusaria. A `pedidos/api-checkout` usa o insert do comentário da migration.

```sql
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
```

Depois:

```bash
npm run db:up -w @foodflow/db
npm run db:types -w @foodflow/db
npm run lint:sql
```

O `schema.sql` e o `types.ts` entram no commit. Confira também o `npm run db:down -w @foodflow/db` seguido de `db:up`, com o `schema.sql` voltando igual. O Postgres é compartilhado com outras sessões: faça o `down` e o `up` em seguida e deixe a migration **aplicada**.

## Teste: `orders.constraints.test.ts`

Mesma estrutura do teste da 005: o cliente `pg` como `foodflow_app`, uma transação revertida por caso e `set_config('app.tenant_id', …, true)`. Copie os helpers de lá, sem extrair para um arquivo comum. Crie a unidade e o bairro com inserts diretos. Um helper `insertOrder(tenantId, unitId, extra)` monta um pedido válido de retirada em dinheiro (subtotal = total, sem endereço), e cada caso muda só o que testa.

| # | Caso | Esperado |
|---|---|---|
| O1 | Pedido de retirada válido · pedido de entrega com Pix, endereço, taxa e `pix_payload` | Passam. `status` `pending`, `payment_status` `pending`, `channel` `storefront`, `version` 1 |
| O2 | `total_cents` diferente de `subtotal_cents + delivery_fee_cents` | `CHECK_VIOLATION` (`orders_total_check`) |
| O3 | Retirada com `address_line` · com `delivery_fee_cents` 500 | `CHECK_VIOLATION` (`orders_pickup_check`) nos dois |
| O4 | Entrega sem `address_line` | `CHECK_VIOLATION` (`orders_delivery_address_check`) |
| O5 | `neighborhood_id` sem `neighborhood_name` | `CHECK_VIOLATION` (`orders_neighborhood_check`) |
| O6 | `change_for_cents` no Pix · no dinheiro, menor que o total | `CHECK_VIOLATION` (`orders_change_check`) nos dois |
| O7 | Pix sem `pix_payload` · dinheiro com `pix_payload` | `CHECK_VIOLATION` (`orders_pix_check`) nos dois |
| O8 | `payment_status` `paid` sem `paid_at` | `CHECK_VIOLATION` (`orders_paid_check`) |
| O9 | `status` `cancelled` sem `status_reason` · `completed` sem `finished_at` · `preparing` sem `accepted_at` | `orders_reason_check` · `orders_finished_check` · `orders_accepted_check` |
| O10 | `status` `cancelled` com motivo e `finished_at`, sem `accepted_at` | Passa (o cancelamento automático sai de `pending`) |
| O11 | `customer_phone` `'(11) 98765-4321'` · `customer_name` `'A'` | `CHECK_VIOLATION` nos dois |
| O12 | Dois pedidos com o mesmo `number` na mesma unidade · o mesmo `number` em unidades diferentes | `UNIQUE_VIOLATION` · passa |
| O13 | A mesma `idempotency_key` duas vezes no tenant · em tenants diferentes | `UNIQUE_VIOLATION` · passa |
| O14 | Pedido do tenant A apontando para a unidade do tenant B · para o bairro do tenant B | `FK_VIOLATION` nos dois |
| O15 | `tracking_token_hash` com 16 bytes | `CHECK_VIOLATION` |
| O16 | Apagar a unidade de um pedido | `FK_VIOLATION` |
| I1 | Item de pizza sem `size_name` · de produto com `size_name` | `CHECK_VIOLATION` (`order_items_size_check`) |
| I2 | `total_cents` diferente de `unit_price_cents * quantity` | `CHECK_VIOLATION` (`order_items_total_check`) |
| I3 | `input` igual a `'[]'` · `position` 30 · `quantity` 51 | `CHECK_VIOLATION` nos três |
| I4 | Duas linhas com a mesma `position` no pedido | `UNIQUE_VIOLATION` |
| N1 | O insert do contador duas vezes na mesma unidade | Devolve 1 e depois 2 |
| N2 | `unit_settings.auto_cancel_minutes` 4 · 61 · nulo · 10 | `CHECK_VIOLATION` · `CHECK_VIOLATION` · passa · passa |
| R1 | Com o tenant, as 3 tabelas novas têm uma linha cada. Sem o tenant, 0. Com o outro tenant, 0 | Como o R1 da 005 |

Os nomes dos checks sem `constraint` explícito (como os das colunas) vêm do `schema.sql`: confira antes de escrever o teste. Defina `UNIQUE_VIOLATION = '23505'` junto dos outros códigos.

**Mais:**

- O guardrails (G1–G6) passa sem mudança.
- `npm run lint:sql` está verde, e o `npm run db:check -w @foodflow/db` não acusa diferença depois do commit.
- Todos os testes atuais passam sem mudança.

## Fora do escopo

Contratos (`pedidos/contratos`), API, seed e telas.

## Ao terminar

Relatório da etapa 5: O1 a O16, I1 a I4, N1, N2 e R1, um a um, a saída do `lint:sql` e a confirmação do `down` e `up`. Commit local, sem push.
