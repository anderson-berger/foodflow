// /api/staff/units (spec 000, 10.3).
import { Unit, type CreateUnitInput, type UpdateUnitInput } from '@foodflow/contracts';
import { z } from 'zod';
import type { Request } from './http.js';

const UnitList = z.object({ items: z.array(Unit) });

const unitPath = (unitId: string) => `/staff/units/${encodeURIComponent(unitId)}`;

/** Na criação, phone e addressLine podem ser omitidos: a API os grava como null. */
export type NewUnit = Pick<CreateUnitInput, 'name'> &
  Partial<Pick<CreateUnitInput, 'phone' | 'addressLine'>>;

export function unitsApi(request: Request) {
  return {
    listUnits: async () => (await request('/staff/units', UnitList)).items,

    createUnit: (input: NewUnit) => request('/staff/units', Unit, { method: 'POST', body: input }),

    getUnit: (unitId: string) => request(unitPath(unitId), Unit),

    updateUnit: (unitId: string, input: UpdateUnitInput) =>
      request(unitPath(unitId), Unit, { method: 'PATCH', body: input }),

    openUnit: (unitId: string) => request(`${unitPath(unitId)}/open`, Unit, { method: 'POST' }),

    closeUnit: (unitId: string) => request(`${unitPath(unitId)}/close`, Unit, { method: 'POST' }),
  };
}
