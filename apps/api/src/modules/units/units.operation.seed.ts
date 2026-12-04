// Seed do funcionamento da unidade (spec 005, seção 12).
import type { Shift } from '@foodflow/contracts';
import type { TenantTx } from '../../platform/db/with-tenant.js';
import { newId } from '../../platform/ids.js';
import { toSettingsValues } from './units.operation.mapper.js';
import * as repo from './units.operation.repository.js';

type SettingsSeed = Parameters<typeof toSettingsValues>[0];

export interface UnitOperationSeed {
  shifts: Shift[];
  settings: SettingsSeed;
  neighborhoods: { name: string; feeCents: number }[];
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

/** As duas linhas da seção 12, por slug do tenant. A ordem dos bairros é a de exibição. */
export const DEMO_OPERATION: Record<'forno-alto' | 'nonna-verde', UnitOperationSeed> = {
  'forno-alto': {
    // 24 horas (abre = fecha): a demonstração fica sempre aberta.
    shifts: EVERY_DAY.map((weekday) => ({ weekday, opensAt: 0, closesAt: 0 })),
    settings: {
      deliveryMode: 'neighborhoods',
      deliveryFeeCents: null,
      pickupEnabled: true,
      minOrderCents: 2000,
      deliveryMinutes: { min: 45, max: 70 },
      pickupMinutes: { min: 20, max: 30 },
      payments: { cash: true, pix: true, credit: true, debit: true, mealVoucher: true },
      // Chave aleatória de teste, a do exemplo do Banco Central.
      pix: {
        keyType: 'random',
        key: '123e4567-e12b-12d1-a456-426655440000',
        merchantName: 'Forno Alto',
        merchantCity: 'Sao Paulo',
      },
      autoCancelMinutes: null,
    },
    neighborhoods: [
      { name: 'Centro', feeCents: 300 },
      { name: 'Jardim', feeCents: 600 },
      { name: 'Vila Nova', feeCents: 900 },
    ],
  },
  'nonna-verde': {
    // Terça a domingo, 18:00–23:30.
    shifts: [2, 3, 4, 5, 6, 0].map((weekday) => ({ weekday, opensAt: 1080, closesAt: 1410 })),
    settings: {
      deliveryMode: 'fixed',
      deliveryFeeCents: 700,
      pickupEnabled: false,
      minOrderCents: 0,
      deliveryMinutes: { min: 40, max: 60 },
      pickupMinutes: null,
      payments: { cash: true, pix: false, credit: true, debit: true, mealVoucher: false },
      pix: null,
      autoCancelMinutes: null,
    },
    neighborhoods: [],
  },
};

/** Não faz nada se a unidade já tem unit_settings. Devolve se gravou. */
export async function seedUnitOperation(
  tx: TenantTx,
  unitId: string,
  seed: UnitOperationSeed,
): Promise<boolean> {
  if (await repo.findSettings(tx, unitId)) return false;
  await repo.replaceShifts(
    tx,
    unitId,
    seed.shifts.map((shift) => ({ id: newId(), ...shift })),
  );
  for (const [sort, neighborhood] of seed.neighborhoods.entries()) {
    await repo.insertNeighborhood(tx, { id: newId(), unitId, sort, ...neighborhood });
  }
  // As chaves do seed já estão normalizadas.
  await repo.insertSettings(
    tx,
    unitId,
    toSettingsValues(seed.settings, seed.settings.pix?.key ?? null),
  );
  return true;
}
