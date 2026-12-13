// A unidade que nasce com o tenant (spec 014, decisão 180).
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { newId } from '../../platform/ids.js';
import { NO_ADDRESS } from './units.address.js';
import { unitsRepo } from './units.repository.js';

/** A unidade que nasce com o tenant (decisão 180): o nome do restaurante, sem telefone nem endereço. */
export async function insertFirstUnit(tx: TenantTx, name: string): Promise<string> {
  const id = newId();
  await unitsRepo.insert(tx, { id, name, phone: null, ...NO_ADDRESS });
  return id;
}
