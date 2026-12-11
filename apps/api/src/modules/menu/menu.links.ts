// Regras de ligação do grupo com categoria e produto (spec 013, 4.5 e C4) e o mínimo atendível.
// A regra do mínimo é cópia da do product-catalog: os módulos não se importam.
import { AppError } from '../../platform/http/errors.js';

/** O grupo de grade só serve à mesma grade; o grupo com combo só serve onde não há grade. */
export function assertLinkAllowed(
  group: { gridId: string | null },
  hasCombo: boolean,
  targetGridId: string | null,
): void {
  const allowed =
    group.gridId !== null ? targetGridId === group.gridId : !hasCombo || targetGridId === null;
  if (!allowed) throw new AppError('option_group_grid_mismatch');
}

export interface GroupState {
  active: boolean;
  minSelect: number;
  activeItems: number;
}

/** Inativo, ou sem opção ativa, o grupo fica fora da loja e não exige nada. */
const isSatisfiable = ({ active, minSelect, activeItems }: GroupState) =>
  !active || activeItems === 0 || activeItems >= minSelect;

/**
 * Recusa a gravação que quebraria um grupo que a loja atendia. Um grupo que já estava
 * quebrado continua editável, para poder ser consertado.
 */
export function assertStaysSatisfiable(before: GroupState, after: GroupState): void {
  if (isSatisfiable(before) && !isSatisfiable(after)) {
    throw new AppError('option_group_unsatisfiable', [
      { path: 'minSelect', issue: String(after.minSelect) },
      { path: 'activeItems', issue: String(after.activeItems) },
    ]);
  }
}
