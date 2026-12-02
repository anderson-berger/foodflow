// Um grupo que a loja não consegue atender impede qualquer pedido (spec 004, D5).
// Cópia da regra da pizza: os módulos não se importam.
import { AppError } from '../../platform/http/errors.js';

export interface GroupState {
  active: boolean;
  minSelect: number;
  activeItems: number;
}

/** Inativo, ou sem opção ativa, o grupo fica fora da loja e não exige nada (D1). */
const isSatisfiable = ({ active, minSelect, activeItems }: GroupState) =>
  !active || activeItems === 0 || activeItems >= minSelect;

/**
 * Recusa a gravação que quebraria um grupo que a loja atendia. Um grupo que já estava
 * quebrado (gravado fora do admin) continua editável, para poder ser consertado.
 */
export function assertStaysSatisfiable(before: GroupState, after: GroupState): void {
  if (isSatisfiable(before) && !isSatisfiable(after)) {
    throw new AppError('option_group_unsatisfiable', [
      { path: 'minSelect', issue: String(after.minSelect) },
      { path: 'activeItems', issue: String(after.activeItems) },
    ]);
  }
}
