// Evento image.discarded (decisão 121): o handler apaga o objeto antigo, de forma idempotente.
import { z } from 'zod';
import type { Clock } from '../clock.js';
import type { TenantTx } from '../db/with-tenant.js';
import { outbox } from '../outbox/append.js';
import type { OutboxHandler } from '../outbox/handlers.js';
import type { ImageStorage } from './image-storage.js';

export const IMAGE_DISCARDED = 'image.discarded';

const payloadSchema = z.object({ key: z.string().min(1) });

export const imageDiscarded =
  (storage: ImageStorage): OutboxHandler =>
  async (_tx, event) => {
    // Payload inválido lança: o worker segue a política de tentativas.
    const { key } = payloadSchema.parse(event.payload);
    // Defesa a mais: a chave tem de ser do tenant do evento. Lança, como no payload inválido.
    if (!key.startsWith(`t/${event.tenantId}/`)) {
      throw new Error('image.discarded com chave de outro tenant');
    }
    await storage.delete(key);
  };

/** Na mesma transação que troca ou remove a imagem. */
export function appendImageDiscarded(
  tx: TenantTx,
  event: { aggregateType: string; aggregateId: string; key: string },
  clock: Clock,
): Promise<void> {
  return outbox.append(
    tx,
    {
      type: IMAGE_DISCARDED,
      aggregateType: event.aggregateType,
      aggregateId: event.aggregateId,
      payload: { key: event.key },
    },
    clock,
  );
}
