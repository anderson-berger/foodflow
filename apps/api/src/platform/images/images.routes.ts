// Pedido de envio de imagem (spec 007, I1).
import { IMAGE_MAX_BYTES, ImageUploadRequest } from '@foodflow/contracts';
import type { Hono } from 'hono';
import type { AppEnv } from '../http/context.js';
import { route } from '../http/route.js';
import { incomingKey } from './keys.js';

export const UPLOAD_EXPIRES_IN_SECONDS = 300;

export function registerImageRoutes(app: Hono<AppEnv>): void {
  route(
    app,
    { method: 'post', path: '/staff/images/uploads', permission: 'catalog.manage' },
    { body: ImageUploadRequest },
    async (c, { body }) => {
      const ticket = await c.get('imageStorage').signUpload({
        key: incomingKey(c.get('auth').tenantId, body.contentType),
        contentType: body.contentType,
        maxBytes: IMAGE_MAX_BYTES,
        expiresInSeconds: UPLOAD_EXPIRES_IN_SECONDS,
      });
      return c.json(ticket);
    },
  );
}
