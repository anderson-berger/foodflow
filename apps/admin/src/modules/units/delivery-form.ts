// Salvar da tela Entrega (spec 009b): o que mudou, o plano de gravação e o Descartar.
// Regra pura, sem Vue: a tela só liga campos e botões.
import type { GeoPolygon, Neighborhood, UnitSettings } from '@foodflow/contracts';
import { areaError, sameArea } from './area-form';
import {
  neighborhoodError,
  settingsFormError,
  toNeighborhoodForm,
  toSettingsForm,
  type NeighborhoodForm,
  type SettingsForm,
} from './settings-form';

export type NeighborhoodRows = Record<string, NeighborhoodForm>;

const sameNeighborhood = (a: NeighborhoodForm, b: NeighborhoodForm) =>
  a.name === b.name &&
  a.fee === b.fee &&
  a.active === b.active &&
  a.ibgeCode === b.ibgeCode &&
  sameArea(a.area, b.area);

/** Os ids dos bairros cujo formulário difere do gravado, na ordem da lista gravada. */
export function dirtyNeighborhoods(saved: readonly Neighborhood[], edited: NeighborhoodRows) {
  return saved
    .filter((row) => {
      const form = edited[row.id];
      return form !== undefined && !sameNeighborhood(form, toNeighborhoodForm(row));
    })
    .map((row) => row.id);
}

/**
 * O que mandar do contorno: nada se não mudou; o código do bairro oficial se ele mudou
 * (o servidor copia o contorno); senão o contorno desenhado.
 */
export function outlineChange(
  saved: Pick<Neighborhood, 'area' | 'ibgeCode'>,
  edited: Pick<NeighborhoodForm, 'area' | 'ibgeCode'>,
): { ibgeCode: string } | { area: GeoPolygon | null } | Record<string, never> {
  if (edited.ibgeCode !== null && edited.ibgeCode !== saved.ibgeCode) {
    return { ibgeCode: edited.ibgeCode };
  }
  return sameArea(edited.area, saved.area) ? {} : { area: edited.area };
}

/** O formulário de configurações difere do gravado? */
export function settingsDirty(saved: UnitSettings, form: SettingsForm): boolean {
  return JSON.stringify(form) !== JSON.stringify(toSettingsForm(saved));
}

export function isDirty(
  saved: { settings: UnitSettings; neighborhoods: readonly Neighborhood[] },
  form: SettingsForm,
  edited: NeighborhoodRows,
): boolean {
  return (
    settingsDirty(saved.settings, form) ||
    dirtyNeighborhoods(saved.neighborhoods, edited).length > 0
  );
}

export type SaveStep = { kind: 'settings' } | { kind: 'neighborhood'; id: string; name: string };

export type SavePlan = { error: string } | { error: null; steps: SaveStep[] };

/**
 * Valida tudo antes de gravar. Ordem: as configurações (se mudaram) e depois cada bairro
 * alterado, na ordem da lista. Bairro que o formulário deixa inativo não conta para o modo.
 */
export function planSave(
  saved: { settings: UnitSettings; neighborhoods: readonly Neighborhood[] },
  form: SettingsForm,
  edited: NeighborhoodRows,
): SavePlan {
  const dirtyIds = dirtyNeighborhoods(saved.neighborhoods, edited);
  const steps: SaveStep[] = [];

  if (settingsDirty(saved.settings, form)) {
    const active = saved.neighborhoods.filter((row) => edited[row.id]?.active ?? row.active);
    const invalid = settingsFormError(form, active.length);
    if (invalid) return { error: `${invalid}.` };
    steps.push({ kind: 'settings' });
  }

  for (const id of dirtyIds) {
    const row = edited[id]!;
    const invalid = neighborhoodError(row) ?? areaError(row.area);
    if (invalid) return { error: `${invalid}.` };
    steps.push({ kind: 'neighborhood', id, name: row.name.trim() });
  }

  return { error: null, steps };
}

export type RunResult = { ok: true } | { ok: false; failed: SaveStep };

/** Executa em ordem e para no primeiro passo que falhar. */
export async function runSteps(
  steps: readonly SaveStep[],
  run: (step: SaveStep) => Promise<boolean>,
): Promise<RunResult> {
  for (const step of steps) {
    if (!(await run(step))) return { ok: false, failed: step };
  }
  return { ok: true };
}

/** O que a tela mostra quando um passo falha. */
export function failureText(step: SaveStep): string {
  return step.kind === 'settings'
    ? 'Não foi possível salvar as configurações. Nada depois dela foi gravado.'
    : `Não foi possível salvar o bairro ${step.name}. Os seguintes não foram gravados.`;
}

/** Descartar: o que está gravado volta para os formulários. */
export function discardedForms(saved: {
  settings: UnitSettings;
  neighborhoods: readonly Neighborhood[];
}): { form: SettingsForm; rows: NeighborhoodRows } {
  const rows: NeighborhoodRows = {};
  for (const row of saved.neighborhoods) rows[row.id] = toNeighborhoodForm(row);
  return { form: toSettingsForm(saved.settings), rows };
}
