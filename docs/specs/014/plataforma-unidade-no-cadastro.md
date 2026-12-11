# `plataforma/unidade-no-cadastro`: a unidade nasce com o tenant

> Spec [014](../014-uma-loja-por-tenant.md): seção "Criação do tenant" e a decisão 180. Critérios: 1 a 4.
> Depende de: — · Modelo: Sonnet · Revisão Opus: sim (mexe na criação do tenant e tem migration)
> Branch: `feat/plataforma-unidade-no-cadastro` · Commit: `feat(plataforma): a unidade nasce com o tenant (plataforma/unidade-no-cadastro)`

## Objetivo

Todo tenant passa a ter exatamente uma unidade desde a criação. Hoje o `createTenant` cria o tenant, o domínio e o vínculo do dono, mas nenhuma unidade. O dono tinha de criá-la em Loja › Unidades.

Esta tarefa não mexe no admin nem nas permissões. O `units.create` e a tela de Unidades saem na `admin/uma-loja`.

## API

### Módulo `units`: a função que cria a primeira unidade

A `platform-admin` não pode importar o `units.repository` (fronteira de módulo, `depcruise`). O módulo `units` exporta uma função pelo [`index.ts`](../../../apps/api/src/modules/units/index.ts), no molde do `seedUnitOperation`:

```ts
// apps/api/src/modules/units/units.first-unit.ts
/** A unidade que nasce com o tenant (decisão 180): o nome do restaurante, sem telefone nem endereço. */
export async function insertFirstUnit(tx: TenantTx, name: string): Promise<string> {
  const id = newId();
  await unitsRepo.insert(tx, { id, name, phone: null, addressLine: null });
  return id;
}
```

Não cria `unit_settings`, turnos nem bairros: a loja nasce sem vender, como uma unidade criada hoje pela tela.

### `createTenant`

Em [`platform-admin.service.ts`](../../../apps/api/src/modules/platform-admin/platform-admin.service.ts), dentro do mesmo `withTenant`, logo depois do `tenantsRepo.insert`:

```ts
const unitId = await insertFirstUnit(tx, name);
```

- `CreatedTenantDetail` ganha `unitId: string`.
- O contrato público `CreateTenantResult` (`packages/contracts`) **não muda**: a rota da plataforma continua devolvendo só `tenant` e `invite`.
- A auditoria `tenant.create` não muda. A unidade não vira ação de auditoria.

### `dev:seed`

Em [`dev-seed.ts`](../../../apps/api/src/cli/dev-seed.ts), o seed deixa de inserir a unidade (`insertInto('units')`, linha ~111). Ele usa o `unitId` que veio do `createTenant` e troca o nome para o do seed (`Matriz`, `Nonna Centro`) com um `update` na mesma transação. O resto (vínculos, `membership_units`, funcionamento, cardápio) usa esse `unitId`, como hoje.

O `tenant:create` ([`tenant-create.ts`](../../../apps/api/src/cli/tenant-create.ts)) já chama o `createTenant` e não muda.

## Migration

`packages/db/migrations/20270105000002_first_unit.sql`, só com dados. O `foodflow_owner` roda as migrations e **não ignora o RLS** (`nobypassrls`), e `units` tem RLS forçado. Por isso, o `insert … select` direto é barrado: o tenant é definido a cada volta, como a API faz.

```sql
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
```

- O nome cabe: `tenants.name` e `units.name` têm o mesmo check (2 a 80 caracteres).
- Se o squawk reclamar de alguma regra, desligue só a regra, com o motivo num comentário, como nas outras migrations.
- Depois: `npm run db:up` (ele já roda o `db:dump`) e `npm run db:types`. O `schema.sql` deve mudar só na lista de versões do `schema_migrations`. O `npm run db:check` tem de passar.
- Atualize a tabela de migrations do [`database.md`](../../database.md).

## Docs

- [`domains/unidades.md`](../../domains/unidades.md): uma linha dizendo que a unidade nasce com o tenant (`insertFirstUnit`), com o nome do restaurante e sem `unit_settings`.
- [`domains/platform.md`](../../domains/platform.md): na criação do restaurante, que a unidade nasce junto, na mesma transação.

## Fora do escopo

- Tirar o `units.create` do dono, a tela de Unidades, o menu e os e2e: é da `admin/uma-loja`.
- Mudar o formulário de criar restaurante da plataforma (`apps/platform`).
- Um índice ou check no banco que limite o tenant a uma unidade. A regra vale pela criação; o banco continua multiunidade (decisão 179).
- Os testes que usam o `createTenant` de [`apps/api/test/factories.ts`](../../../apps/api/test/factories.ts): esse factory insere o tenant direto, sem passar pelo serviço, e não muda.

## Testes

- **Plataforma** (`apps/api/src/modules/platform-admin/__tests__/platform-admin.routes.test.ts`, no molde dos atuais):
  - `POST /platform/tenants` cria exatamente uma unidade, com o nome do restaurante, `phone` e `addressLine` nulos e nenhuma linha em `unit_settings` (critério 1);
  - um segundo `POST` com o mesmo slug dá `409 slug_taken` e o total de unidades no banco não muda (critério 3);
  - a resposta continua só com `tenant` e `invite` (o `unitId` não vaza).
- **`tenant:create`** (`apps/api/src/cli/__tests__/tenant-create.test.ts`): o tenant criado tem uma unidade com o nome dele (critério 2).
- **`dev:seed`** (`apps/api/src/cli/__tests__/dev-seed.test.ts`): as expectativas atuais (`units: ['Matriz']`, `units: ['Nonna Centro']`) continuam passando sem mudar, ou seja, uma unidade por tenant. Rodar o seed duas vezes continua sem duplicar nada (critério 2).
- **Migration** (critério 4): no banco local, antes do `db:up`, crie um tenant sem unidade, pelo `tenantsRepo.insert` num script ou por SQL como `foodflow_owner`. Depois do `db:up`, confira na entrega:

  ```sql
  select count(*) from tenants t where not exists (select 1 from units u where u.tenant_id = t.id);
  ```

  O resultado deve ser `0`. Com RLS, rode a conferência como `foodflow_owner` com `set_config` por tenant, ou conte pelo `withTenant` num script. Descreva na entrega como conferiu.
- **e2e:** nada novo. O `plataforma.spec.ts` (passo 6) ainda cria a unidade Centro pela tela e passa a deixar o tenant com duas; ele deve continuar passando. A troca para editar a unidade existente é da `admin/uma-loja`. Rode o e2e só com as portas 3000, 9000, 9002 e 9100 livres. Veja o dono de cada porta com `ss -ltnp` e `readlink /proc/<pid>/cwd`. Não mate nada: espere, por até ~25 min.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test && npm run lint:sql && npm run db:check && npm run e2e
```

## Entrega

- Um commit, sem push.
- Na entrega:
  - os arquivos;
  - os testes existentes que mudaram;
  - como conferiu a migration (critério 4);
  - o resultado do e2e;
  - toda decisão que esta tarefa não fixava.
