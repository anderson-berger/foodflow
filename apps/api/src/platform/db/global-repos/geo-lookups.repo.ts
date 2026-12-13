// Cache global de CEP e geocodificação (tabela geo_lookups, sem tenant; decisão 198).
import { sql } from 'kysely';
import { getDb } from '../kysely.js';

export type LookupKind = 'cep' | 'geocode' | 'cities' | 'neighborhoods';

/** Quanto tempo uma resposta guardada vale. */
export const CACHE_TTL_DAYS = 30;

export const geoRepo = {
  /** Devolve o payload se ele tem menos de 30 dias. */
  async find(kind: LookupKind, key: string, now: Date): Promise<unknown> {
    const row = await getDb()
      .selectFrom('geoLookups')
      .select('payload')
      .where('kind', '=', kind)
      .where('key', '=', key)
      .where(
        'fetchedAt',
        '>',
        sql<Date>`${now}::timestamptz - make_interval(days => ${CACHE_TTL_DAYS})`,
      )
      .executeTakeFirst();
    return row?.payload;
  },

  async save(kind: LookupKind, key: string, payload: unknown, now: Date): Promise<void> {
    const json = JSON.stringify(payload);
    await getDb()
      .insertInto('geoLookups')
      .values({ kind, key, payload: json, fetchedAt: now })
      .onConflict((oc) =>
        oc.columns(['kind', 'key']).doUpdateSet({ payload: json, fetchedAt: now }),
      )
      .execute();
  },
};
