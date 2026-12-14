// Constraints do endereço da loja e do cache geo_lookups (spec 023).
// Roda como foodflow_app; cada caso abre uma transação e sempre desfaz.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Defina DATABASE_URL (no devcontainer ela já vem definida).');

const app = new pg.Client({ connectionString: url });

beforeAll(() => app.connect());
afterAll(() => app.end());

const CHECK_VIOLATION = '23514';

async function inRolledBackTransaction(run: () => Promise<void>): Promise<void> {
  await app.query('begin');
  try {
    await run();
  } finally {
    await app.query('rollback');
  }
}

async function createUnit(): Promise<string> {
  const tenantId = randomUUID();
  const slug = `t-${tenantId.slice(0, 8)}`;
  await app.query('insert into tenants (id, slug, name) values ($1, $2, $3)', [
    tenantId,
    slug,
    slug,
  ]);
  await app.query(`select set_config('app.tenant_id', $1, true)`, [tenantId]);
  const id = randomUUID();
  await app.query(`insert into units (id, tenant_id, name) values ($1, $2, 'Matriz')`, [
    id,
    tenantId,
  ]);
  return id;
}

type Values = Record<string, string | number | null>;

const FULL: Values = {
  postal_code: '01310100',
  street: 'Avenida Paulista',
  street_number: '1000',
  district: 'Bela Vista',
  city: 'São Paulo',
  state: 'SP',
};

async function updateUnit(id: string, values: Values): Promise<void> {
  const sets = Object.keys(values)
    .map((column, i) => `${column} = $${i + 2}`)
    .join(', ');
  await app.query(`update units set ${sets} where id = $1`, [id, ...Object.values(values)]);
}

/** Um erro dentro da transação a aborta: o savepoint deixa testar vários casos em seguida. */
async function expectCheck(id: string, values: Values, constraint: string): Promise<void> {
  await app.query('savepoint caso');
  await expect(updateUnit(id, values)).rejects.toMatchObject({
    code: CHECK_VIOLATION,
    constraint,
  });
  await app.query('rollback to savepoint caso');
}

describe('endereço da loja: constraints', () => {
  it('loja sem endereço estruturado continua válida', async () => {
    await inRolledBackTransaction(async () => {
      const id = await createUnit();
      const sql = 'select postal_code, latitude from units where id = $1';
      const { rows } = await app.query(sql, [id]);
      expect(rows).toEqual([{ postal_code: null, latitude: null }]);
    });
  });

  it('endereço completo, com complemento, IBGE e ponto, é aceito', async () => {
    await inRolledBackTransaction(async () => {
      const id = await createUnit();
      await updateUnit(id, {
        ...FULL,
        complement: 'Sala 2',
        city_ibge_code: '3550308',
        latitude: -23.561414,
        longitude: -46.655881,
      });
      const { rows } = await app.query('select latitude, longitude from units where id = $1', [id]);
      expect(rows).toEqual([{ latitude: '-23.561414', longitude: '-46.655881' }]);
    });
  });

  it('endereço pela metade viola units_address_complete_check', async () => {
    await inRolledBackTransaction(async () => {
      const id = await createUnit();
      await expectCheck(id, { postal_code: '01310100' }, 'units_address_complete_check');
      await expectCheck(id, { street: 'Rua X' }, 'units_address_complete_check');
      await expectCheck(id, { ...FULL, district: null }, 'units_address_complete_check');
      await expectCheck(id, { ...FULL, state: null }, 'units_address_complete_check');
    });
  });

  it('só uma das coordenadas viola units_location_pair_check', async () => {
    await inRolledBackTransaction(async () => {
      const id = await createUnit();
      await expectCheck(id, { latitude: -23.5 }, 'units_location_pair_check');
      await expectCheck(id, { longitude: -46.6 }, 'units_location_pair_check');
    });
  });

  it('coordenada fora da faixa é recusada', async () => {
    await inRolledBackTransaction(async () => {
      const id = await createUnit();
      await expectCheck(id, { latitude: 91, longitude: 0 }, 'units_latitude_check');
      await expectCheck(id, { latitude: 0, longitude: 181 }, 'units_longitude_check');
    });
  });

  it('CEP, UF e IBGE fora do formato são recusados', async () => {
    await inRolledBackTransaction(async () => {
      const id = await createUnit();
      await expectCheck(id, { ...FULL, postal_code: '01310-100' }, 'units_postal_code_check');
      await expectCheck(id, { ...FULL, state: 'sp' }, 'units_state_check');
      await expectCheck(id, { ...FULL, city_ibge_code: '123' }, 'units_city_ibge_code_check');
    });
  });

  it('geo_lookups: kind fora da lista é recusado e a chave é única por kind', async () => {
    await inRolledBackTransaction(async () => {
      await expect(
        app.query(`insert into geo_lookups (kind, key, payload) values ('x', 'k', '{}')`),
      ).rejects.toMatchObject({ code: CHECK_VIOLATION, constraint: 'geo_lookups_kind_check' });
    });
    await inRolledBackTransaction(async () => {
      // Spec 032: a lista de municípios e a marca de "cidade já buscada" também são aceitas.
      for (const kind of ['cities', 'neighborhoods']) {
        await app.query(`insert into geo_lookups (kind, key, payload) values ($1, $2, '{}')`, [
          kind,
          randomUUID(),
        ]);
      }
    });
    await inRolledBackTransaction(async () => {
      // O banco é compartilhado com os testes da API: a chave é só deste caso.
      const key = randomUUID();
      const insert = (kind: string) =>
        app.query(`insert into geo_lookups (kind, key, payload) values ($1, $2, '{}')`, [
          kind,
          key,
        ]);
      await insert('cep');
      await insert('geocode');
      await expect(insert('cep')).rejects.toMatchObject({ code: '23505' });
    });
  });
});
