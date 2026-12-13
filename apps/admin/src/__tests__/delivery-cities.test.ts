// Cidades atendidas: agrupar por cidade e mudar a seleção em memória (spec 032).
import type { Neighborhood } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import {
  cityGroups,
  hoodItems,
  pickNeighborhood,
  removeCity,
  setByNeighborhoods,
  setWholeCity,
  unpickNeighborhood,
  type CityInfo,
  type DraftState,
} from '../modules/units/delivery-cities';
import type { NewRow } from '../modules/units/delivery-form';
import { toNeighborhoodForm } from '../modules/units/settings-form';

const CWB: CityInfo = { code: '4106902', name: 'Curitiba', state: 'PR' };
const SP: CityInfo = { code: '3550308', name: 'São Paulo', state: 'SP' };

const row = (id: string, name: string, over: Partial<Neighborhood> = {}): Neighborhood => ({
  id,
  name,
  feeCents: 500,
  active: true,
  kind: 'neighborhood',
  cityIbgeCode: CWB.code,
  cityName: CWB.name,
  state: CWB.state,
  area: null,
  areaSource: null,
  ibgeCode: null,
  sort: 0,
  version: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

function stateOf(neighborhoods: Neighborhood[], unitCity: CityInfo | null = CWB): DraftState {
  return {
    neighborhoods,
    rows: Object.fromEntries(neighborhoods.map((item) => [item.id, toNeighborhoodForm(item)])),
    created: [] as NewRow[],
    unitCity,
  };
}

describe('cityGroups', () => {
  it('um grupo por cidade, com o modo e os bairros em ordem alfabética', () => {
    const state = stateOf([
      row('a', 'Vila'),
      row('b', 'Batel'),
      row('c', 'São Paulo', {
        kind: 'city',
        cityIbgeCode: SP.code,
        cityName: 'São Paulo',
        state: 'SP',
      }),
    ]);
    const groups = cityGroups(state, {});

    expect(groups.map((g) => [g.name, g.mode])).toEqual([
      ['Curitiba', 'neighborhood'],
      ['São Paulo', 'city'],
    ]);
    expect(groups[0]!.hoods.map((h) => h.form.name)).toEqual(['Batel', 'Vila']);
  });

  it('a linha sem cidade vale na cidade da loja', () => {
    const state = stateOf([
      row('a', 'Centro', { cityIbgeCode: null, cityName: null, state: null }),
    ]);

    expect(cityGroups(state, {}).map((g) => g.code)).toEqual([CWB.code]);
  });

  it('cidade sem linha ativa some; aberta na tela (pending), fica', () => {
    const state = stateOf([row('a', 'Centro', { active: false })]);

    expect(cityGroups(state, {})).toEqual([]);
    expect(cityGroups(state, { [CWB.code]: CWB })).toHaveLength(1);
  });
});

describe('troca de modo e seleção', () => {
  it('cidade inteira cria a linha nova e desliga os bairros', () => {
    const state = stateOf([row('a', 'Centro')]);
    setWholeCity(state, CWB, '8,00');

    expect(state.rows.a!.active).toBe(false);
    expect(state.created).toMatchObject([{ kind: 'city', cityIbgeCode: CWB.code, fee: '8,00' }]);
    expect(cityGroups(state, {})[0]!.mode).toBe('city');
  });

  it('cidade inteira de novo reativa a mesma linha, sem criar outra', () => {
    const state = stateOf([row('c', 'Curitiba', { kind: 'city', active: false })]);
    setWholeCity(state, CWB, '9,00');

    expect(state.created).toEqual([]);
    expect(state.rows.c).toMatchObject({ active: true, fee: '9,00' });
  });

  it('por bairros desliga a cidade inteira e descarta a linha nova dela', () => {
    const state = stateOf([row('c', 'Curitiba', { kind: 'city' })]);
    setByNeighborhoods(state, CWB.code);
    expect(state.rows.c!.active).toBe(false);

    setWholeCity(state, SP, '7,00');
    setByNeighborhoods(state, SP.code);
    expect(state.created).toEqual([]);
  });

  it('marcar bairro que tem linha desligada reativa a mesma linha (por código ou nome)', () => {
    const state = stateOf([
      row('a', 'Centro', { active: false, ibgeCode: '4106902001' }),
      row('b', 'Água Verde', { active: false }),
    ]);
    pickNeighborhood(state, CWB, 'Centro', '3,00', '4106902001');
    pickNeighborhood(state, CWB, 'agua verde', '4,00', '4106902002');

    expect(state.created).toEqual([]);
    expect(state.rows.a).toMatchObject({ active: true, fee: '3,00' });
    expect(state.rows.b).toMatchObject({ active: true, fee: '4,00' });
  });

  it('bairro novo vira linha nova; desmarcar a tira, e a gravada só desliga', () => {
    const state = stateOf([row('a', 'Centro')]);
    pickNeighborhood(state, CWB, ' Batel ', '5,00', null);
    expect(state.created).toMatchObject([{ kind: 'neighborhood', name: 'Batel', ibgeCode: null }]);

    unpickNeighborhood(state, state.created[0]!.key);
    unpickNeighborhood(state, 'a');
    expect(state.created).toEqual([]);
    expect(state.rows.a!.active).toBe(false);
  });

  it('remover a cidade desliga todas as linhas dela e não toca nas outras', () => {
    const other = row('s', 'Sé', { cityIbgeCode: SP.code, cityName: 'São Paulo', state: 'SP' });
    const state = stateOf([
      row('a', 'Centro'),
      row('c', 'Curitiba', { kind: 'city', active: false }),
      other,
    ]);
    pickNeighborhood(state, CWB, 'Batel', '5,00', null);
    removeCity(state, CWB.code);

    expect(state.created).toEqual([]);
    expect(state.rows.a!.active).toBe(false);
    expect(state.rows.s!.active).toBe(true);
  });
});

describe('hoodItems', () => {
  const official = [
    { code: '1', name: 'Centro' },
    { code: '2', name: 'Batel' },
    { code: '3', name: 'Água Verde' },
  ];

  it('marcados primeiro, depois ordem alfabética; digitado sem IBGE entra na lista', () => {
    const state = stateOf([row('a', 'Centro', { ibgeCode: '1' }), row('x', 'Bairro Digitado')]);
    const [group] = cityGroups(state, {});
    const names = hoodItems(group!, official, '').map((item) => item.name);

    expect(names).toEqual(['Bairro Digitado', 'Centro', 'Água Verde', 'Batel']);
  });

  it('a busca ignora acento e caixa', () => {
    const state = stateOf([row('a', 'Centro')]);
    const [group] = cityGroups(state, {});

    expect(hoodItems(group!, official, 'AGUA').map((item) => item.name)).toEqual(['Água Verde']);
  });
});
