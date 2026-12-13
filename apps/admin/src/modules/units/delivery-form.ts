// Salvar da tela Entrega (spec 009b): o que mudou, o plano de gravação e o Descartar.
// Regra pura, sem Vue: a tela só liga campos e botões.
import type { Neighborhood, UnitSettings } from '@foodflow/contracts';
import {
  neighborhoodError,
  settingsFormError,
  toNeighborhoodForm,
  toSettingsForm,
  type NeighborhoodForm,
  type SettingsForm,
} from './settings-form';

export type NeighborhoodRows = Record<string, NeighborhoodForm>;

/** Linha nova, ainda não gravada: nasce na tela e vira POST no Salvar (spec 032). */
export interface NewRow extends NeighborhoodForm {
  key: string;
  kind: 'neighborhood' | 'city';
  cityIbgeCode: string;
  /** O bairro oficial do IBGE que deu origem à linha; null: nome digitado ou cidade inteira. */
  ibgeCode: string | null;
}

const sameNeighborhood = (a: NeighborhoodForm, b: NeighborhoodForm) =>
  a.name === b.name && a.fee === b.fee && a.active === b.active;

/** Os ids dos bairros cujo formulário difere do gravado, na ordem da lista gravada. */
export function dirtyNeighborhoods(saved: readonly Neighborhood[], edited: NeighborhoodRows) {
  return saved
    .filter((row) => {
      const form = edited[row.id];
      return form !== undefined && !sameNeighborhood(form, toNeighborhoodForm(row));
    })
    .map((row) => row.id);
}

/** O formulário de configurações difere do gravado? */
export function settingsDirty(saved: UnitSettings, form: SettingsForm): boolean {
  return JSON.stringify(form) !== JSON.stringify(toSettingsForm(saved));
}

export function isDirty(
  saved: { settings: UnitSettings; neighborhoods: readonly Neighborhood[] },
  form: SettingsForm,
  edited: NeighborhoodRows,
  created: readonly NewRow[] = [],
): boolean {
  return (
    settingsDirty(saved.settings, form) ||
    created.length > 0 ||
    dirtyNeighborhoods(saved.neighborhoods, edited).length > 0
  );
}

export type SaveStep =
  | { kind: 'settings' }
  | { kind: 'neighborhood'; id: string; name: string }
  | { kind: 'create'; key: string; name: string };

export type SavePlan = { error: string } | { error: null; steps: SaveStep[] };

/** A cidade da linha gravada; a linha antiga, sem cidade, vale na cidade da loja. */
const savedCity = (row: Neighborhood, unitCode: string | null) => row.cityIbgeCode ?? unitCode;

/**
 * Valida tudo antes de gravar. Ordem: o que liga (linha nova e reativação), as configurações
 * (se mudaram), depois o resto (edição e desligar): o modo por bairro precisa de bairro ativo
 * no servidor, e desligar o último bairro só vale depois de sair do modo. Ligar um modo numa cidade
 * faz o servidor desligar o outro: esse passo é omitido, senão bateria na versão nova (ou no
 * "último bairro ativo").
 */
export function planSave(
  saved: { settings: UnitSettings; neighborhoods: readonly Neighborhood[] },
  form: SettingsForm,
  edited: NeighborhoodRows,
  created: readonly NewRow[] = [],
  unitCode: string | null = null,
): SavePlan {
  const dirtyIds = dirtyNeighborhoods(saved.neighborhoods, edited);
  const steps: SaveStep[] = [];

  const turnsOn = (id: string) => {
    const row = saved.neighborhoods.find((item) => item.id === id)!;
    return !row.active && edited[id]!.active;
  };
  // "tipo:cidade" dos modos que este salvar liga.
  const switchedOn = new Set<string>([
    ...created.filter((row) => row.active).map((row) => `${row.kind}:${row.cityIbgeCode}`),
    ...dirtyIds
      .filter(turnsOn)
      .map((id) => saved.neighborhoods.find((item) => item.id === id)!)
      .map((row) => `${row.kind}:${savedCity(row, unitCode)}`),
  ]);
  const supersededByServer = (id: string) => {
    const row = saved.neighborhoods.find((item) => item.id === id)!;
    const other = row.kind === 'city' ? 'neighborhood' : 'city';
    return (
      row.active && !edited[id]!.active && switchedOn.has(`${other}:${savedCity(row, unitCode)}`)
    );
  };

  if (settingsDirty(saved.settings, form)) {
    const active =
      saved.neighborhoods.filter((row) => edited[row.id]?.active ?? row.active).length +
      created.filter((row) => row.active).length;
    const invalid = settingsFormError(form, active);
    if (invalid) return { error: `${invalid}.` };
    steps.push({ kind: 'settings' });
  }

  const updates: SaveStep[] = [];
  const turningOn: SaveStep[] = [];
  for (const id of dirtyIds) {
    const row = edited[id]!;
    const invalid = neighborhoodError(row);
    if (invalid) return { error: `${invalid}.` };
    if (supersededByServer(id)) continue;
    const step: SaveStep = { kind: 'neighborhood', id, name: row.name.trim() };
    (turnsOn(id) ? turningOn : updates).push(step);
  }
  for (const row of created) {
    const invalid = neighborhoodError(row);
    if (invalid) return { error: `${invalid}.` };
    turningOn.push({ kind: 'create', key: row.key, name: row.name.trim() });
  }

  return { error: null, steps: [...turningOn, ...steps, ...updates] };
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
    : `Não foi possível salvar ${step.name}. Os seguintes não foram gravados.`;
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
