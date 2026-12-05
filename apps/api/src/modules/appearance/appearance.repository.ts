// SQL da aparência da loja. Toda função recebe TenantTx.
import type { DB } from '@foodflow/db';
import type { PutThemeInput } from '@foodflow/contracts';
import { sql, type Selectable } from 'kysely';
import type { TenantTx } from '../../platform/db/with-tenant.js';

export type AppearanceRow = Selectable<DB['tenantAppearance']>;
export type ImageColumn = 'logoKey' | 'coverKey';

export function findAppearance(tx: TenantTx): Promise<AppearanceRow | undefined> {
  return tx
    .selectFrom('tenantAppearance')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .executeTakeFirst();
}

/** Trava a linha até o fim da transação. */
export function findAppearanceForUpdate(tx: TenantTx): Promise<AppearanceRow | undefined> {
  return tx
    .selectFrom('tenantAppearance')
    .selectAll()
    .where('tenantId', '=', tx.tenantId)
    .forUpdate()
    .executeTakeFirst();
}

type Theme = Omit<PutThemeInput, 'version'>;

/** Cria a linha com version 1. Devolve undefined se o tenant já tinha uma. */
export function insertAppearance(tx: TenantTx, theme: Theme): Promise<AppearanceRow | undefined> {
  return tx
    .insertInto('tenantAppearance')
    .values({ tenantId: tx.tenantId, ...theme })
    .onConflict((conflict) => conflict.column('tenantId').doNothing())
    .returningAll()
    .executeTakeFirst();
}

/** Devolve undefined se não havia linha com essa versão. */
export function updateTheme(
  tx: TenantTx,
  version: number,
  theme: Theme,
): Promise<AppearanceRow | undefined> {
  return tx
    .updateTable('tenantAppearance')
    .set({ ...theme, version: version + 1, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .where('version', '=', version)
    .returningAll()
    .executeTakeFirst();
}

/** Grava a chave; sem linha, ela nasce com o tema padrão e version 1. */
export function upsertImageKey(
  tx: TenantTx,
  column: ImageColumn,
  key: string,
): Promise<AppearanceRow> {
  return tx
    .insertInto('tenantAppearance')
    .values({ tenantId: tx.tenantId, [column]: key })
    .onConflict((conflict) =>
      conflict.column('tenantId').doUpdateSet((eb) => ({
        [column]: eb.ref(`excluded.${column}`),
        version: sql<number>`tenant_appearance.version + 1`,
        updatedAt: sql<Date>`now()`,
      })),
    )
    .returningAll()
    .executeTakeFirstOrThrow();
}

/** Põe a chave em nulo e soma 1 no version. */
export function clearImageKey(tx: TenantTx, column: ImageColumn): Promise<AppearanceRow> {
  return tx
    .updateTable('tenantAppearance')
    .set({ [column]: null, version: sql<number>`version + 1`, updatedAt: sql<Date>`now()` })
    .where('tenantId', '=', tx.tenantId)
    .returningAll()
    .executeTakeFirstOrThrow();
}
