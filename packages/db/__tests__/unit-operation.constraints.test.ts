// Constraints e RLS do funcionamento da loja (spec 005, seção 6; tarefa 005/T01).
// Roda como foodflow_app. Cada caso abre uma transação, define o tenant com
// set_config(..., true) e sempre faz rollback.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Defina DATABASE_URL (no devcontainer ela já vem definida).');

const app = new pg.Client({ connectionString: url });

beforeAll(() => app.connect());
afterAll(() => app.end());

const CHECK_VIOLATION = '23514';
const FK_VIOLATION = '23503';

const TABLES = ['unit_shifts', 'unit_settings', 'unit_neighborhoods'] as const;

/** Executa `run` numa transação sempre revertida. */
async function inRolledBackTransaction(run: () => Promise<void>): Promise<void> {
  await app.query('begin');
  try {
    await run();
  } finally {
    await app.query('rollback');
  }
}

/** tenants é global (sem RLS): o foodflow_app insere sem tenant definido. */
async function createTenant(): Promise<string> {
  const id = randomUUID();
  const slug = `t-${id.slice(0, 8)}`;
  await app.query('insert into tenants (id, slug, name) values ($1, $2, $3)', [id, slug, slug]);
  return id;
}

/** O tenant só vale até o fim da transação; '' volta a "sem tenant". */
const setTenant = (tenantId: string) =>
  app.query(`select set_config('app.tenant_id', $1, true)`, [tenantId]);

async function insertUnit(tenantId: string): Promise<string> {
  const id = randomUUID();
  await app.query(`insert into units (id, tenant_id, name) values ($1, $2, 'Matriz')`, [
    id,
    tenantId,
  ]);
  return id;
}

async function insertShift(
  tenantId: string,
  unitId: string,
  weekday = 1,
  opensAt = 1080,
  closesAt = 1380,
): Promise<void> {
  await app.query(
    `insert into unit_shifts (id, tenant_id, unit_id, weekday, opens_at, closes_at)
     values ($1, $2, $3, $4, $5, $6)`,
    [randomUUID(), tenantId, unitId, weekday, opensAt, closesAt],
  );
}

async function insertSettings(
  tenantId: string,
  unitId: string,
  extra: Record<string, string | number | boolean> = {},
): Promise<void> {
  const cols = ['tenant_id', 'unit_id', ...Object.keys(extra)];
  const values = [tenantId, unitId, ...Object.values(extra)];
  const params = values.map((_, i) => `$${i + 1}`).join(', ');
  await app.query(`insert into unit_settings (${cols.join(', ')}) values (${params})`, values);
}

async function insertNeighborhood(
  tenantId: string,
  unitId: string,
  name = 'Centro',
  feeCents = 500,
): Promise<void> {
  await app.query(
    `insert into unit_neighborhoods (id, tenant_id, unit_id, name, fee_cents)
     values ($1, $2, $3, $4, $5)`,
    [randomUUID(), tenantId, unitId, name, feeCents],
  );
}

