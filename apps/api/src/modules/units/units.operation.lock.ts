// A trava das gravações de funcionamento de uma unidade (spec 005, D6).
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { lockUnitOperationRow } from './units.operation.repository.js';

/**
 * Serializa, por unidade, as gravações de turno, configuração e bairro. Protege a D6: desativar
 * o último bairro ao mesmo tempo que se troca o modo. Chame no começo da transação: o que for
 * lido depois já enxerga o commit de quem tinha a trava.
 */
export function lockUnitOperation(tx: TenantTx, unitId: string): Promise<void> {
  return lockUnitOperationRow(tx, unitId);
}
