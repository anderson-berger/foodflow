# T01 — Migration do catálogo geral

> Spec [004](../004-catalogo-geral.md): seção 6 · Depende de: nada · Modelo: Sonnet · **Revisão Opus: sim**
> Pode correr em paralelo com a T02: não mexem nos mesmos arquivos.

## Objetivo

Criar no banco as tabelas de produto e o `catalog_settings`. Acrescentar o esgotado e o destaque às tabelas de pizza. Nenhum código da API, dos contratos ou dos fronts muda. Os testes atuais passam sem mudança.

## Arquivos

```
packages/db/migrations/20261220000001_product_catalog.sql   novo
packages/db/schema.sql                                      regenerado (db:up)
packages/db/src/types.ts                                    regenerado (db:types)
packages/db/__tests__/product-catalog.constraints.test.ts   novo
```

O molde é a [migration da 001](../../../packages/db/migrations/20261210000001_pizza_catalog.sql) e o [teste de constraints da 001](../../../packages/db/__tests__/pizza-catalog.constraints.test.ts). Leia os dois antes de começar. O passo a passo está no [guia de módulo novo](../../guides/novo-modulo.md), seção 1.

## Código

### Migration

Copie como está. Se o squawk acusar uma regra que não está ignorada no cabeçalho, **pare e relate**. Não acrescente um `squawk-ignore` sem justificativa revisada.

```sql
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
```

### Aplicar e regenerar

```bash
npm run db:up -w @foodflow/db
npm run db:types -w @foodflow/db
npm run lint:sql
```

O `schema.sql` e o `types.ts` entram no mesmo commit. Confira também o `migrate:down`: rode `npm run db:down -w @foodflow/db`, depois `db:up` de novo, e veja que o `schema.sql` volta igual.

### Teste: `product-catalog.constraints.test.ts`

Mesma estrutura do teste da 001: o cliente `pg` como `foodflow_app`, uma transação revertida por caso e `set_config('app.tenant_id', …, true)`. Copie de lá os helpers `inRolledBackTransaction`, `createTenant` e `setTenant` e as constantes `CHECK_VIOLATION` e `FK_VIOLATION`. **Não os extraia para um arquivo comum**: o teste da 001 não muda.

Escreva os helpers de inserção `insertCategory`, `insertProduct`, `insertVariant`, `insertGroup`, `insertItem`, `insertLink` e `insertFullCatalog`, este último com uma linha em cada uma das 7 tabelas novas.

## Critérios de aceite

Cada linha vira um `it`. Para os casos de erro, confira o `code` e, nos checks, o nome da constraint. O Postgres dá nome automático aos checks de coluna (`<tabela>_<coluna>_check`) e aos de tabela (`<tabela>_check`, `<tabela>_check1`…). Confirme o nome real no `schema.sql` antes de escrever o teste.

| # | Caso | Esperado |
|---|---|---|
| T1 | Produto do tenant A apontando para uma categoria do tenant B | `FK_VIOLATION` |
| T2 | Variação do tenant A apontando para um produto do tenant B | `FK_VIOLATION` |
| T3 | Ligação do tenant A com um grupo do tenant B | `FK_VIOLATION` |
| T4 | Variação com `price_cents` −1 e 1.000.001 (`it.each`) | `CHECK_VIOLATION` |
| T5 | Opção de produto com `price_cents` −1 | `CHECK_VIOLATION` |
| T6 | Grupo com `min_select` 2 e `max_select` 1 | `CHECK_VIOLATION` |
| T7 | `sold_out = false` com `sold_out_until` preenchido, em `products`, `product_variants`, `product_option_items`, `pizza_flavors` e `option_items` (`it.each`) | `CHECK_VIOLATION` |
| T8 | `sold_out = true` com `sold_out_until` nulo e com uma data (`it.each`) | Passa |
| T9 | `catalog_settings` com `sold_out_mode = 'forever'` | `CHECK_VIOLATION` |
| T10 | `catalog_settings` sem `sold_out_mode` | Grava `'next_day'` |
| T11 | Sabor de pizza já existente (insert sem as colunas novas) | `featured`, `sold_out` falsos e `sold_out_until` nulo |
| T12 | Apagar um produto que tem variação | `FK_VIOLATION` (sem cascade) |
| R1 | Com o tenant, cada uma das 7 tabelas tem uma linha. Sem o tenant, cada uma tem 0 | Como o teste de RLS da 001 |

**Mais:**

- O guardrails (G1 a G6) passa sem mudança. Ele já confere RLS forçado, `tenant_id` e FK composta nas tabelas novas.
- Todos os testes atuais passam sem mudança, inclusive os da API de pizza, que usam `selectAll()` em `pizza_flavors` e `option_items`.
- `npm run lint:sql` está verde.
- O `npm run db:check -w @foodflow/db` não acusa diferença depois do commit.

## Fora do escopo

- Contratos, API, seed, store-core e telas: T02 em diante.
- O mapeamento das colunas novas da pizza para a API: T06.
- Documentação de domínio: T03 cria o `docs/domains/produtos.md`.

## Ao terminar

Relatório da etapa 5, como na 003-T05:
- os critérios T1 a T12 e R1, um a um;
- a saída do `lint:sql`;
- a confirmação do `db:down` seguido de `db:up`.

Commit local, sem push.
