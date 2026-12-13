// Entrega, retirada, mínimo, tempos, pagamento e Pix no formulário (spec 005, D6 a D11 e seção 10).
import type {
  DeliveryMode,
  GeoPolygon,
  Neighborhood,
  PixKeyType,
  PutUnitSettingsInput,
  UnitSettings,
} from '@foodflow/contracts';
import { formatReais, parseReais } from '../menu/money';

export interface SettingsForm {
  deliveryMode: DeliveryMode;
  deliveryFee: string; // "5,00"
  pickupEnabled: boolean;
  minOrder: string;
  deliveryMin: string;
  deliveryMax: string;
  pickupMin: string;
  pickupMax: string;
  payments: UnitSettings['payments'];
  pix: { keyType: PixKeyType; key: string; merchantName: string; merchantCity: string };
  autoCancelMinutes: number | null;
}

/** O que a API devolve para uma unidade sem linha de configurações. */
export const NO_SETTINGS: UnitSettings = {
  deliveryMode: 'off',
  deliveryFeeCents: null,
  pickupEnabled: false,
  minOrderCents: 0,
  deliveryMinutes: null,
  pickupMinutes: null,
  payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
  pix: null,
  autoCancelMinutes: null,
  version: 0,
  createdAt: null,
  updatedAt: null,
};

export const PIX_KEY_TYPES: { value: PixKeyType; label: string }[] = [
  { value: 'cpf', label: 'CPF' },
  { value: 'cnpj', label: 'CNPJ' },
  { value: 'email', label: 'E-mail' },
  { value: 'phone', label: 'Telefone' },
  { value: 'random', label: 'Chave aleatória' },
];

export const AUTO_CANCEL_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Desligado' },
  ...[5, 10, 15, 20, 30, 45, 60].map((value) => ({ value, label: `${value} min` })),
];

export const PAYMENT_LABELS = [
  { key: 'cash', label: 'Dinheiro' },
  { key: 'pix', label: 'Pix' },
  { key: 'credit', label: 'Cartão de crédito' },
  { key: 'debit', label: 'Cartão de débito' },
  { key: 'mealVoucher', label: 'Vale-refeição' },
] as const;

export function toSettingsForm(settings: UnitSettings): SettingsForm {
  return {
    deliveryMode: settings.deliveryMode,
    deliveryFee: settings.deliveryFeeCents === null ? '' : formatReais(settings.deliveryFeeCents),
    pickupEnabled: settings.pickupEnabled,
    minOrder: formatReais(settings.minOrderCents),
    deliveryMin: String(settings.deliveryMinutes?.min ?? ''),
    deliveryMax: String(settings.deliveryMinutes?.max ?? ''),
    pickupMin: String(settings.pickupMinutes?.min ?? ''),
    pickupMax: String(settings.pickupMinutes?.max ?? ''),
    payments: { ...settings.payments },
    pix: {
      keyType: settings.pix?.keyType ?? 'cpf',
      key: settings.pix?.key ?? '',
      merchantName: settings.pix?.merchantName ?? '',
      merchantCity: settings.pix?.merchantCity ?? '',
    },
    autoCancelMinutes: settings.autoCancelMinutes,
  };
}

