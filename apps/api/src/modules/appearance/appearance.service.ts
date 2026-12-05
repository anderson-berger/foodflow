// Casos de uso da aparência: tema, logo e capa (spec 007, seções 6.2 e 8). Nada de HTTP aqui.
import type { Appearance, PublicAppearance, PutThemeInput } from '@foodflow/contracts';
import { withTenant, type TenantTx } from '../../platform/db/with-tenant.js';
import { AppError } from '../../platform/http/errors.js';
import type { ServiceContext } from '../../platform/http/service-context.js';
import {
  appendImageDiscarded,
  confirmUpload,
  type ImageStorage,
} from '../../platform/images/index.js';
import { toAppearance, toPublicAppearance } from './appearance.mapper.js';
import * as repo from './appearance.repository.js';

export type ImageSlot = 'logo' | 'cover';

const COLUMN = { logo: 'logoKey', cover: 'coverKey' } as const satisfies Record<
  ImageSlot,
  repo.ImageColumn
>;

export function getAppearance(ctx: ServiceContext): Promise<Appearance> {
  return withTenant(ctx, async (tx) => toAppearance(await repo.findAppearance(tx)));
}

/** Para o PublicStore: roda na transação do chamador. */
export async function findPublicAppearance(tx: TenantTx): Promise<PublicAppearance> {
  return toPublicAppearance(await repo.findAppearance(tx));
}

/** version 0 cria a linha; senão, precisa bater. */
export function putTheme(
  ctx: ServiceContext,
  { version, ...theme }: PutThemeInput,
): Promise<Appearance> {
  return withTenant(ctx, async (tx) => {
    const saved =
      version === 0
        ? await repo.insertAppearance(tx, theme)
        : await repo.updateTheme(tx, version, theme);
    if (!saved) throw new AppError('version_conflict');
    return toAppearance(saved);
  });
}

/** I7: copia fora da transação; depois grava a chave e o image.discarded da antiga. A última vence. */
export async function putImage(
  ctx: ServiceContext,
  storage: ImageStorage,
  slot: ImageSlot,
  key: string,
): Promise<Appearance> {
  const finalKey = await confirmUpload(storage, { tenantId: ctx.tenantId, key, kind: slot });
  const column = COLUMN[slot];
  return withTenant(ctx, async (tx) => {
    const old = (await repo.findAppearanceForUpdate(tx))?.[column] ?? null;
    const saved = await repo.upsertImageKey(tx, column, finalKey);
    if (old !== null) await discard(tx, ctx, old);
    return toAppearance(saved);
  });
}

/** Idempotente: sem linha ou sem imagem, nada muda e não há evento. */
export function removeImage(ctx: ServiceContext, slot: ImageSlot): Promise<Appearance> {
  const column = COLUMN[slot];
  return withTenant(ctx, async (tx) => {
    const current = await repo.findAppearanceForUpdate(tx);
    if (!current || current[column] === null) return toAppearance(current);
    const saved = await repo.clearImageKey(tx, column);
    await discard(tx, ctx, current[column]);
    return toAppearance(saved);
  });
}

const discard = (tx: TenantTx, ctx: ServiceContext, key: string) =>
  appendImageDiscarded(
    tx,
    { aggregateType: 'tenant_appearance', aggregateId: ctx.tenantId, key },
    ctx.clock,
  );
