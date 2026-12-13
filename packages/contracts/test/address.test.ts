// Contratos do endereço da loja (spec 023).
import { describe, expect, it } from 'vitest';
import {
  AddressInput,
  CreateUnitInput,
  DeliveryAddressInput,
  DeliveryAreaQuery,
  DeliveryAreaResult,
  ERRORS,
  GeoPolygon,
  GeocodeInput,
  PostalCode,
  UpdateUnitInput,
  formatAddressLine,
  formatPostalCode,
  normalizePlaceName,
} from '../src/index.js';

const base = {
  postalCode: '01310-100',
  street: 'Avenida Paulista',
  number: '1000',
  district: 'Bela Vista',
  city: 'São Paulo',
  state: 'sp',
};

describe('PostalCode', () => {
  it('aceita com ou sem hífen e normaliza para 8 dígitos', () => {
    expect(PostalCode.parse('01310-100')).toBe('01310100');
    expect(PostalCode.parse(' 01310100 ')).toBe('01310100');
  });

  it('recusa o que não tem 8 dígitos', () => {
    expect(PostalCode.safeParse('1310-100').success).toBe(false);
    expect(PostalCode.safeParse('0131010a').success).toBe(false);
    expect(PostalCode.safeParse('').success).toBe(false);
  });
});

describe('AddressInput', () => {
  it('normaliza CEP e UF e preenche os opcionais com nulo', () => {
    expect(AddressInput.parse(base)).toEqual({
      ...base,
      postalCode: '01310100',
      state: 'SP',
      complement: null,
      cityIbgeCode: null,
      location: null,
    });
  });

  it.each(['postalCode', 'street', 'number', 'district', 'city', 'state'])(
    'recusa sem %s',
    (field) => {
      expect(AddressInput.safeParse({ ...base, [field]: '' }).success).toBe(false);
      const rest: Record<string, string> = { ...base };
      delete rest[field];
      expect(AddressInput.safeParse(rest).success).toBe(false);
    },
  );

  it('recusa UF com mais de 2 letras, IBGE torto e ponto fora da faixa', () => {
    expect(AddressInput.safeParse({ ...base, state: 'SPP' }).success).toBe(false);
    expect(AddressInput.safeParse({ ...base, cityIbgeCode: '123' }).success).toBe(false);
    expect(AddressInput.safeParse({ ...base, location: { lat: 91, lng: 0 } }).success).toBe(false);
    expect(AddressInput.safeParse({ ...base, location: { lat: -23.5, lng: -46.6 } }).success).toBe(
      true,
    );
  });
});

describe('unidade com endereço', () => {
  it('CreateUnitInput: address é opcional e vale nulo', () => {
    expect(CreateUnitInput.parse({ name: 'Matriz' }).address).toBeNull();
    expect(CreateUnitInput.parse({ name: 'Matriz', address: base }).address?.postalCode).toBe(
      '01310100',
    );
  });

  it('UpdateUnitInput: address nulo limpa o endereço e conta como alteração', () => {
    expect(UpdateUnitInput.safeParse({ version: 1, address: null }).success).toBe(true);
    expect(UpdateUnitInput.safeParse({ version: 1 }).success).toBe(false);
  });
});

describe('GeocodeInput', () => {
  it('exige rua, número, cidade e UF', () => {
    const ok = { street: 'Rua X', number: '10', city: 'Recife', state: 'PE' };
    expect(GeocodeInput.safeParse(ok).success).toBe(true);
    expect(GeocodeInput.safeParse({ ...ok, number: '' }).success).toBe(false);
  });
});

describe('formatAddressLine', () => {
  it('monta o texto com complemento', () => {
    expect(
      formatAddressLine({
        street: 'Rua X',
        number: '482',
        complement: 'Sala 2',
        district: 'Centro',
        city: 'Cidade',
        state: 'SP',
      }),
    ).toBe('Rua X, 482 – Sala 2 – Centro, Cidade/SP');
  });

  it('monta o texto sem complemento', () => {
    expect(
      formatAddressLine({
        street: 'Rua X',
        number: '482',
        complement: null,
        district: 'Centro',
        city: 'Cidade',
        state: 'SP',
      }),
    ).toBe('Rua X, 482 – Centro, Cidade/SP');
  });

  it('nunca passa de 200 caracteres', () => {
    const long = 'a'.repeat(120);
    const line = formatAddressLine({
      street: long,
      number: '1',
      complement: 'c'.repeat(80),
      district: 'd'.repeat(80),
      city: 'e'.repeat(80),
      state: 'SP',
    });
    expect(line.length).toBeLessThanOrEqual(200);
  });
});

