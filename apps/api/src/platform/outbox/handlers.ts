// Registro type → handlers (spec 000, seção 11). A entrega é pelo menos uma vez: todo handler
// precisa ser idempotente. Efeitos no banco feitos pelo tx commitam junto com o 'processed'.
import { autoCancelDue } from '../../modules/orders/index.js';
import type { Clock } from '../clock.js';
import { imageDiscarded } from '../images/image-discarded.js';
import type { ImageStorage } from '../images/image-storage.js';
import type { TenantTx } from '../db/with-tenant.js';
import type { Logger } from '../log.js';
import type { OutboxEventRow } from './outbox.repo.js';

/** Dentro do handler, o banco só pelo `tx` (6.1). */
export type OutboxHandler = (tx: TenantTx, event: OutboxEventRow) => Promise<void>;

/** Um Map, para um type como 'constructor' não achar nada herdado de Object. */
export type HandlerRegistry = ReadonlyMap<string, readonly OutboxHandler[]>;

/** Só os identificadores: o payload pode ter dados que não vão para o log. */
const logEvent =
  (logger: Logger): OutboxHandler =>
  (_tx, { tenantId, type, aggregateId }) => {
    logger.info({ tenantId, type, aggregateId }, 'evento de domínio');
    return Promise.resolve();
  };

export function createHandlers(
  logger: Logger,
  clock: Clock,
  imageStorage: ImageStorage,
): HandlerRegistry {
  return new Map([
    ['unit.status_changed', [logEvent(logger)]],
    ['order.auto_cancel_due', [autoCancelDue(clock)]],
    ['image.discarded', [imageDiscarded(imageStorage)]],
  ]);
}
