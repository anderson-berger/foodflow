-- migrate:up

-- Malha de bairros do IBGE, global, e o código do bairro oficial em unit_neighborhoods (spec 031, decisão 210).
-- Regras do squawk desligadas só neste arquivo:
-- Cria uma tabela nova e vazia e acrescenta colunas opcionais: não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- Os checks nascem sobre colunas novas (tudo nulo): não há linha para validar.
-- squawk-ignore-file constraint-missing-not-valid, adding-field-with-default
-- O drop fica no migrate:down, que desfaz o que este arquivo criou (os checks saem com as colunas).
-- squawk-ignore-file ban-drop-table, ban-drop-column

-- Global (sem tenant): o mesmo bairro serve a todas as lojas. Só a API grava e lê.
create table geo_neighborhoods (
  code            text primary key check (code ~ '^\d{10}$'),
  city_ibge_code  text not null check (city_ibge_code ~ '^\d{7}$'),
  city_name       text not null check (length(city_name) between 1 and 120),
  state           text not null check (state ~ '^[A-Z]{2}$'),
  name            text not null check (length(name) between 1 and 120),
  area            jsonb not null,
  loaded_at       timestamptz not null default now(),
  constraint geo_neighborhoods_area_shape_check
    check (jsonb_typeof(area) = 'object' and area->>'type' = 'Polygon'
       and octet_length(area::text) <= 40000)
);

create index geo_neighborhoods_city_idx on geo_neighborhoods (city_ibge_code);

alter table unit_neighborhoods
  add column ibge_code text check (ibge_code ~ '^\d{10}$'),
  add constraint unit_neighborhoods_ibge_source_check
    check ((ibge_code is not null) = coalesce(area_source = 'ibge', false));

-- migrate:down

alter table unit_neighborhoods
  drop column ibge_code;

drop table geo_neighborhoods;
