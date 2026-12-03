// O que o checkout confere da unidade, lido no tx do pedido (spec 006, 9.1, passo 3).
import type { DeliveryMode, PaymentMethod } from '@foodflow/contracts';
import { openingState } from '@foodflow/opening-hours';
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { toShift } from './units.operation.mapper.js';
import * as operationRepo from './units.operation.repository.js';
import { unitsRepo } from './units.repository.js';

type Minutes = { min: number; max: number } | null;

export interface OrderingConditions {
  /** now() do banco, no tx. */
  now: Date;
  unit: { id: string; name: string; phone: string | null };
  /** D3 da 005: horário e sem pausa. */
  open: boolean;
  delivery: {
    mode: DeliveryMode;
    /** Só no fixed. */
    feeCents: number | null;
    minutes: Minutes;
  };
  /** Só os ativos. */
  neighborhoods: { id: string; name: string; feeCents: number }[];
  pickup: { enabled: boolean; minutes: Minutes };
  minOrderCents: number;
  payments: Record<PaymentMethod, boolean>;
  /** A chave já normalizada. */
  pix: { key: string; merchantName: string; merchantCity: string } | null;
  autoCancelMinutes: number | null;
}

const minutes = (min: number | null, max: number | null): Minutes =>
  min === null || max === null ? null : { min, max };

/**
 * Trava a unidade para o pedido (decisão 105): o advisory lock das gravações de funcionamento
 * e, depois, o for update na linha da unidade, nesta ordem. Sem a unidade, null.
 * O fuso é lido pelo chamador, antes de abrir a transação (tenantTimeZone, tabela global).
 */
export async function orderingConditions(
  tx: TenantTx,
  unitId: string,
  timeZone: string,
): Promise<OrderingConditions | null> {
  // Pausar só pega a linha; editar turnos e configurações só pega o advisory lock.
  // Nesta ordem, nenhum dos dois forma ciclo com o pedido.
  await operationRepo.lockUnitOperationRow(tx, unitId);
  const unit = await unitsRepo.findForUpdate(tx, unitId);
  if (!unit) return null;

  const now = await unitsRepo.dbNow(tx);
  const shifts = (await operationRepo.listShifts(tx, unitId)).map(toShift);
  const { open } = openingState(shifts, timeZone, now, unit.pausedUntil);
  const settings = await operationRepo.findSettings(tx, unitId);
  const base = { now, unit: { id: unit.id, name: unit.name, phone: unit.phone }, open };

  // Sem configuração, a unidade não vende.
  if (!settings) {
    return {
      ...base,
      delivery: { mode: 'off', feeCents: null, minutes: null },
      neighborhoods: [],
      pickup: { enabled: false, minutes: null },
      minOrderCents: 0,
      payments: { cash: false, pix: false, credit: false, debit: false, meal_voucher: false },
      pix: null,
      autoCancelMinutes: null,
    };
  }

  const mode = settings.deliveryMode as DeliveryMode;
  const { pixKey, pixMerchantName, pixMerchantCity } = settings;
  return {
    ...base,
    delivery: {
      mode,
      feeCents: mode === 'fixed' ? settings.deliveryFeeCents : null,
      minutes: minutes(settings.deliveryMinutesMin, settings.deliveryMinutesMax),
    },
    neighborhoods: (await operationRepo.listNeighborhoods(tx, unitId))
      .filter((n) => n.active)
      .map((n) => ({ id: n.id, name: n.name, feeCents: n.feeCents })),
    pickup: {
      enabled: settings.pickupEnabled,
      minutes: minutes(settings.pickupMinutesMin, settings.pickupMinutesMax),
    },
    minOrderCents: settings.minOrderCents,
    payments: {
      cash: settings.payCash,
      pix: settings.payPix,
      credit: settings.payCredit,
      debit: settings.payDebit,
      meal_voucher: settings.payMealVoucher,
    },
    pix:
      pixKey !== null && pixMerchantName !== null && pixMerchantCity !== null
        ? { key: pixKey, merchantName: pixMerchantName, merchantCity: pixMerchantCity }
        : null,
    autoCancelMinutes: settings.autoCancelMinutes,
  };
}
