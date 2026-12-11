-- migrate:up

-- Uma unidade para cada tenant sem nenhuma (spec 014, decisão 180).
-- O RLS de units vale também para o dono das migrations: o tenant é definido a cada volta.
-- Só dados; em stage e prod não há tenant ainda (decisão 177).
do $$
declare
  t record;
begin
  for t in select id, name from tenants loop
    perform set_config('app.tenant_id', t.id::text, true);
    if not exists (select 1 from units where tenant_id = t.id) then
      insert into units (id, tenant_id, name) values (gen_random_uuid(), t.id, t.name);
    end if;
  end loop;
  perform set_config('app.tenant_id', '', true);
end
$$;

-- migrate:down

-- Nada a desfazer: a unidade criada é igual a uma criada pela tela.
