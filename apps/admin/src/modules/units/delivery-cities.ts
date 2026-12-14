// Cidades atendidas (spec 032): agrupa as linhas por cidade e muda a seleção em memória.
// Regra pura, sem Vue: a tela só liga botões. Nada grava aqui; o Salvar é o delivery-form.
import type { Neighborhood, OfficialNeighborhood } from '@foodflow/contracts';
import type { NeighborhoodForm } from './settings-form';
import type { NeighborhoodRows, NewRow } from './delivery-form';

export const UFS = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
] as const;

export interface CityInfo {
  code: string;
  name: string;
  state: string;
}

/** Uma linha na tela: gravada (chave = id) ou nova (chave = key). */
export interface Line {
  key: string;
  saved: boolean;
  kind: 'neighborhood' | 'city';
  cityCode: string;
  /** O formulário vivo: gravado em `rows`, novo em `created`. */
  form: NeighborhoodForm;
  ibgeCode: string | null;
  /** Nome e UF de uma linha gravada (a antiga, sem cidade, não tem). */
  city: CityInfo | null;
}

export interface CityGroup extends CityInfo {
  mode: 'city' | 'neighborhood';
  /** A linha de "cidade inteira" (ativa, ou a última gravada). */
  wholeLine: Line | null;
  /** Os bairros: ativos e desligados (para marcar de novo). */
  hoods: Line[];
}

export interface DraftState {
  neighborhoods: readonly Neighborhood[];
  rows: NeighborhoodRows;
  created: NewRow[];
  /** A cidade da loja: vale para a linha antiga, sem cidade. */
  unitCity: CityInfo | null;
}

export const nameKey = (name: string): string =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Todas as linhas, gravadas e novas, com o formulário vivo de cada uma. */
export function allLines(state: DraftState): Line[] {
  const lines: Line[] = [];
  for (const row of state.neighborhoods) {
    const form = state.rows[row.id];
    const code = row.cityIbgeCode ?? state.unitCity?.code;
    if (!form || !code) continue;
    lines.push({
      key: row.id,
      saved: true,
      kind: row.kind,
      cityCode: code,
      form,
      ibgeCode: row.ibgeCode,
      city:
        row.cityName && row.state
          ? { code, name: row.cityName, state: row.state }
          : state.unitCity?.code === code
            ? state.unitCity
            : null,
    });
  }
  for (const row of state.created) {
    lines.push({
      key: row.key,
      saved: false,
      kind: row.kind,
      cityCode: row.cityIbgeCode,
      form: row,
      ibgeCode: row.ibgeCode,
      city: null,
    });
  }
  return lines;
}

const byName = (a: Line, b: Line) => a.form.name.localeCompare(b.form.name, 'pt-BR');

/**
 * Um grupo por cidade com linha ativa ou aberta na tela (`pending`). Cidade sem linha ativa
 * e sem estar aberta some: foi removida.
 */
