// Endereço da loja no formulário: regra pura, sem tela (spec 023; decisão 198).
import type { Address, AddressInput, CepLookupResult, GeoPoint } from '@foodflow/contracts';

export interface AddressForm {
  postalCode: string; // 8 dígitos, sem máscara
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
  cityIbgeCode: string;
  location: GeoPoint | null;
}

/** Os campos de texto, na ordem da tela. */
export type AddressField =
  'postalCode' | 'street' | 'number' | 'complement' | 'district' | 'city' | 'state';

/** Sem estes, o servidor recusa o endereço (decisão 198). */
export const REQUIRED_FIELDS: readonly AddressField[] = [
  'postalCode',
  'street',
  'number',
  'district',
  'city',
  'state',
];

export const ADDRESS_MESSAGES: Record<AddressField, string> = {
  postalCode: 'Informe o CEP, com 8 dígitos.',
  street: 'Informe a rua.',
  number: 'Informe o número.',
  complement: 'Use no máximo 80 caracteres.',
  district: 'Informe o bairro.',
  city: 'Informe a cidade.',
  state: 'Informe a UF, com 2 letras.',
};

/** Onde o mapa abre quando não há ponto nem endereço: o Brasil. */
export const BRAZIL_CENTER: GeoPoint = { lat: -14.235, lng: -51.925 };

export const emptyAddressForm = (): AddressForm => ({
  postalCode: '',
  street: '',
  number: '',
  complement: '',
  district: '',
  city: '',
  state: '',
  cityIbgeCode: '',
  location: null,
});

export function toAddressForm(address: Address | null): AddressForm {
  if (address === null) return emptyAddressForm();
  return {
    postalCode: address.postalCode,
    street: address.street,
    number: address.number,
    complement: address.complement ?? '',
    district: address.district,
    city: address.city,
    state: address.state,
    cityIbgeCode: address.cityIbgeCode ?? '',
    location: address.location,
  };
}

const TEXT_FIELDS: readonly AddressField[] = [
  'postalCode',
  'street',
  'number',
  'complement',
  'district',
  'city',
  'state',
];

/** Nada preenchido: a loja fica sem endereço estruturado. */
export const isAddressBlank = (form: AddressForm): boolean =>
  TEXT_FIELDS.every((field) => form[field].trim() === '') && form.location === null;

/** Vazio quando está tudo certo. Endereço em branco é válido; pela metade, não. */
export function addressFormError(form: AddressForm): Partial<Record<AddressField, string>> {
  if (isAddressBlank(form)) return {};
  const errors: Partial<Record<AddressField, string>> = {};
  for (const field of REQUIRED_FIELDS) {
    if (form[field].trim() === '') errors[field] = ADDRESS_MESSAGES[field];
  }
  if (form.postalCode.trim() !== '' && !/^\d{8}$/.test(form.postalCode.trim())) {
    errors.postalCode = ADDRESS_MESSAGES.postalCode;
  }
  const state = form.state.trim();
  if (state !== '' && !/^[A-Za-z]{2}$/.test(state)) errors.state = ADDRESS_MESSAGES.state;
  if (form.complement.trim().length > 80) errors.complement = ADDRESS_MESSAGES.complement;
  return errors;
}

/** O banco guarda 6 casas: o ponto vai arredondado, e a comparação com o gravado bate. */
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Campo vazio vai como null; endereço em branco vira null. Chame depois de validar. */
export function toAddressInput(form: AddressForm): AddressInput | null {
  if (isAddressBlank(form)) return null;
  return {
    postalCode: form.postalCode.trim(),
    street: form.street.trim(),
    number: form.number.trim(),
    complement: form.complement.trim() || null,
    district: form.district.trim(),
    city: form.city.trim(),
    state: form.state.trim().toUpperCase(),
    cityIbgeCode: form.cityIbgeCode.trim() || null,
    location: form.location
      ? { lat: round6(form.location.lat), lng: round6(form.location.lng) }
      : null,
  };
}

/** O formulário difere do endereço gravado, comparando por valor? */
export function addressChanged(original: Address | null, form: AddressForm): boolean {
  const next = toAddressInput(form);
  if (original === null || next === null) return original !== next;
  const keys = Object.keys(next) as (keyof AddressInput)[];
  return keys.some((key) => JSON.stringify(original[key]) !== JSON.stringify(next[key]));
}

/**
 * Preenche só o que o CEP trouxe e diz quais campos vieram dele. O ponto do CEP, se houver,
 * vira o pino; sem ele, o pino antigo sai (era de outro CEP).
 */
export function applyCepResult(
  form: AddressForm,
  result: CepLookupResult,
): { form: AddressForm; filled: AddressField[] } {
  const next: AddressForm = {
    ...form,
    postalCode: result.postalCode,
    city: result.city,
    state: result.state,
    cityIbgeCode: result.cityIbgeCode ?? '',
    location: result.location,
  };
  const filled: AddressField[] = ['city', 'state'];
  if (result.street !== null) {
    next.street = result.street;
    filled.push('street');
  }
  if (result.district !== null) {
    next.district = result.district;
    filled.push('district');
  }
  return { form: next, filled };
}

/** Tem o que o Nominatim precisa para localizar? */
export const canGeocode = (form: AddressForm): boolean =>
  [form.street, form.number, form.city, form.state].every((v) => v.trim() !== '');
