// Linha do banco → contrato. Campo por campo: uma coluna nova não vaza na resposta.
import type { Unit } from '@foodflow/contracts';
import type { UnitRow } from './units.repository.js';

export function toUnit(row: UnitRow): Unit {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    addressLine: row.addressLine,
    isOpen: row.isOpen,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
