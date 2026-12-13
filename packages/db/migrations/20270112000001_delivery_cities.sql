-- migrate:up

-- Entrega por seleção: a cidade fica na própria unit_neighborhoods (spec 032, decisão 211).
-- Regras do squawk desligadas só neste arquivo:
-- Tabela pequena (bairros de uma loja) e sem tráfego em stage e prod: nada para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- Os checks nascem sobre colunas novas (kind tem padrão, o resto é nulo): não há linha para validar.
-- squawk-ignore-file constraint-missing-not-valid, adding-field-with-default
-- O drop fica no migrate:down, que desfaz o que este arquivo criou (os checks saem com as colunas).
-- A troca do check de geo_lookups é por um mais largo (e o inverso no down).
-- squawk-ignore-file ban-drop-column, ban-drop-constraint

alter table unit_neighborhoods
  add column kind            text not null default 'neighborhood' check (kind in ('neighborhood', 'city')),
  add column city_ibge_code  text check (city_ibge_code ~ '^\d{7}$'),
  add column city_name       text check (length(city_name) between 1 and 120),
  add column state           text check (state ~ '^[A-Z]{2}$'),
  add constraint unit_neighborhoods_city_shape_check
    check (kind <> 'city' or (city_ibge_code is not null and area is null));

-- As linhas antigas valem na cidade da loja. A tabela tem FORCE ROW LEVEL SECURITY e o dono
-- da migration não ignora a RLS: solta o force só durante o backfill e põe de volta.
alter table units no force row level security;
alter table unit_neighborhoods no force row level security;

update unit_neighborhoods n
   set city_ibge_code = u.city_ibge_code,
       city_name      = u.city,
       state          = u.state
  from units u
 where u.tenant_id = n.tenant_id
   and u.id = n.unit_id
   and u.city_ibge_code is not null;

alter table units force row level security;
alter table unit_neighborhoods force row level security;

-- geo_lookups passa a guardar a lista de municípios por UF e a marca "cidade já buscada".
alter table geo_lookups drop constraint geo_lookups_kind_check;
alter table geo_lookups
  add constraint geo_lookups_kind_check
    check (kind in ('cep', 'geocode', 'cities', 'neighborhoods')) not valid;
alter table geo_lookups validate constraint geo_lookups_kind_check;

-- migrate:down

delete from geo_lookups where kind in ('cities', 'neighborhoods');

alter table geo_lookups drop constraint geo_lookups_kind_check;
alter table geo_lookups
  add constraint geo_lookups_kind_check check (kind in ('cep', 'geocode')) not valid;
alter table geo_lookups validate constraint geo_lookups_kind_check;

-- Linhas de cidade inteira não existiam antes: saem junto.
alter table unit_neighborhoods no force row level security;
delete from unit_neighborhoods where kind = 'city';
alter table unit_neighborhoods force row level security;

alter table unit_neighborhoods
  drop column state,
  drop column city_name,
  drop column city_ibge_code,
  drop column kind;