/** 1 a 300, sem sinal nem decimais. */
function parseMinutes(text: string): number | null {
  if (!/^\d{1,3}$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= 1 && value <= 300 ? value : null;
}

function parseMinutesPair(min: string, max: string): { min: number; max: number } | null {
  const pair = { min: parseMinutes(min), max: parseMinutes(max) };
  return pair.min !== null && pair.max !== null && pair.min <= pair.max
    ? { min: pair.min, max: pair.max }
    : null;
}

const MAX_FEE_CENTS = 100_000;

/** A primeira mensagem de erro, ou null se o formulário pode ir para a API. */
export function settingsFormError(form: SettingsForm, activeNeighborhoods: number): string | null {
  if (form.deliveryMode === 'neighborhoods' && activeNeighborhoods === 0) {
    return 'Cadastre um bairro antes';
  }
  if (form.deliveryMode === 'off' && !form.pickupEnabled) return 'Ligue a entrega ou a retirada';
  if (form.deliveryMode === 'fixed') {
    const fee = parseReais(form.deliveryFee);
    if (fee === null || fee > MAX_FEE_CENTS) return 'Taxa de entrega inválida';
  }
  const minOrder = parseReais(form.minOrder);
  if (minOrder === null) return 'Pedido mínimo inválido';
  if (form.deliveryMode !== 'off' && !parseMinutesPair(form.deliveryMin, form.deliveryMax)) {
    return 'Tempo de entrega inválido';
  }
  if (form.pickupEnabled && !parseMinutesPair(form.pickupMin, form.pickupMax)) {
    return 'Tempo de retirada inválido';
  }
  if (!Object.values(form.payments).some(Boolean)) {
    return 'Ligue pelo menos uma forma de pagamento';
  }
  const { key, merchantName, merchantCity } = form.pix;
  if (form.payments.pix && [key, merchantName, merchantCity].some((text) => !text.trim())) {
    return 'Preencha a chave Pix';
  }
  return null;
}

/** Só vale depois do `settingsFormError`. O que o modo desligado não usa vai como null. */
export function toPutSettings(form: SettingsForm, version: number): PutUnitSettingsInput {
  return {
    version,
    deliveryMode: form.deliveryMode,
    deliveryFeeCents: form.deliveryMode === 'fixed' ? parseReais(form.deliveryFee) : null,
    pickupEnabled: form.pickupEnabled,
    minOrderCents: parseReais(form.minOrder) ?? 0,
    deliveryMinutes:
      form.deliveryMode === 'off' ? null : parseMinutesPair(form.deliveryMin, form.deliveryMax),
    pickupMinutes: form.pickupEnabled ? parseMinutesPair(form.pickupMin, form.pickupMax) : null,
    payments: { ...form.payments },
    pix: form.payments.pix
      ? {
          keyType: form.pix.keyType,
          key: form.pix.key.trim(),
          merchantName: form.pix.merchantName.trim(),
          merchantCity: form.pix.merchantCity.trim(),
        }
      : null,
    autoCancelMinutes: form.autoCancelMinutes,
  };
}

// ── Bairros ────────────────────────────────────────────────────────

export interface NeighborhoodForm {
  name: string;
  fee: string;
  active: boolean;
  /** O contorno no mapa (spec 028); null: o bairro só vale pela lista. */
  area: GeoPolygon | null;
  /** O bairro oficial do IBGE que deu o contorno (spec 031); null: desenhado ou sem contorno. */
  ibgeCode: string | null;
}

export const toNeighborhoodForm = (row: Neighborhood): NeighborhoodForm => ({
  name: row.name,
  fee: formatReais(row.feeCents),
  active: row.active,
  area: row.area,
  ibgeCode: row.ibgeCode,
});

/** Nome e taxa para a API, ou a mensagem de erro. */
export function neighborhoodError(form: Pick<NeighborhoodForm, 'name' | 'fee'>): string | null {
  if (form.name.trim().length === 0 || form.name.trim().length > 60) {
    return 'O nome do bairro vai de 1 a 60 caracteres';
  }
  const fee = parseReais(form.fee);
  return fee === null || fee > MAX_FEE_CENTS ? 'Taxa do bairro inválida' : null;
}

/** Os ids na ordem nova, com o bairro de `index` trocado com o vizinho; null na ponta. */
export function movedIds(
  rows: readonly Neighborhood[],
  index: number,
  by: -1 | 1,
): string[] | null {
  const target = index + by;
  if (target < 0 || target >= rows.length) return null;
  const ids = rows.map((row) => row.id);
  [ids[index], ids[target]] = [ids[target]!, ids[index]!];
  return ids;
}
