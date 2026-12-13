// HTTP dos restaurantes da plataforma (spec 010, seção 7). Sob o platformContext.
import {
  PlatformTenantIdParams,
  PlatformTenantListQuery,
  UpdateTenantInput,
} from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import {
  createOwnerInvite,
  createTenant,
  enterSupport,
  getTenant,
  leaveSupport,
  leaveSupportFromAdmin,
  listTenants,
  reactivateTenant,
  suspendTenant,
  updateTenant,
  type CreateTenantRequest,
} from './platform-admin.service.js';

const operatorId = (c: Context<AppEnv>) => c.get('operator').accountId;
const envOf = (c: Context<AppEnv>) => c.get('config').env;

export function registerPlatformAdminRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: '/platform/tenants', platform: true },
    { query: PlatformTenantListQuery },
    async (c, { query }) => c.json(await listTenants(query, envOf(c), c.get('clock'))),
  );

  // O corpo é validado pelo serviço (CreateTenantInput), que separa o slug reservado.
  route(
    app,
    { method: 'post', path: '/platform/tenants', platform: true },
    { body: z.unknown() },
    async (c, { body }) => {
      const fields = typeof body === 'object' && body !== null ? body : {};
      const config = c.get('config');
      const { tenant, invite } = await createTenant(
        {
          ...(fields as CreateTenantRequest),
          operatorAccountId: operatorId(c),
          ownerPassword: undefined,
        },
        {
          clock: c.get('clock'),
          storeBaseDomain: config.storeBaseDomain,
          adminUrl: config.adminUrl,
          env: config.env,
        },
      );
      return c.json({ tenant, invite }, 201);
    },
  );

  route(
    app,
    { method: 'get', path: '/platform/tenants/:id', platform: true },
    { params: PlatformTenantIdParams },
    async (c, { params }) =>
      c.json(
        await getTenant(params.id, operatorId(c), {
          env: envOf(c),
          adminUrl: c.get('config').adminUrl,
          clock: c.get('clock'),
        }),
      ),
  );

  route(
    app,
    { method: 'patch', path: '/platform/tenants/:id', platform: true },
    { params: PlatformTenantIdParams, body: UpdateTenantInput },
    async (c, { params, body }) =>
      c.json(await updateTenant(operatorId(c), params.id, body, envOf(c), c.get('clock'))),
  );

  route(
    app,
    { method: 'post', path: '/platform/tenants/:id/invite', platform: true },
    { params: PlatformTenantIdParams },
    async (c, { params }) => {
      const link = await createOwnerInvite(operatorId(c), params.id, {
        clock: c.get('clock'),
        adminUrl: c.get('config').adminUrl,
      });
      return c.json(link, 201);
    },
  );

  route(
    app,
    { method: 'post', path: '/platform/tenants/:id/suspend', platform: true },
    { params: PlatformTenantIdParams },
    async (c, { params }) =>
      c.json(await suspendTenant(operatorId(c), params.id, envOf(c), c.get('clock'))),
  );

  route(
    app,
    { method: 'post', path: '/platform/tenants/:id/reactivate', platform: true },
    { params: PlatformTenantIdParams },
    async (c, { params }) =>
      c.json(await reactivateTenant(operatorId(c), params.id, envOf(c), c.get('clock'))),
  );

  route(
    app,
    { method: 'post', path: '/platform/tenants/:id/support', platform: true },
    { params: PlatformTenantIdParams },
    async (c, { params }) =>
      c.json(await enterSupport(operatorId(c), params.id, c.get('config').adminUrl)),
  );

  route(
    app,
    { method: 'delete', path: '/platform/tenants/:id/support', platform: true },
    { params: PlatformTenantIdParams },
    async (c, { params }) =>
      c.json(await leaveSupport(operatorId(c), params.id, c.get('config').adminUrl)),
  );

  // Pela faixa do admin. A permissão é só a porta; o serviço confere o papel `support`.
  route(
    app,
    { method: 'post', path: '/staff/support/leave', permission: 'units.read' },
    {},
    async (c) => {
      await leaveSupportFromAdmin(c.get('auth'));
      return c.json({ active: false });
    },
  );
}
