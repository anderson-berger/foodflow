// Eventos do módulo (spec 000, 10.5).
import type { OutboxEvent } from '../../platform/outbox/append.js';

export interface UnitStatusChanged extends OutboxEvent {
  type: 'unit.status_changed';
  aggregateType: 'unit';
  payload: { unitId: string; isOpen: boolean; changedBy: string | null };
}

export function unitStatusChanged(
  unit: { id: string; isOpen: boolean },
  changedBy: string | null,
): UnitStatusChanged {
  return {
    type: 'unit.status_changed',
    aggregateType: 'unit',
    aggregateId: unit.id,
    payload: { unitId: unit.id, isOpen: unit.isOpen, changedBy },
  };
}
