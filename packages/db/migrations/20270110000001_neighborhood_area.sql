-- migrate:up

-- Contorno do bairro de entrega, em GeoJSON Polygon (spec 028, decisão 207).
-- Regras do squawk desligadas só neste arquivo:
-- Só acrescenta colunas opcionais: não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- Os checks nascem sobre colunas novas (tudo nulo): não há linha para validar.
-- squawk-ignore-file constraint-missing-not-valid, adding-field-with-default
-- O drop fica no migrate:down, que desfaz o que este arquivo criou (os checks saem com as colunas).
-- squawk-ignore-file ban-drop-column

alter table unit_neighborhoods
  add column area jsonb,
  add column area_source text,
  add constraint unit_neighborhoods_area_shape_check
    check (jsonb_typeof(area) = 'object' and area->>'type' = 'Polygon'
       and octet_length(area::text) <= 40000),
  add constraint unit_neighborhoods_area_source_check
    check (area_source in ('drawn', 'ibge')),
  add constraint unit_neighborhoods_area_pair_check
    check ((area is null) = (area_source is null));

-- migrate:down

alter table unit_neighborhoods
  drop column area_source,
  drop column area;
