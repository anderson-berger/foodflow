// Malha de bairros do IBGE (tabela geo_neighborhoods, sem tenant; spec 031, decisão 210).
import type { GeoPolygon } from '@foodflow/contracts';
import { getDb } from '../kysely.js';

export interface GeoNeighborhood {
  code: string;
  cityIbgeCode: string;
  cityName: string;
  state: string;
  name: string;
  area: GeoPolygon;
}

/** Sem acento e sem caixa. */
const nameKey = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

const COLUMNS = ['code', 'cityIbgeCode', 'cityName', 'state', 'name', 'area'] as const;

export const geoNeighborhoodsRepo = {
  /** Troca, numa transação, tudo o que havia da cidade pelas linhas novas. */
  async replaceCity(cityCode: string, rows: GeoNeighborhood[]): Promise<void> {
    await getDb()
      .transaction()
      .execute(async (trx) => {
        await trx.deleteFrom('geoNeighborhoods').where('cityIbgeCode', '=', cityCode).execute();
        for (let i = 0; i < rows.length; i += 50) {
          const chunk = rows.slice(i, i + 50);
          await trx
            .insertInto('geoNeighborhoods')
            .values(chunk.map((row) => ({ ...row, area: JSON.stringify(row.area) })))
            .execute();
        }
      });
  },

  async listByCityCode(cityCode: string): Promise<GeoNeighborhood[]> {
    const rows = await getDb()
      .selectFrom('geoNeighborhoods')
      .select(COLUMNS)
      .where('cityIbgeCode', '=', cityCode)
      .orderBy('name')
      .orderBy('code')
      .execute();
    return rows as GeoNeighborhood[];
  },

  /** Pela cidade e UF, comparadas sem acento e sem caixa (o provedor de CEP não traz o código). */
  async listByCityName(state: string, name: string): Promise<GeoNeighborhood[]> {
    const cities = await getDb()
      .selectFrom('geoNeighborhoods')
      .select(['cityIbgeCode', 'cityName'])
      .distinct()
      .where('state', '=', state)
      .execute();
    const wanted = nameKey(name);
    const city = cities.find((c) => nameKey(c.cityName) === wanted);
    return city ? this.listByCityCode(city.cityIbgeCode) : [];
  },

  async findByCode(code: string): Promise<GeoNeighborhood | undefined> {
    const row = await getDb()
      .selectFrom('geoNeighborhoods')
      .select(COLUMNS)
      .where('code', '=', code)
      .executeTakeFirst();
    return row as GeoNeighborhood | undefined;
  },
};
