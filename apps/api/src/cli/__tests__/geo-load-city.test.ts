// geo:load-city (spec 031): carga por arquivo, sem rede, contra o banco de teste.
import { describe, expect, it } from 'vitest';
import { geoNeighborhoodsRepo } from '../../platform/db/global-repos/geo-neighborhoods.repo.js';
import { loadCity } from '../geo-load-city.js';

/** Cidade fictícia por teste, para não colidir com outros arquivos que usam a tabela. */
const randomCity = (): string =>
  `9${String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')}`;

function feature(city: string, n: number, name: string, cityName = 'Cidade Teste') {
  const x = -49 + n * 0.01;
  return {
    properties: {
      cd_bairro: `${city}${String(n).padStart(3, '0')}`,
      nm_bairro: name,
      cd_mun: city,
      nm_mun: cityName,
      sigla_uf: 'PR',
    },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [x, -25],
          [x + 0.005, -25],
          [x + 0.005, -24.995],
          [x, -25],
        ],
      ],
    },
  };
}

describe('geo:load-city', () => {
  it('grava os bairros da cidade e, rodando de novo, troca sem duplicar', async () => {
    const city = randomCity();
    const first = await loadCity({
      ibge: city,
      source: { features: [feature(city, 1, 'Centro'), feature(city, 2, 'Água Verde')] },
    });
    expect(first).toEqual({ loaded: 2, skipped: 0 });

    const second = await loadCity({
      ibge: city,
      source: { features: [feature(city, 1, 'Centro')] },
    });
    expect(second.loaded).toBe(1);
    const rows = await geoNeighborhoodsRepo.listByCityCode(city);
    expect(rows.map((r) => r.name)).toEqual(['Centro']);
  });

  it('cidade sem bairros grava 0 sem erro', async () => {
    const city = randomCity();
    await expect(loadCity({ ibge: city, source: { features: [] } })).resolves.toEqual({
      loaded: 0,
      skipped: 0,
    });
  });

  it('código IBGE inválido: erro claro', async () => {
    await expect(loadCity({ ibge: '123', source: { features: [] } })).rejects.toThrow(
      /Dados inválidos.*7 dígitos/,
    );
  });

  it('bairro de outra cidade no arquivo é pulado', async () => {
    const city = randomCity();
    const other = randomCity();
    const result = await loadCity({
      ibge: city,
      source: { features: [feature(city, 1, 'Centro'), feature(other, 1, 'Alheio')] },
    });
    expect(result).toEqual({ loaded: 1, skipped: 1 });
  });

  it('acha a cidade pelo nome sem acento e sem caixa', async () => {
    const city = randomCity();
    await loadCity({
      ibge: city,
      source: { features: [feature(city, 1, 'Centro', 'São Único Teste')] },
    });
    const found = await geoNeighborhoodsRepo.listByCityName('PR', 'SAO UNICO teste');
    expect(found.map((r) => r.cityIbgeCode)).toEqual([city]);
  });
});
