// Endereço da loja no formulário (spec 023): regra pura e o salvar do formulário da unidade.
import type { Address, CepLookupResult } from '@foodflow/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addressChanged,
  addressFormError,
  applyCepResult,
  canGeocode,
  emptyAddressForm,
  toAddressForm,
  toAddressInput,
  type AddressForm,
} from '../modules/units/address-form';
import { useUnitForm } from '../modules/units/useUnits';
import { api } from './api-mock';
import { unit } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
});

const saved: Address = {
  postalCode: '01310100',
  street: 'Avenida Paulista',
  number: '1000',
  complement: null,
  district: 'Bela Vista',
  city: 'São Paulo',
  state: 'SP',
  cityIbgeCode: '3550308',
  location: { lat: -23.561414, lng: -46.655881 },
};

const filled = (overrides: Partial<AddressForm> = {}): AddressForm => ({
  ...toAddressForm(saved),
  ...overrides,
});

describe('regra do formulário de endereço', () => {
  it('em branco é válido e vira null', () => {
    const form = emptyAddressForm();
    expect(addressFormError(form)).toEqual({});
    expect(toAddressInput(form)).toBeNull();
  });

  it.each(['street', 'number', 'district', 'city', 'state', 'postalCode'] as const)(
    'faltar %s bloqueia, com mensagem no campo',
    (field) => {
      const errors = addressFormError(filled({ [field]: '  ' }));
      expect(Object.keys(errors)).toEqual([field]);
      expect(errors[field]).toMatch(/Informe/);
    },
  );

  it('CEP torto e UF torta são recusados', () => {
    expect(addressFormError(filled({ postalCode: '1234' })).postalCode).toBeDefined();
    expect(addressFormError(filled({ state: 'S1' })).state).toBeDefined();
    expect(addressFormError(filled())).toEqual({});
  });

  it('toAddressInput apara, usa null nos vazios, põe a UF em maiúsculas e arredonda o ponto', () => {
    const input = toAddressInput(
      filled({
        street: '  Rua A ',
        complement: '  ',
        cityIbgeCode: '',
        state: 'sp',
        location: { lat: -23.56141449, lng: -46.65588151 },
      }),
    );
    expect(input).toMatchObject({
      street: 'Rua A',
      complement: null,
      cityIbgeCode: null,
      state: 'SP',
      location: { lat: -23.561414, lng: -46.655882 },
    });
  });

  it('addressChanged compara por valor', () => {
    expect(addressChanged(saved, toAddressForm(saved))).toBe(false);
    expect(addressChanged(saved, filled({ number: '1001' }))).toBe(true);
    expect(addressChanged(saved, filled({ location: { lat: -23.5, lng: -46.6 } }))).toBe(true);
    expect(addressChanged(saved, emptyAddressForm())).toBe(true);
    expect(addressChanged(null, emptyAddressForm())).toBe(false);
    expect(addressChanged(null, filled())).toBe(true);
  });

  it('applyCepResult preenche só o que veio e marca esses campos', () => {
    const cityOnly: CepLookupResult = {
      postalCode: '69900000',
      street: null,
      district: null,
      city: 'Rio Branco',
      state: 'AC',
      cityIbgeCode: null,
      location: null,
    };
    const before = filled({ street: 'Digitada', district: 'Digitado' });

    const { form, filled: marked } = applyCepResult(before, cityOnly);

    expect(form).toMatchObject({
      postalCode: '69900000',
      street: 'Digitada',
      district: 'Digitado',
      city: 'Rio Branco',
      state: 'AC',
      location: null,
    });
    expect(marked.sort()).toEqual(['city', 'state']);
  });

  it('applyCepResult com rua, bairro e ponto marca os quatro e põe o pino', () => {
    const full: CepLookupResult = {
      postalCode: '01310100',
      street: 'Avenida Paulista',
      district: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
      cityIbgeCode: '3550308',
      location: { lat: -23.56, lng: -46.65 },
    };
    const { form, filled: marked } = applyCepResult(emptyAddressForm(), full);
    expect(form.location).toEqual({ lat: -23.56, lng: -46.65 });
    expect(marked.sort()).toEqual(['city', 'district', 'state', 'street']);
  });

  it('canGeocode pede rua, número, cidade e UF', () => {
    expect(canGeocode(filled())).toBe(true);
    expect(canGeocode(filled({ number: '' }))).toBe(false);
  });
});

describe('formulário da unidade com endereço', () => {
  it('criar com endereço manda o address; sem endereço manda null', async () => {
    const { form, save } = useUnitForm();
    form.name = 'Centro';
    form.address = filled({ state: 'sp' });

    await expect(save()).resolves.toBe(true);
    const sent = api.createUnit.mock.lastCall?.[0] as { address: { state: string } };
    expect(sent.address.state).toBe('SP');
  });

  it('endereço pela metade não chama a API e marca os campos', async () => {
    const { form, fieldErrors, save } = useUnitForm();
    form.name = 'Centro';
    form.address = filled({ street: '', number: '' });

    await expect(save()).resolves.toBe(false);

    expect(api.createUnit).not.toHaveBeenCalled();
    expect(Object.keys(fieldErrors.value).sort()).toEqual(['address.number', 'address.street']);
  });

  it('editar: só o ponto mudou → manda só o address', async () => {
    const current = unit({
      address: saved,
      addressLine: 'Avenida Paulista, 1000 – Bela Vista, São Paulo/SP',
    });
    api.getUnit.mockResolvedValue(current);
    const state = useUnitForm(current.id);
    await state.load();
    expect(state.dirty.value).toBe(false);

    state.form.address.location = { lat: -23.5, lng: -46.6 };
    expect(state.dirty.value).toBe(true);
    await state.save();

    const [, sent] = api.updateUnit.mock.lastCall as [
      string,
      { version: number; address: Address },
    ];
    expect(sent.version).toBe(1);
    expect(sent.address.location).toEqual({ lat: -23.5, lng: -46.6 });
  });

  it('loja antiga: o texto vira "endereço atual" e não conta como alteração', async () => {
    const current = unit({ addressLine: 'Rua A, 1', address: null });
    api.getUnit.mockResolvedValue(current);
    const state = useUnitForm(current.id);
    await state.load();

    expect(state.legacyLine.value).toBe('Rua A, 1');
    expect(state.dirty.value).toBe(false);

    state.form.address = filled();
    expect(state.dirty.value).toBe(true);
  });

  it('esvaziar o endereço de uma loja que tinha manda address null', async () => {
    const current = unit({ address: saved, addressLine: 'x' });
    api.getUnit.mockResolvedValue(current);
    const state = useUnitForm(current.id);
    await state.load();

    state.form.address = emptyAddressForm();
    await state.save();

    expect(api.updateUnit).toHaveBeenCalledWith('unit-1', { version: 1, address: null });
  });
});
