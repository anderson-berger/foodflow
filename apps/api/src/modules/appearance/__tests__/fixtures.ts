// Um tenant com um membro logado e um storage de disco. Só usa a API pública dos outros módulos.
import { mkdirSync, mkdtempSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Appearance, type Role } from '@foodflow/contracts';
import { addMembership, createTenant } from '../../../../test/factories.js';
import { fakeClock } from '../../../../test/http.js';
import { authApp, createLogin } from '../../../platform/auth/__tests__/helpers.js';
import { newId } from '../../../platform/ids.js';
import { DiskImageStorage } from '../../../platform/images/disk-storage.js';

/** As fixtures reais (ImageMagick) ficam com o armazenamento de imagens. */
export const fixture = (name: string): Uint8Array =>
  new Uint8Array(
    readFileSync(new URL(`../../../platform/images/__tests__/fixtures/${name}`, import.meta.url)),
  );

export function diskStorage(clock = fakeClock()) {
  const dir = mkdtempSync(join(tmpdir(), 'foodflow-img-'));
  const storage = new DiskImageStorage({ dir, secret: 'segredo-de-teste', clock });
  return {
    dir,
    clock,
    storage,
    /** Grava os bytes direto no disco, como se o envio tivesse acontecido. */
    put: (key: string, bytes: Uint8Array) => {
      const file = join(dir, key);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
    },
    exists: (key: string) => existsSync(join(dir, key)),
  };
}

export const incoming = (tenantId: string, ext: 'webp' | 'jpg' = 'webp') =>
  `t/${tenantId}/incoming/${newId()}.${ext}`;

/** O relógio do app e o do worker são o mesmo: o do ano 2000 (ver platform/outbox/__tests__). */
export async function appearanceSetup(clock: ReturnType<typeof fakeClock>, role: Role = 'owner') {
  const disk = diskStorage(clock);
  const app = authApp({ clock, imageStorage: disk.storage });
  const tenantId = (await createTenant()).id;
  const account = await createLogin();
  await addMembership(tenantId, account.id, role);
  const cookie = await app.signIn(account.email);
  const send = (method: 'GET' | 'PUT' | 'DELETE', path: string, body?: unknown) =>
    app.request(path, { method, cookie, ...(body === undefined ? {} : { body }) });
  /** Põe uma temporária do tenant no disco e devolve a chave. */
  const stage = (name: string, ownerTenantId = tenantId) => {
    const key = incoming(ownerTenantId);
    disk.put(key, fixture(name));
    return key;
  };
  return { ...disk, app, tenantId, cookie, send, stage };
}

export type AppearanceSetup = Awaited<ReturnType<typeof appearanceSetup>>;

export const parseAppearance = async (res: Response) => Appearance.parse(await res.json());
