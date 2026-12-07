# `cupons/migration` — Tabela do cupom e desconto no pedido

> Spec [008](../008-cupons.md): seção 5, C1 a C7; decisões 134 a 137, 141 e 142 · Depende de: `cupons/contratos` · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/cupons-migration` · Commit: `feat(cupons): tabela do cupom e desconto no pedido (cupons/migration)`
> Escrita contra a `main` em `8fa6577` (PR #123), junto com a execução da `cupons/contratos`.

## Objetivo

Criar a tabela `coupons` e pôr no `orders` o retrato do cupom (`coupon_id`, `coupon_code`, `discount_cents`), com o check do total que desconta o cupom. Nenhum código de API ou de front muda. Todos os testes atuais passam sem mudança.

## Arquivos

```
packages/db/migrations/20270102000001_coupons.sql   novo
packages/db/schema.sql                              regenerado (db:up)
packages/db/src/types.ts                            regenerado (db:types)
packages/db/__tests__/coupons.constraints.test.ts   novo
```

O molde do teste é o [`orders.constraints.test.ts`](../../../packages/db/__tests__/orders.constraints.test.ts) (roda como `foodflow_app`, transação sempre revertida). O passo a passo está no [guia de módulo novo](../../guides/novo-modulo.md), seção 1.

## Migration

**Copie como está.** A condutora já a validou numa transação revertida no banco de dev: o squawk não acusa nada; `up`, `down` e `up` rodam; cada check e índice único recusa o caso errado; o RLS fica habilitado e forçado; a contagem de usos pelo `(tenant_id, coupon_id)` usa o `orders_coupon_idx`. Se algo falhar do seu lado, pare e relate.

O que fica só no service, e não no banco (não é esquecimento):

- a validade, os limites de uso e o primeiro pedido (C4 a C6): dependem da data e de outros pedidos;
- o `coupon_code` do pedido ser igual ao `code` do cupom no momento do pedido: o banco só garante o formato;
- o desconto ser o que a `couponDiscount` calcula: o banco só garante `0 < desconto < subtotal`.

O nome `orders_total_check` não muda: o teste O2 do `orders.constraints.test.ts` continua valendo. O `coupons_rule_check` não se chama `coupons_kind_check` porque esse nome é o do check da coluna `kind`.

```sql
-- migrate:up

-- Cupons (spec 008, seções 4 e 5; decisões 134 a 137, 141 e 142).
-- Regras do squawk desligadas só neste arquivo:
-- Cria uma tabela nova e vazia e acrescenta ao orders três colunas, uma FK, um índice e checks.
-- Em stage e prod ainda não há pedidos: não há tráfego para travar nem linhas para validar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- squawk-ignore-file constraint-missing-not-valid, adding-foreign-key-constraint
-- squawk-ignore-file require-concurrent-index-creation
-- Os drops ficam no migrate:down, que desfaz o que este arquivo criou.
-- squawk-ignore-file ban-drop-table, ban-drop-column, require-concurrent-index-deletion
-- O orders_total_check é trocado pelo que desconta o cupom; o down volta ao antigo.
-- squawk-ignore-file ban-drop-constraint
-- version, números e valores em integer, como nas specs 001 e 004 a 007.
-- squawk-ignore-file prefer-bigint-over-int

-- ── Cupom (C1 a C7; decisões 134, 135, 141 e 142) ─────────────────────────

-- Cupom usado nunca é apagado: arquivar libera o código (decisão 141).
create table coupons (
  id                  uuid not null,
  tenant_id           uuid not null references tenants (id),
  code                text not null check (code ~ '^[A-Z0-9]{3,20}$'),   -- já normalizado (C1)
  kind                text not null check (kind in ('percent', 'fixed')),
  percent             integer check (percent between 1 and 99),
  amount_cents        integer check (amount_cents between 1 and 100000),
  min_order_cents     integer not null default 0 check (min_order_cents between 0 and 10000000),
  starts_on           date,                                                -- datas no fuso do tenant (C4)
  ends_on             date,
  max_uses            integer check (max_uses between 1 and 100000),
  max_uses_per_phone  integer check (max_uses_per_phone between 1 and 100000),
  first_order_only    boolean not null default false,
  active              boolean not null default true,
  featured            boolean not null default false,
  archived_at         timestamptz,
  version             integer not null default 1,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id),
  -- C2: só o campo do tipo é preenchido.
  constraint coupons_rule_check check (
    (kind = 'percent' and percent is not null and amount_cents is null)
    or (kind = 'fixed' and amount_cents is not null and percent is null)
  ),
  -- C3 e decisão 135: no valor fixo, o mínimo passa do desconto, e o total nunca zera.
  constraint coupons_fixed_min_check check (kind <> 'fixed' or min_order_cents > amount_cents),
  constraint coupons_dates_check check (starts_on is null or ends_on is null or starts_on <= ends_on),
  constraint coupons_featured_check check (not featured or archived_at is null)
);
-- Código único entre os não arquivados (C1, decisão 141); um divulgado por tenant (decisão 142).
create unique index coupons_code_key on coupons (tenant_id, code) where archived_at is null;
create unique index coupons_featured_key on coupons (tenant_id) where featured;

