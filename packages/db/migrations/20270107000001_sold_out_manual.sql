-- migrate:up

-- O esgotado só volta quando alguém desmarca (decisão 196, que substitui a 191).
-- Saem a hora de volta (sold_out_until) e o modo do esgotado (catalog_settings).
-- É seguro: stage e prod ainda não têm cardápio em uso (decisão 177).
-- Regras do squawk desligadas só neste arquivo:
-- Só apaga coluna e tabela que nenhum código lê mais: não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- O drop é o objetivo da migration.
-- squawk-ignore-file ban-drop-column, ban-drop-table
-- O migrate:down recria as tabelas e as colunas vazias, com os tipos de antes: os checks nascem
-- sobre coluna nova (tudo nulo) e a tabela é nova, sem tráfego.
-- squawk-ignore-file constraint-missing-not-valid, prefer-bigint-over-int

-- Quem já tinha a hora vencida estava disponível na loja: libera. Os outros ficam esgotados.
update menu_products set sold_out = false where sold_out and sold_out_until <= now();
update menu_variants set sold_out = false where sold_out and sold_out_until <= now();
update menu_option_items set sold_out = false where sold_out and sold_out_until <= now();

-- O drop da coluna leva junto o check (sold_out or sold_out_until is null).
alter table menu_products drop column sold_out_until;
alter table menu_variants drop column sold_out_until;
alter table menu_option_items drop column sold_out_until;

drop table catalog_settings;

-- migrate:down

-- A tabela volta vazia (sem linha vale o padrão) e as horas apagadas não voltam.
create table catalog_settings (
  tenant_id      uuid not null references tenants (id),
  sold_out_mode  text not null default 'next_day' check (sold_out_mode in ('next_day', 'manual')),
  version        integer not null default 1,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (tenant_id)
);

alter table catalog_settings enable row level security;
alter table catalog_settings force row level security;
create policy tenant_isolation on catalog_settings
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table menu_products
  add column sold_out_until timestamptz,
  add constraint menu_products_check check (sold_out or sold_out_until is null);
alter table menu_variants
  add column sold_out_until timestamptz,
  add constraint menu_variants_check check (sold_out or sold_out_until is null);
alter table menu_option_items
  add column sold_out_until timestamptz,
  add constraint menu_option_items_check2 check (sold_out or sold_out_until is null);