export function cityGroups(state: DraftState, pending: Record<string, CityInfo>): CityGroup[] {
  const lines = allLines(state);
  const codes = new Set<string>([
    ...lines.filter((line) => line.form.active).map((line) => line.cityCode),
    ...Object.keys(pending),
  ]);
  const groups: CityGroup[] = [];
  for (const code of codes) {
    const own = lines.filter((line) => line.cityCode === code);
    const info = pending[code] ?? own.find((line) => line.city)?.city ?? null;
    if (!info) continue;
    const whole = own.filter((line) => line.kind === 'city');
    const wholeLine = whole.find((line) => line.form.active) ?? whole[0] ?? null;
    groups.push({
      ...info,
      mode: wholeLine?.form.active ? 'city' : 'neighborhood',
      wholeLine,
      hoods: own.filter((line) => line.kind === 'neighborhood').sort(byName),
    });
  }
  return groups.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

let counter = 0;
const newKey = () => `new-${(counter += 1)}`;

const cityNameOf = (city: CityInfo) => city.name.slice(0, 60);

/** Desliga as linhas de um tipo na cidade: a gravada desliga, a nova some. */
function dropKind(state: DraftState, cityCode: string, kind: 'neighborhood' | 'city') {
  for (const line of allLines(state)) {
    if (line.cityCode !== cityCode || line.kind !== kind) continue;
    if (line.saved) line.form.active = false;
    else
      state.created.splice(
        state.created.findIndex((row) => row.key === line.key),
        1,
      );
  }
}

/** Atende a cidade inteira: liga (ou cria) a linha da cidade e desliga os bairros. */
export function setWholeCity(state: DraftState, city: CityInfo, fee: string): void {
  dropKind(state, city.code, 'neighborhood');
  const whole = allLines(state).find((line) => line.cityCode === city.code && line.kind === 'city');
  if (whole) {
    whole.form.active = true;
    whole.form.fee = fee;
    return;
  }
  state.created.push({
    key: newKey(),
    kind: 'city',
    cityIbgeCode: city.code,
    name: cityNameOf(city),
    fee,
    active: true,
    ibgeCode: null,
  });
}

/** Passa para "por bairros": desliga a cidade inteira; os bairros se marcam depois. */
export function setByNeighborhoods(state: DraftState, cityCode: string): void {
  dropKind(state, cityCode, 'city');
}

/**
 * Marca um bairro. Se já existe linha dele na cidade (mesmo código do IBGE ou mesmo nome),
 * liga a mesma linha; senão cria uma nova.
 */
export function pickNeighborhood(
  state: DraftState,
  city: CityInfo,
  name: string,
  fee: string,
  ibgeCode: string | null,
): void {
  const key = nameKey(name);
  const same = allLines(state).filter(
    (line) => line.cityCode === city.code && line.kind === 'neighborhood',
  );
  const found =
    (ibgeCode ? same.find((line) => line.ibgeCode === ibgeCode) : undefined) ??
    same.find((line) => nameKey(line.form.name) === key);
  if (found) {
    found.form.active = true;
    found.form.fee = fee;
    return;
  }
  state.created.push({
    key: newKey(),
    kind: 'neighborhood',
    cityIbgeCode: city.code,
    name: name.trim().slice(0, 60),
    fee,
    active: true,
    ibgeCode,
  });
}

/** Desmarca um bairro: a linha gravada desliga (nada se apaga), a nova some. */
export function unpickNeighborhood(state: DraftState, key: string): void {
  const line = allLines(state).find((item) => item.key === key);
  if (!line) return;
  if (line.saved) line.form.active = false;
  else
    state.created.splice(
      state.created.findIndex((row) => row.key === key),
      1,
    );
}

/** Tira a cidade: desliga todas as linhas dela. */
export function removeCity(state: DraftState, cityCode: string): void {
  dropKind(state, cityCode, 'city');
  dropKind(state, cityCode, 'neighborhood');
}

/** A cidade da loja como `CityInfo`, se o endereço tem tudo. */
export function unitCityInfo(
  address: { cityIbgeCode: string | null; city: string; state: string } | null | undefined,
): CityInfo | null {
  return address?.cityIbgeCode
    ? { code: address.cityIbgeCode, name: address.city, state: address.state }
    : null;
}

/** Um bairro na lista da cidade: do IBGE, só gravado, ou os dois. */
export interface HoodItem {
  id: string;
  name: string;
  ibgeCode: string | null;
  line: Line | null;
}

/**
 * A lista de bairros de uma cidade: os do IBGE mais as linhas que não são deles (digitadas).
 * Marcados primeiro, depois em ordem alfabética; `search` filtra pelo nome.
 */
export function hoodItems(
  group: Pick<CityGroup, 'hoods'>,
  official: readonly OfficialNeighborhood[],
  search: string,
): HoodItem[] {
  const used = new Set<string>();
  const items: HoodItem[] = official.map((item) => {
    const line =
      group.hoods.find((hood) => !used.has(hood.key) && hood.ibgeCode === item.code) ??
      group.hoods.find(
        (hood) => !used.has(hood.key) && nameKey(hood.form.name) === nameKey(item.name),
      ) ??
      null;
    if (line) used.add(line.key);
    return { id: item.code, name: item.name, ibgeCode: item.code, line };
  });
  for (const hood of group.hoods) {
    if (!used.has(hood.key)) {
      items.push({ id: hood.key, name: hood.form.name, ibgeCode: hood.ibgeCode, line: hood });
    }
  }
  const key = nameKey(search ?? '');
  return items
    .filter((item) => nameKey(item.name).includes(key))
    .sort(
      (a, b) =>
        Number(b.line?.form.active ?? false) - Number(a.line?.form.active ?? false) ||
        a.name.localeCompare(b.name, 'pt-BR'),
    );
}