describe('funcionamento da loja: constraints', () => {
  it('T1: time_zone fora da lista viola tenants_time_zone_check', async () => {
    await inRolledBackTransaction(async () => {
      await expect(
        app.query(
          `insert into tenants (id, slug, name, time_zone) values ($1, 'tz-x', 'tz-x', 'Europe/Lisbon')`,
          [randomUUID()],
        ),
      ).rejects.toMatchObject({
        code: CHECK_VIOLATION,
        constraint: 'tenants_time_zone_check',
      });
    });
  });

  it('T2: tenant novo sem time_zone fica em America/Sao_Paulo', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      const { rows } = await app.query('select time_zone from tenants where id = $1', [tenantId]);
      expect(rows).toEqual([{ time_zone: 'America/Sao_Paulo' }]);
    });
  });

  it.each([
    ['weekday 7', 7, 1080, 1380],
    ['opens_at 1440', 1, 1440, 1380],
  ])('T3: turno com %s viola o check', async (_label, weekday, opensAt, closesAt) => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      await expect(insertShift(tenantId, unitId, weekday, opensAt, closesAt)).rejects.toMatchObject(
        { code: CHECK_VIOLATION },
      );
    });
  });

  it('T4: turno com opens_at = closes_at passa (24 h)', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      await expect(insertShift(tenantId, unitId, 1, 600, 600)).resolves.toBeUndefined();
    });
  });

  it('T5: turno do tenant A apontando para a unidade do tenant B viola a FK', async () => {
    await inRolledBackTransaction(async () => {
      const tenantA = await createTenant();
      const tenantB = await createTenant();
      await setTenant(tenantB);
      const unitOfB = await insertUnit(tenantB);
      await setTenant(tenantA);
      await expect(insertShift(tenantA, unitOfB)).rejects.toMatchObject({ code: FK_VIOLATION });
    });
  });

  it('T6: modo fixed sem taxa viola o check', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      await expect(
        insertSettings(tenantId, unitId, { delivery_mode: 'fixed' }),
      ).rejects.toMatchObject({ code: CHECK_VIOLATION });
    });
  });

  it('T7: pay_pix sem chave viola o check', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      await expect(insertSettings(tenantId, unitId, { pay_pix: true })).rejects.toMatchObject({
        code: CHECK_VIOLATION,
      });
    });
  });

  it('T8: delivery_minutes_min 70 e max 45 viola o check', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      await expect(
        insertSettings(tenantId, unitId, { delivery_minutes_min: 70, delivery_minutes_max: 45 }),
      ).rejects.toMatchObject({ code: CHECK_VIOLATION });
    });
  });

  it('T9: unit_settings só com as chaves nasce desligada', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      await insertSettings(tenantId, unitId);
      const { rows } = await app.query(
        `select delivery_mode, pickup_enabled, min_order_cents, pay_cash, pay_pix, pay_credit,
                pay_debit, pay_meal_voucher, version
           from unit_settings where unit_id = $1`,
        [unitId],
      );
      expect(rows).toEqual([
        {
          delivery_mode: 'off',
          pickup_enabled: false,
          min_order_cents: 0,
          pay_cash: false,
          pay_pix: false,
          pay_credit: false,
          pay_debit: false,
          pay_meal_voucher: false,
          version: 1,
        },
      ]);
    });
  });

  it.each([
    ['taxa 100.001', 'Centro', 100001],
    ['nome vazio', '', 500],
  ])('T10: bairro com %s viola o check', async (_label, name, feeCents) => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      await expect(insertNeighborhood(tenantId, unitId, name, feeCents)).rejects.toMatchObject({
        code: CHECK_VIOLATION,
      });
    });
  });

  describe('T10b: contorno do bairro (spec 028)', () => {
    const polygon = JSON.stringify({
      type: 'Polygon',
      coordinates: [
        [
          [-46.6, -23.5],
          [-46.5, -23.5],
          [-46.5, -23.4],
          [-46.6, -23.5],
        ],
      ],
    });

    async function tenantAndUnit(): Promise<[string, string]> {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      return [tenantId, await insertUnit(tenantId)];
    }

    async function insertWithArea(area: string | null, source: string | null): Promise<void> {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      await app.query(
        `insert into unit_neighborhoods (id, tenant_id, unit_id, name, fee_cents, area, area_source, ibge_code)
         values ($1, $2, $3, 'Centro', 500, $4::jsonb, $5, $6)`,
        [randomUUID(), tenantId, unitId, area, source, source === 'ibge' ? '4106902001' : null],
      );
    }

    it('cidade inteira (kind = city): exige o código IBGE e não tem contorno (spec 032)', async () => {
      const insertCity = async (
        code: string | null,
        area: string | null,
        source: string | null,
      ) => {
        const tenantId = await createTenant();
        await setTenant(tenantId);
        const unitId = await insertUnit(tenantId);
        await app.query(
          `insert into unit_neighborhoods (id, tenant_id, unit_id, name, fee_cents, kind, city_ibge_code, city_name, state, area, area_source)
           values ($1, $2, $3, 'Curitiba', 500, 'city', $4, 'Curitiba', 'PR', $5::jsonb, $6)`,
          [randomUUID(), tenantId, unitId, code, area, source],
        );
      };
      await inRolledBackTransaction(async () => {
        await insertCity('4106902', null, null);
      });
      const shape = { code: CHECK_VIOLATION, constraint: 'unit_neighborhoods_city_shape_check' };
      await inRolledBackTransaction(async () => {
        await expect(insertCity(null, null, null)).rejects.toMatchObject(shape);
      });
      await inRolledBackTransaction(async () => {
        await expect(insertCity('4106902', polygon, 'drawn')).rejects.toMatchObject(shape);
      });
      await inRolledBackTransaction(async () => {
        await expect(
          app.query(
            `insert into unit_neighborhoods (id, tenant_id, unit_id, name, fee_cents, kind)
             values ($1, $2, $3, 'X', 1, 'region')`,
            [randomUUID(), ...(await tenantAndUnit())],
          ),
        ).rejects.toMatchObject({ code: CHECK_VIOLATION });
      });
    });

    it('aceita sem contorno e com Polygon e origem', async () => {
      await inRolledBackTransaction(async () => {
        await insertWithArea(null, null);
        await insertWithArea(polygon, 'drawn');
        await insertWithArea(polygon, 'ibge');
      });
    });

    it.each([
      [
        'tipo diferente de Polygon',
        JSON.stringify({ type: 'Point', coordinates: [0, 0] }),
        'drawn',
        'unit_neighborhoods_area_shape_check',
      ],
      ['valor que não é objeto', '[1]', 'drawn', 'unit_neighborhoods_area_shape_check'],
      [
        'mais de 40000 bytes',
        JSON.stringify({ type: 'Polygon', coordinates: 'x'.repeat(40000) }),
        'drawn',
        'unit_neighborhoods_area_shape_check',
      ],
      ['origem desconhecida', polygon, 'other', 'unit_neighborhoods_area_source_check'],
      ['contorno sem origem', polygon, null, 'unit_neighborhoods_area_pair_check'],
      ['origem sem contorno', null, 'drawn', 'unit_neighborhoods_area_pair_check'],
    ])('recusa %s', async (_label, area, source, constraint) => {
      await inRolledBackTransaction(async () => {
        await expect(insertWithArea(area, source)).rejects.toMatchObject({
          code: CHECK_VIOLATION,
          constraint,
        });
      });
    });
  });

  describe('T10c: código do bairro do IBGE (spec 031)', () => {
    const polygon = JSON.stringify({
      type: 'Polygon',
      coordinates: [
        [
          [-46.6, -23.5],
          [-46.5, -23.5],
          [-46.5, -23.4],
          [-46.6, -23.5],
        ],
      ],
    });

    async function insertWithCode(source: string | null, code: string | null): Promise<void> {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      await app.query(
        `insert into unit_neighborhoods (id, tenant_id, unit_id, name, fee_cents, area, area_source, ibge_code)
         values ($1, $2, $3, 'Centro', 500, $4::jsonb, $5, $6)`,
        [randomUUID(), tenantId, unitId, source === null ? null : polygon, source, code],
      );
    }

    it('aceita ibge com código e drawn ou sem contorno sem código', async () => {
      await inRolledBackTransaction(async () => {
        await insertWithCode('ibge', '4106902001');
        await insertWithCode('drawn', null);
        await insertWithCode(null, null);
      });
    });

    it.each([
      ['código com origem drawn', 'drawn', '4106902001', 'unit_neighborhoods_ibge_source_check'],
      ['código sem contorno', null, '4106902001', 'unit_neighborhoods_ibge_source_check'],
      ['origem ibge sem código', 'ibge', null, 'unit_neighborhoods_ibge_source_check'],
      ['código fora do formato', 'ibge', '123', 'unit_neighborhoods_ibge_code_check'],
    ])('recusa %s', async (_label, source, code, constraint) => {
      await inRolledBackTransaction(async () => {
        await expect(insertWithCode(source, code)).rejects.toMatchObject({
          code: CHECK_VIOLATION,
          constraint,
        });
      });
    });
  });

  it('T11: apagar unidade com bairro viola a FK; com turnos e configurações, apaga em cascata', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      await insertNeighborhood(tenantId, unitId);
      await app.query('savepoint antes_do_delete');
      await expect(app.query('delete from units where id = $1', [unitId])).rejects.toMatchObject({
        code: FK_VIOLATION,
      });
      await app.query('rollback to savepoint antes_do_delete');

      const otherUnit = await insertUnit(tenantId);
      await insertShift(tenantId, otherUnit);
      await insertSettings(tenantId, otherUnit);
      await app.query('delete from units where id = $1', [otherUnit]);
      for (const table of ['unit_shifts', 'unit_settings'] as const) {
        const { rows } = await app.query(
          `select count(*)::int as n from ${table} where unit_id = $1`,
          [otherUnit],
        );
        expect(rows, table).toEqual([{ n: 0 }]);
      }
    });
  });

  it('T12: units.paused_until de uma unidade existente é nulo', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      const { rows } = await app.query('select paused_until from units where id = $1', [unitId]);
      expect(rows).toEqual([{ paused_until: null }]);
    });
  });
});

describe('funcionamento da loja: RLS', () => {
  it('R1: sem tenant definido, select em cada tabela nova devolve 0 linhas', async () => {
    await inRolledBackTransaction(async () => {
      const tenantId = await createTenant();
      await setTenant(tenantId);
      const unitId = await insertUnit(tenantId);
      await insertShift(tenantId, unitId);
      await insertSettings(tenantId, unitId);
      await insertNeighborhood(tenantId, unitId);

      for (const table of TABLES) {
        const { rows } = await app.query(`select count(*)::int as n from ${table}`);
        expect(rows, table).toEqual([{ n: 1 }]);
      }

      await setTenant('');
      for (const table of TABLES) {
        const { rows } = await app.query(`select count(*)::int as n from ${table}`);
        expect(rows, table).toEqual([{ n: 0 }]);
      }
    });
  });
});