describe('formatPostalCode e erros', () => {
  it('põe o hífen no CEP', () => {
    expect(formatPostalCode('01310100')).toBe('01310-100');
    expect(formatPostalCode('123')).toBe('123');
  });

  it('os erros novos têm status e mensagem', () => {
    expect(ERRORS.cep_not_found.status).toBe(404);
    expect(ERRORS.cep_unavailable.status).toBe(503);
    expect(ERRORS.geocode_unavailable.status).toBe(503);
  });
});

describe('normalizePlaceName', () => {
  it('tira acento, maiúscula e espaço sobrando', () => {
    expect(normalizePlaceName('  Água  Verde ')).toBe('agua verde');
    expect(normalizePlaceName('SÃO JOÃO')).toBe(normalizePlaceName('Sao Joao'));
    expect(normalizePlaceName('')).toBe('');
  });
});

describe('DeliveryAddressInput', () => {
  it('aceita sem CEP e sem complemento', () => {
    const parsed = DeliveryAddressInput.parse({
      street: 'Rua A',
      number: '1',
      district: 'Centro',
      city: 'Cidade',
      state: 'sp',
    });
    expect(parsed).toMatchObject({ state: 'SP' });
    expect(parsed.postalCode).toBeUndefined();
  });
});

describe('GeoPolygon', () => {
  const ring = [
    [-46.6, -23.5],
    [-46.5, -23.5],
    [-46.5, -23.4],
    [-46.6, -23.5],
  ];
  const polygon = (coordinates: number[][][]) => ({ type: 'Polygon', coordinates });

  it('aceita um anel fechado de 4 pontos', () => {
    expect(GeoPolygon.safeParse(polygon([ring])).success).toBe(true);
  });

  it.each([
    ['anel aberto', [ring.slice(0, 3).concat([[-46.4, -23.3]])]],
    ['menos de 4 pontos', [ring.slice(0, 3)]],
    [
      'mais de 500 pontos',
      [[...Array.from({ length: 500 }, (_, i) => [-46 + i / 1000, -23]), ring[0]]],
    ],
    ['longitude fora da faixa', [ring.map(([, lat]) => [200, lat])]],
    ['latitude fora da faixa', [ring.map(([lng]) => [lng, 95])]],
    ['com buraco (dois anéis)', [ring, ring]],
  ])('recusa %s', (_label, coordinates) => {
    expect(GeoPolygon.safeParse(polygon(coordinates as number[][][])).success).toBe(false);
  });

  it('recusa outro tipo de geometria', () => {
    expect(GeoPolygon.safeParse({ type: 'Point', coordinates: [ring[0]] }).success).toBe(false);
  });
});

describe('DeliveryAreaQuery e DeliveryAreaResult (spec 030)', () => {
  const unitId = '00000000-0000-7000-8000-000000000001';

  it('a consulta pede unidade, rua, número, cidade e UF', () => {
    const ok = DeliveryAreaQuery.parse({
      unitId,
      street: 'Rua A',
      number: '5',
      city: 'Campinas',
      state: 'sp',
    });
    expect(ok.state).toBe('SP');
    expect(DeliveryAreaQuery.safeParse({ unitId, street: 'Rua A' }).success).toBe(false);
    expect(
      DeliveryAreaQuery.safeParse({ unitId: 'x', street: 'a', number: '1', city: 'c', state: 'SP' })
        .success,
    ).toBe(false);
  });

  it('o resultado tem só três formas', () => {
    expect(DeliveryAreaResult.safeParse({ match: unitId }).success).toBe(true);
    expect(DeliveryAreaResult.safeParse({ outside: true }).success).toBe(true);
    expect(DeliveryAreaResult.safeParse({ unknown: true }).success).toBe(true);
    expect(DeliveryAreaResult.safeParse({ outside: false }).success).toBe(false);
    expect(DeliveryAreaResult.safeParse({ match: 'x' }).success).toBe(false);
  });
});
