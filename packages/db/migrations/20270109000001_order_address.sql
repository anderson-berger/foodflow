-- migrate:up

-- Endereço do pedido em campos (spec 025, decisão 198). O address_line continua, montado pelo servidor.
-- Regras do squawk desligadas só neste arquivo:
-- Só acrescenta colunas opcionais em orders: o lock é breve e a tabela é pequena.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- Os checks nascem sobre colunas novas (tudo nulo): não há linha para validar.
-- squawk-ignore-file constraint-missing-not-valid, adding-field-with-default
-- O drop de constraint refaz o orders_pickup_check (mesma regra, com as colunas novas), e o down desfaz tudo.
-- squawk-ignore-file ban-drop-constraint, ban-drop-column

alter table orders
  add column postal_code     text check (postal_code ~ '^\d{8}$'),
  add column street          text check (length(street) between 1 and 120),
  add column street_number   text check (length(street_number) between 1 and 20),
  add column district        text check (length(district) between 1 and 80),
  add column city            text check (length(city) between 1 and 80),
  add column state           text check (state ~ '^[A-Z]{2}$'),
  add column city_ibge_code  text check (city_ibge_code ~ '^\d{7}$'),
  -- Rua, número, bairro, cidade e UF vêm juntos ou ficam todos nulos; o CEP pode faltar.
  add constraint orders_address_complete_check
    check ((street is null) = (street_number is null)
       and (street is null) = (district is null)
       and (street is null) = (city is null)
       and (street is null) = (state is null)),
  -- Sem rua não há CEP nem código IBGE.
  add constraint orders_address_extras_check
    check (street is not null or (postal_code is null and city_ibge_code is null));

-- Retirada não tem endereço: as colunas novas entram na regra.
alter table orders drop constraint orders_pickup_check;
alter table orders
  add constraint orders_pickup_check check (
    fulfillment = 'delivery'
    or (address_line is null and address_details is null and neighborhood_id is null
        and neighborhood_name is null and delivery_fee_cents = 0
        and postal_code is null and street is null and street_number is null
        and district is null and city is null and state is null and city_ibge_code is null)
  ) not valid;
alter table orders validate constraint orders_pickup_check;

-- migrate:down

alter table orders drop constraint orders_pickup_check;
alter table orders
  add constraint orders_pickup_check check (
    fulfillment = 'delivery'
    or (address_line is null and address_details is null and neighborhood_id is null
        and neighborhood_name is null and delivery_fee_cents = 0)
  ) not valid;
alter table orders validate constraint orders_pickup_check;

alter table orders
  drop column city_ibge_code,
  drop column state,
  drop column city,
  drop column district,
  drop column street_number,
  drop column street,
  drop column postal_code;
