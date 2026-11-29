// Tabela global auth_throttle (spec 000, 7.4).
import type { DB } from '@foodflow/db';
import { sql, type Kysely } from 'kysely';
import { getDb } from '../db/kysely.js';

export interface Charge {
  key: string;
  limit: number;
  windowSeconds: number;
}

export const throttleRepo = {
  /**
   * Cobra uma tentativa. Só aumenta o contador se a chave estiver abaixo do limite ou com
   * a janela vencida; devolve false se o limite estourou.
   */
  async reserve({ key, limit, windowSeconds }: Charge, now: Date, db: Kysely<DB>) {
    const expired = sql`auth_throttle.window_start + make_interval(secs => ${windowSeconds})
                        <= ${now}::timestamptz`;
    const { rows } = await sql`
      insert into auth_throttle (key, window_start, failures)
      values (${key}, ${now}::timestamptz, 1)
      on conflict (key) do update set
        window_start = case when ${expired}
                            then ${now}::timestamptz else auth_throttle.window_start end,
        failures     = case when ${expired}
                            then 1 else auth_throttle.failures + 1 end
      where ${expired} or auth_throttle.failures < ${limit}
      returning failures
    `.execute(db);
    return rows.length > 0;
  },

  /** Devolve a cobrança de um login certo. */
  async refundOnSuccess(this: void, key: string, db: Kysely<DB>): Promise<void> {
    await db
      .updateTable('authThrottle')
      .set({ failures: sql<number>`greatest(failures - 1, 0)` })
      .where('key', '=', key)
      .execute();
  },

  async remove(this: void, key: string, db: Kysely<DB>): Promise<void> {
    await db.deleteFrom('authThrottle').where('key', '=', key).execute();
  },

  /** Para a varredura do worker (T09): apaga o que teve a janela vencida há mais de 1 dia. */
  async cleanupExpired(now: Date, longestWindowSeconds: number): Promise<void> {
    const cutoff = new Date(now.getTime() - (24 * 60 * 60 + longestWindowSeconds) * 1000);
    await getDb().deleteFrom('authThrottle').where('windowStart', '<', cutoff).execute();
  },
};
