-- migrate:up

-- Endereço estruturado da loja e cache de CEP e geocodificação (spec 023, decisões 198 e 201).
-- Regras do squawk desligadas só neste arquivo:
-- Só acrescenta colunas opcionais em units e cria uma tabela nova e vazia: não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- Os checks nascem sobre colunas novas (tudo nulo): não há linha para validar.
-- squawk-ignore-file constraint-missing-not-valid, adding-field-with-default
-- O drop fica no migrate:down, que desfaz o que este arquivo criou (os checks saem com as colunas).
-- squawk-ignore-file ban-drop-table, ban-drop-column

alter table units
  add column postal_code     text check (postal_code ~ '^\d{8}$'),
  add column street          text check (length(street) between 1 and 120),
  add column street_number   text check (length(street_number) between 1 and 20),
  add column complement      text check (length(complement) between 1 and 80),
  add column district        text check (length(district) between 1 and 80),
  add column city            text check (length(city) between 1 and 80),
  add column state           text check (state ~ '^[A-Z]{2}$'),
  add column city_ibge_code  text check (city_ibge_code ~ '^\d{7}$'),
  add column latitude        numeric(9, 6) check (latitude between -90 and 90),
  add column longitude       numeric(9, 6) check (longitude between -180 and 180),
  add constraint units_location_pair_check
    check ((latitude is null) = (longitude is null)),
  add constraint units_address_complete_check
    check ((postal_code is null) = (street is null)
       and (postal_code is null) = (street_number is null)
       and (postal_code is null) = (district is null)
       and (postal_code is null) = (city is null)
       and (postal_code is null) = (state is null));

-- Cache global (sem tenant): o mesmo CEP serve a todas as lojas. Só a API grava e lê.
create table geo_lookups (
  kind        text not null check (kind in ('cep', 'geocode')),
  key         text not null check (length(key) between 1 and 300),
  payload     jsonb not null,
  fetched_at  timestamptz not null default now(),
  primary key (kind, key)
);

-- migrate:down

drop table geo_lookups;

alter table units
  drop column longitude,
  drop column latitude,
  drop column city_ibge_code,
  drop column state,
  drop column city,
  drop column district,
  drop column complement,
  drop column street_number,
  drop column street,
  drop column postal_code;
