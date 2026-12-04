-- migrate:up

-- Aparência da loja (spec 007, seções 5, 6.1 e 10; decisões 119 e 123).
-- Regras do squawk desligadas só neste arquivo:
-- Cria uma tabela nova e vazia e acrescenta a products e pizza_flavors uma coluna nula,
-- sem default: não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- Os drops ficam no migrate:down, que desfaz o que este arquivo criou.
-- squawk-ignore-file ban-drop-table, ban-drop-column
-- version em integer, como nas specs 001 e 004 a 006.
-- squawk-ignore-file prefer-bigint-over-int

-- ── Tema e imagens do tenant (uma linha por tenant) ──────────────────────

-- Os ids dos check são os de packages/contracts/src/appearance.ts, na mesma ordem.
-- A chave guarda só o caminho final (decisão 119). O tenant da chave é conferido pela API.
create table tenant_appearance (
  tenant_id      uuid primary key references tenants (id),
  primary_color  text not null default 'manjericao'
                   check (primary_color in ('manjericao', 'anil', 'vinho', 'paprica-escura', 'grafite',
                                            'petroleo', 'berinjela', 'oliva', 'mostarda-escura')),
  background     text not null default 'farinha'
                   check (background in ('farinha', 'neutro', 'creme')),
  font           text not null default 'bricolage-grotesque'
                   check (font in ('bricolage-grotesque', 'dm-sans', 'fraunces', 'nunito', 'outfit',
                                   'lora', 'playfair-display')),
  radius         text not null default 'arredondado'
                   check (radius in ('reto', 'suave', 'arredondado')),
  logo_key       text check (logo_key ~ '^t/[0-9a-f-]{36}/logo/[0-9a-f-]{36}\.(webp|jpg)$'),
  cover_key      text check (cover_key ~ '^t/[0-9a-f-]{36}/cover/[0-9a-f-]{36}\.(webp|jpg)$'),
  version        integer not null default 1,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ── Foto do produto e do sabor (sem default: as linhas existentes ficam sem foto) ──

alter table products
  add column photo_key text check (photo_key ~ '^t/[0-9a-f-]{36}/photo/[0-9a-f-]{36}\.(webp|jpg)$');

alter table pizza_flavors
  add column photo_key text check (photo_key ~ '^t/[0-9a-f-]{36}/photo/[0-9a-f-]{36}\.(webp|jpg)$');

-- ── RLS (spec 000, 5.5) ──────────────────────────────────────────────────

alter table tenant_appearance enable row level security;
alter table tenant_appearance force row level security;
create policy tenant_isolation on tenant_appearance
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

-- migrate:down

drop table tenant_appearance;

-- O drop column leva junto o check da coluna.
alter table pizza_flavors
  drop column photo_key;

alter table products
  drop column photo_key;
