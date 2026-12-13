// Linha do banco → contrato. Campo por campo: uma coluna nova não vaza na resposta.
import type { OpeningStatus, PublicStore, Unit } from '@foodflow/contracts';
import type { OpeningState } from '@foodflow/opening-hours';
import { toAddress } from './units.address.js';
import { toShift, toUnitSettings } from './units.operation.mapper.js';
import type { NeighborhoodRow, SettingsRow, ShiftRow } from './units.operation.repository.js';
import type { UnitRow } from './units.repository.js';

export function toOpeningStatus(state: OpeningState, timeZone: string): OpeningStatus {
  return {
    open: state.open,
    paused: state.paused,
    closesAt: state.closesAt?.toISOString() ?? null,
    opensAt: state.opensAt?.toISOString() ?? null,
    timeZone,
  };
}

/** O isOpen vem do estado calculado; a coluna is_open não é lida (decisão 93). */
export function toUnit(row: UnitRow, status: OpeningStatus): Unit {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    addressLine: row.addressLine,
    address: toAddress(row),
    isOpen: status.open,
    status,
    pausedUntil: row.pausedUntil?.toISOString() ?? null,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** O que a loja mostra a quem não fez login (D12). Os pagamentos são só booleanos: nada de Pix. */
export function toPublicUnit(
  row: UnitRow,
  status: OpeningStatus,
  operation: {
    shifts: ShiftRow[];
    neighborhoods: NeighborhoodRow[];
    settings: SettingsRow | undefined;
  },
): PublicStore['units'][number] {
  const settings = toUnitSettings(operation.settings);
  const mode = settings.deliveryMode;
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    addressLine: row.addressLine,
    city: row.city,
    state: row.state,
    isOpen: status.open,
    status,
    week: operation.shifts.map(toShift),
    delivery: {
      mode,
      feeCents: mode === 'fixed' ? settings.deliveryFeeCents : null,
      neighborhoods:
        mode === 'neighborhoods'
          ? operation.neighborhoods
              .filter((n) => n.active)
              .map((n) => ({ id: n.id, name: n.name, feeCents: n.feeCents }))
          : [],
      minutes: mode === 'off' ? null : settings.deliveryMinutes,
    },
    pickup: {
      enabled: settings.pickupEnabled,
      minutes: settings.pickupEnabled ? settings.pickupMinutes : null,
    },
    minOrderCents: settings.minOrderCents,
    payments: settings.payments,
  };
}
