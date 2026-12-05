// HTTP da aparência (spec 007, seção 8): contrato, permissão e chamada.
import { ConfirmImageInput, PutThemeInput } from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { AppEnv } from '../../platform/http/context.js';
import { route } from '../../platform/http/route.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  getAppearance,
  putImage,
  putTheme,
  removeImage,
  type ImageSlot,
} from './appearance.service.js';

const serviceContext = (c: Context<AppEnv>): ServiceContext => ({
  ...c.get('auth'),
  clock: c.get('clock'),
});

const SLOTS: ImageSlot[] = ['logo', 'cover'];

export function registerAppearanceRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'get', path: '/staff/appearance', permission: 'catalog.read' },
    {},
    async (c) => c.json(await getAppearance(serviceContext(c))),
  );

  route(
    app,
    { method: 'put', path: '/staff/appearance/theme', permission: 'catalog.manage' },
    { body: PutThemeInput },
    async (c, { body }) => c.json(await putTheme(serviceContext(c), body)),
  );

  for (const slot of SLOTS) {
    route(
      app,
      { method: 'put', path: `/staff/appearance/${slot}`, permission: 'catalog.manage' },
      { body: ConfirmImageInput },
      async (c, { body }) =>
        c.json(await putImage(serviceContext(c), c.get('imageStorage'), slot, body.key)),
    );

    route(
      app,
      { method: 'delete', path: `/staff/appearance/${slot}`, permission: 'catalog.manage' },
      {},
      async (c) => c.json(await removeImage(serviceContext(c), slot)),
    );
  }
}
