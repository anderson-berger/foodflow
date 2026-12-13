// O bairro pelo ponto do endereço, para o checkout (spec 030, decisão 209).
// A resposta nunca traz o ponto nem o contorno.
import { GeoPolygon, type DeliveryAreaQuery, type DeliveryAreaResult } from '@foodflow/contracts';
import { throttle } from '../../platform/auth/throttle.js';
import type { Clock } from '../../platform/clock.js';
import { withTenant } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import { resolvePublicTenant } from '../../platform/http/public-tenant.js';
import { locateAddress } from '../geo/index.js';
import { pointInPolygon } from './units.area.js';
import * as operationRepo from './units.operation.repository.js';
import { unitsRepo } from './units.repository.js';

/** O mesmo teto por IP do CEP (decisão 104). */
const DELIVERY_AREA_IP = { limit: 60, windowSeconds: 60 * 60 } as const;

interface Deps {
  host: string;
  ip: string;
  clock: Clock;
  fetch: typeof fetch;
}

export async function findDeliveryArea(
  deps: Deps,
  query: DeliveryAreaQuery,
): Promise<DeliveryAreaResult> {
  const now = deps.clock.now();
  await throttle.reserveCharges([{ key: `delivery_area_ip:${deps.ip}`, ...DELIVERY_AREA_IP }], now);

  const { tenantId } = await resolvePublicTenant(deps.host);
  const areas = await withTenant({ tenantId, accountId: null }, async (tx) => {
    if (!(await unitsRepo.findById(tx, query.unitId))) throw new AppError('not_found');
    return operationRepo.listActiveAreas(tx, query.unitId);
  });

  const polygons = areas.flatMap((row) => {
    const parsed = GeoPolygon.safeParse(row.area);
    return parsed.success ? [{ id: row.id, polygon: parsed.data }] : [];
  });
  // Sem contorno, não gasta a cota do Nominatim.
  if (polygons.length === 0) return { unknown: true };

  let location;
  try {
    ({ location } = await locateAddress(
      { fetch: deps.fetch, clock: deps.clock },
      { street: query.street, number: query.number, city: query.city, state: query.state },
    ));
  } catch (error) {
    // Cota global estourada ou Nominatim fora do ar: o checkout não pode travar.
    if (
      error instanceof AppError &&
      (error.code === 'too_many_attempts' || error.code === 'geocode_unavailable')
    ) {
      return { unknown: true };
    }
    throw error;
  }
  if (!location) return { unknown: true };

  const hit = polygons.find((p) => pointInPolygon(location, p.polygon));
  return hit ? { match: hit.id } : { outside: true };
}
