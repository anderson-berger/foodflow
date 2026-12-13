// HTTP de CEP e localização (spec 023, decisões 104 e 201).
import { CepParams, GeocodeInput, IbgeCitiesQuery } from '@foodflow/contracts';
import type { Hono } from 'hono';
import { clientIp, normalizeIp } from '../../platform/auth/client-ip.js';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import { listCities, locateAddress, lookupCep } from './geo.service.js';

export function registerGeoRoutes(app: Hono<AppEnv>): void {
  // Pública e sem tenant: o CEP é dado público, e o limite por IP protege os provedores.
  route(
    app,
    { method: 'get', path: '/public/cep/:cep', public: true },
    { params: CepParams },
    async (c, { params }) =>
      c.json(
        await lookupCep(
          { fetch: c.get('fetch'), clock: c.get('clock'), ip: normalizeIp(clientIp(c)) },
          params.cep,
        ),
      ),
  );

  // Só o admin chama (decisão 201): a loja (cliente) não usa o Nominatim.
  route(
    app,
    { method: 'get', path: '/staff/geo/locate', permission: 'units.update' },
    { query: GeocodeInput },
    async (c, { query }) =>
      c.json(await locateAddress({ fetch: c.get('fetch'), clock: c.get('clock') }, query)),
  );

  // Os municípios de uma UF, para o dono adicionar uma cidade (spec 032).
  route(
    app,
    { method: 'get', path: '/staff/geo/cities', permission: 'units.update' },
    { query: IbgeCitiesQuery },
    async (c, { query }) =>
      c.json(await listCities({ fetch: c.get('fetch'), clock: c.get('clock') }, query.state)),
  );
}
