# T01 — Migration do funcionamento da loja

> Spec [005](../005-funcionamento-loja.md): seção 6, D1, D7, decisões 93 e 94 · Depende de: nada · Modelo: Sonnet · **Revisão Opus: sim**
> Pode correr em paralelo com a T02 e a T03: não mexem nos mesmos arquivos.

## Objetivo

Criar no banco o fuso do restaurante, a pausa da unidade, os turnos, as configurações e os bairros. Nenhum código de API ou de front muda. Todos os testes atuais passam sem mudança.

## Arquivos

```
packages/db/migrations/20261230000001_unit_operation.sql   novo
packages/db/schema.sql                                     regenerado (db:up)
packages/db/src/types.ts                                   regenerado (db:types)
packages/db/__tests__/unit-operation.constraints.test.ts   novo
```

O molde é a [migration da 004](../../../packages/db/migrations/20261220000001_product_catalog.sql) e o [teste de constraints da 004](../../../packages/db/__tests__/product-catalog.constraints.test.ts). O passo a passo está no [guia de módulo novo](../../guides/novo-modulo.md), seção 1.

## Migration

**Copie como está.** A condutora já a validou: o squawk não acusa nada, e o `up` seguido do `down` roda no Postgres do devcontainer. Se algo falhar do seu lado, pare e relate.

O nome único do bairro (sem acento e sem caixa) **não** fica no banco: o `unaccent` não está instalado e não serve a um índice. A regra é do service, na T04.

```sql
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
```

Depois:

```bash
npm run db:up -w @foodflow/db
npm run db:types -w @foodflow/db
npm run lint:sql
```

O `schema.sql` e o `types.ts` entram no commit. Confira também o `npm run db:down -w @foodflow/db` seguido de `db:up`, com o `schema.sql` voltando igual. O Postgres é compartilhado com outras sessões: faça o `down` e o `up` em seguida e deixe a migration **aplicada**.

## Teste: `unit-operation.constraints.test.ts`

Mesma estrutura do teste da 004: o cliente `pg` como `foodflow_app`, uma transação revertida por caso e `set_config('app.tenant_id', …, true)`. Copie os helpers de lá, sem extrair para um arquivo comum. Crie a unidade com um insert direto em `units`.

| # | Caso | Esperado |
|---|---|---|
| T1 | `tenants.time_zone = 'Europe/Lisbon'` | `CHECK_VIOLATION` (`tenants_time_zone_check`) |
| T2 | Tenant novo sem `time_zone` | `'America/Sao_Paulo'` |
| T3 | Turno com `weekday` 7 · `opens_at` 1440 | `CHECK_VIOLATION` |
| T4 | Turno com `opens_at = closes_at` | Passa (24 h) |
| T5 | Turno do tenant A apontando para a unidade do tenant B | `FK_VIOLATION` |
| T6 | `unit_settings` com o modo `fixed` e sem taxa | `CHECK_VIOLATION` |
| T7 | `unit_settings` com `pay_pix` e sem chave | `CHECK_VIOLATION` |
| T8 | `delivery_minutes_min` 70 e `max` 45 | `CHECK_VIOLATION` |
| T9 | `unit_settings` só com as chaves | Entrega `off`, retirada e pagamentos desligados, mínimo 0 |
| T10 | Bairro com taxa 100.001 · nome vazio | `CHECK_VIOLATION` |
| T11 | Apagar uma unidade com bairro | `FK_VIOLATION` (o bairro não tem cascade). Com só turnos e configurações, apaga em cascata |
| T12 | `units.paused_until` de uma unidade existente | Nulo |
| R1 | Com o tenant, as 3 tabelas novas têm uma linha cada. Sem o tenant, 0 | Como o R1 da 004 |

Para os nomes dos checks, confira o `schema.sql` antes de escrever o teste.

**Mais:**

- O guardrails (G1–G6) passa sem mudança.
- `npm run lint:sql` está verde, e o `npm run db:check -w @foodflow/db` não acusa diferença depois do commit.
- Todos os testes atuais passam sem mudança.

## Fora do escopo

Contratos, API, seed e telas: T02 em diante.

## Ao terminar

Relatório da etapa 5: T1 a T12 e R1, um a um, a saída do `lint:sql` e a confirmação do `down` e `up`. Commit local, sem push.