-- ── Retrato do cupom no pedido (decisões 135 e 137) ───────────────────────

alter table orders
  add column coupon_id uuid,
  add column coupon_code text check (coupon_code ~ '^[A-Z0-9]{3,20}$'),
  add column discount_cents integer not null default 0;

alter table orders
  add constraint orders_coupon_fkey foreign key (tenant_id, coupon_id) references coupons (tenant_id, id);

alter table orders
  drop constraint orders_total_check,
  add constraint orders_total_check
    check (total_cents = subtotal_cents + delivery_fee_cents - discount_cents),
  add constraint orders_coupon_check check ((coupon_id is null) = (coupon_code is null)),
  -- Sem cupom, desconto zero; com cupom, maior que zero e menor que o subtotal (decisão 135).
  add constraint orders_discount_check check (
    (coupon_id is null and discount_cents = 0)
    or (coupon_id is not null and discount_cents > 0 and discount_cents < subtotal_cents)
  );

-- Contar os usos do cupom (decisão 136). O de telefone já existe (orders_customer_phone_idx).
create index orders_coupon_idx on orders (tenant_id, coupon_id) where coupon_id is not null;

-- ── RLS (spec 000, 5.5) ──────────────────────────────────────────────────

alter table coupons enable row level security;
alter table coupons force row level security;
create policy tenant_isolation on coupons
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

-- migrate:down

drop index orders_coupon_idx;

alter table orders
  drop constraint orders_discount_check,
  drop constraint orders_coupon_check,
  drop constraint orders_total_check,
  add constraint orders_total_check check (total_cents = subtotal_cents + delivery_fee_cents),
  drop constraint orders_coupon_fkey;

-- O drop column leva junto o check da coluna.
alter table orders
  drop column discount_cents,
  drop column coupon_code,
  drop column coupon_id;

drop table coupons;
```

Depois: `npm run db:up -w @foodflow/db` e `npm run db:types -w @foodflow/db`. O `schema.sql` e o `types.ts` regenerados entram no commit.

## Testes (`coupons.constraints.test.ts`)

| # | Caso | Esperado |
|---|---|---|
| M1 | Cupom `percent` 10 · `fixed` 1 500 com mínimo 4 000 | Gravam |
| M2 | `fixed` 2 000 com mínimo 2 000 · `percent` 100 · `percent` 0 | `coupons_fixed_min_check` · `coupons_percent_check` · `coupons_percent_check` |
| M3 | `percent` com `amount_cents` · `fixed` sem `amount_cents` | `coupons_rule_check` nos dois |
| M4 | Código `abc` · `AB` · `PROMO-10` | `coupons_code_check` nos três |
| M5 | `starts_on` depois de `ends_on` · iguais | `coupons_dates_check` · grava |
| M6 | Dois cupons `ABC10` ativos no mesmo tenant · em tenants diferentes · o primeiro arquivado | `coupons_code_key` (23505) · grava · grava |
| M7 | Dois divulgados no mesmo tenant · divulgado e arquivado | `coupons_featured_key` · `coupons_featured_check` |
| M8 | Pedido sem cupom: `discount_cents` omitido | Grava com `0`; `total = subtotal + taxa` |
| M9 | Pedido com cupom: subtotal 5 000, desconto 1 500, total 3 500 | Grava |
| M10 | Total que não desconta · desconto sem cupom · cupom sem código · desconto 0 com cupom · desconto igual ao subtotal | `orders_total_check` · `orders_discount_check` · `orders_coupon_check` · `orders_discount_check` · `orders_discount_check` |
| M11 | Pedido com `coupon_id` de outro tenant | `orders_coupon_fkey` (23503) |
| M12 | RLS: cupom sem tenant definido · de outro tenant · insert com `tenant_id` de outro | Nenhuma linha · nenhuma linha · 42501 |

### Testes que mudam

Nenhum. O `guardrails.test.ts` (G1 a G3) passa a cobrir a `coupons` sozinho. O `ordersOf` dos testes de pedido só compara com `[]`. Se um teste precisar mudar de asserção, ou o `typecheck` da API quebrar com o `types.ts` novo, pare e relate.

## Fora do escopo

- Repositório, serviço e rotas do cupom (`cupons/api-admin`).
- Gravar o desconto no checkout (`pedidos/cupom`).

## Ao terminar

Relatório da etapa 5: M1 a M12, um a um, e a saída do `npm run lint:sql`. Commit local, sem push.
