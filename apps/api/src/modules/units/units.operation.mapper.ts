// Linha do banco → contrato, campo por campo (spec 005, seção 8).
import type {
  GeoPolygon,
  Neighborhood,
  PutUnitSettingsInput,
  Shift,
  UnitSettings,
} from '@foodflow/contracts';
import type {
  NeighborhoodRow,
  SettingsRow,
  SettingsValues,
  ShiftRow,
} from './units.operation.repository.js';

export const toShift = (row: ShiftRow): Shift => ({
  weekday: row.weekday,
  opensAt: row.opensAt,
  closesAt: row.closesAt,
});

export const toNeighborhood = (row: NeighborhoodRow): Neighborhood => ({
  id: row.id,
  name: row.name,
  feeCents: row.feeCents,
  sort: row.sort,
  active: row.active,
  kind: row.kind as Neighborhood['kind'],
  cityIbgeCode: row.cityIbgeCode,
  cityName: row.cityName,
  state: row.state,
  // O banco garante o formato (CHECK); a escrita passa pelo contrato.
  area: row.area as GeoPolygon | null,
  areaSource: row.areaSource as Neighborhood['areaSource'],
  ibgeCode: row.ibgeCode,
  version: row.version,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** Entrada → colunas. A chave Pix já vem normalizada (ou nula). */
export function toSettingsValues(
  input: Omit<PutUnitSettingsInput, 'version'>,
  pixKey: string | null,
): SettingsValues {
  const { pix, payments, deliveryMinutes, pickupMinutes } = input;
  return {
    deliveryMode: input.deliveryMode,
    deliveryFeeCents: input.deliveryFeeCents,
    pickupEnabled: input.pickupEnabled,
    minOrderCents: input.minOrderCents,
    deliveryMinutesMin: deliveryMinutes?.min ?? null,
    deliveryMinutesMax: deliveryMinutes?.max ?? null,
    pickupMinutesMin: pickupMinutes?.min ?? null,
    pickupMinutesMax: pickupMinutes?.max ?? null,
    payCash: payments.cash,
    payPix: payments.pix,
    payCredit: payments.credit,
    payDebit: payments.debit,
    payMealVoucher: payments.mealVoucher,
    pixKeyType: pix?.keyType ?? null,
    pixKey: pix ? pixKey : null,
    pixMerchantName: pix?.merchantName ?? null,
    pixMerchantCity: pix?.merchantCity ?? null,
    autoCancelMinutes: input.autoCancelMinutes,
  };
}

const minutes = (min: number | null, max: number | null) =>
  min === null || max === null ? null : { min, max };

/** Sem linha: entrega e retirada desligadas, nenhum pagamento, version 0 e sem datas. */
export function toUnitSettings(row: SettingsRow | undefined): UnitSettings {
  if (!row) {
    return {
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
  }
  const { pixKeyType, pixKey, pixMerchantName, pixMerchantCity } = row;
  return {
    deliveryMode: row.deliveryMode as UnitSettings['deliveryMode'],
    deliveryFeeCents: row.deliveryFeeCents,
    pickupEnabled: row.pickupEnabled,
    minOrderCents: row.minOrderCents,
    deliveryMinutes: minutes(row.deliveryMinutesMin, row.deliveryMinutesMax),
    pickupMinutes: minutes(row.pickupMinutesMin, row.pickupMinutesMax),
    payments: {
      cash: row.payCash,
      pix: row.payPix,
      credit: row.payCredit,
      debit: row.payDebit,
      mealVoucher: row.payMealVoucher,
    },
    pix:
      pixKeyType !== null && pixKey !== null && pixMerchantName !== null && pixMerchantCity !== null
        ? {
            keyType: pixKeyType as NonNullable<UnitSettings['pix']>['keyType'],
            key: pixKey,
            merchantName: pixMerchantName,
            merchantCity: pixMerchantCity,
          }
        : null,
    autoCancelMinutes: row.autoCancelMinutes,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
