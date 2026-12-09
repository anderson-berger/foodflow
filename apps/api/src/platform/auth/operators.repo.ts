// Tabela global platform_operators (A1). Revogar não apaga: o histórico fica.
import { getDb } from '../db/kysely.js';

export const operatorsRepo = {
  async isActive(accountId: string): Promise<boolean> {
    const row = await getDb()
      .selectFrom('platformOperators')
      .select('accountId')
      .where('accountId', '=', accountId)
      .where('revokedAt', 'is', null)
      .executeTakeFirst();
    return row !== undefined;
  },

  /** Cria o operador ou reativa o revogado. Devolve false se já estava ativo. */
  async add(accountId: string): Promise<boolean> {
    const db = getDb();
    const reactivated = await db
      .updateTable('platformOperators')
      .set({ revokedAt: null })
      .where('accountId', '=', accountId)
      .where('revokedAt', 'is not', null)
      .returning('accountId')
      .executeTakeFirst();
    if (reactivated) return true;
    const created = await db
      .insertInto('platformOperators')
      .values({ accountId })
      .onConflict((oc) => oc.column('accountId').doNothing())
      .returning('accountId')
      .executeTakeFirst();
    return created !== undefined;
  },

  /** Devolve false se não havia operador ativo. */
  async revoke(accountId: string, now: Date): Promise<boolean> {
    const row = await getDb()
      .updateTable('platformOperators')
      .set({ revokedAt: now })
      .where('accountId', '=', accountId)
      .where('revokedAt', 'is', null)
      .returning('accountId')
      .executeTakeFirst();
    return row !== undefined;
  },
};
