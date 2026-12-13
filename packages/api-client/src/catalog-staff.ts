// /api/staff/catalog: esgotado (spec 004, seção 9.3).
import { AvailabilityResult, type SetAvailabilityInput } from '@foodflow/contracts';
import type { Request } from './http.js';

const base = '/staff/catalog';

export function catalogStaffApi(request: Request) {
  return {
    setAvailability: (input: SetAvailabilityInput) =>
      request(`${base}/availability`, AvailabilityResult, { method: 'PUT', body: input }),
  };
}
