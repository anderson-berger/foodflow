// D1 a D7 (spec 007, I1, V3): pedido de envio, rotas de dev e injeção.
import { ROLES, ROLE_PERMISSIONS } from '@foodflow/contracts';
import { describe, expect, it, vi } from 'vitest';
import { createTenant } from '../../../../test/factories.js';
import { createTestApp } from '../../../../test/http.js';
import { signInMember } from '../../../modules/units/__tests__/fixtures.js';
import { authApp } from '../../auth/__tests__/helpers.js';
import { confirmUpload } from '../confirm-upload.js';
import { S3ImageStorage } from '../s3-storage.js';
import { diskStorage, fixture } from './helpers.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

async function setup(role: Parameters<typeof signInMember>[2] = 'owner') {
  const disk = diskStorage();
  const app = authApp({ clock: disk.clock, imageStorage: disk.storage });
  const tenantId = (await createTenant()).id;
  const cookie = await signInMember(app, tenantId, role);
  return { ...disk, app, tenantId, cookie };
}

type Setup = Awaited<ReturnType<typeof setup>>;

const requestTicket = (s: Setup, contentType: string) =>
  s.app.request('/staff/images/uploads', {
    method: 'POST',
    cookie: s.cookie,
    body: { contentType },
  });

async function ticketOf(s: Setup, contentType = 'image/webp') {
  const res = await requestTicket(s, contentType);
  expect(res.status).toBe(200);
  return (await res.json()) as { key: string; url: string; fields: Record<string, string> };
}

function formOf(fields: Record<string, string>, file: Uint8Array, type: string): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append('file', new File([file], 'x', { type }));
  return form;
}

const upload = (s: Setup, form: FormData) =>
  s.app.app.request('/api/dev/uploads', { method: 'POST', body: form });

describe('D1 (I1). pedido de envio', () => {
  it('image/png: 400', async () => {
    const s = await setup();
    expect((await requestTicket(s, 'image/png')).status).toBe(400);
  });

  it('image/webp: 200 com a chave temporária, a URL de dev e os quatro campos', async () => {
    const s = await setup();
    const ticket = await ticketOf(s);
    expect(ticket.key).toMatch(new RegExp(`^t/${s.tenantId}/incoming/[0-9a-f-]{36}\\.webp$`));
    expect(ticket.url).toBe('/api/dev/uploads');
    expect(Object.keys(ticket.fields).sort()).toEqual(
      ['Content-Type', 'expires', 'key', 'signature'].sort(),
    );
  });
});

describe('D2. permissão', () => {
  it.each(ROLES.filter((role) => !ROLE_PERMISSIONS[role].includes('catalog.manage')))(
    '%s: 403',
    async (role) => {
      const s = await setup(role);
      expect((await requestTicket(s, 'image/webp')).status).toBe(403);
    },
  );
});

describe('D3 (V3). tamanho', () => {
  it.each([[1_048_577], [0]])('%i bytes: 400 e nada no disco', async (size) => {
    const s = await setup();
    const ticket = await ticketOf(s);
    const res = await upload(s, formOf(ticket.fields, new Uint8Array(size), 'image/webp'));
    expect(res.status).toBe(400);
    expect(s.exists(ticket.key)).toBe(false);
  });
});

describe('D4. envio recusado', () => {
  it('assinatura trocada: 403 e nada no disco', async () => {
    const s = await setup();
    const ticket = await ticketOf(s);
    const fields = { ...ticket.fields, signature: '0'.repeat(64) };
    const res = await upload(s, formOf(fields, fixture('logo-512.webp'), 'image/webp'));
    expect(res.status).toBe(403);
    expect(s.exists(ticket.key)).toBe(false);
  });

  it('assinatura de outro tamanho: 403', async () => {
    const s = await setup();
    const ticket = await ticketOf(s);
    const fields = { ...ticket.fields, signature: 'abc' };
    const res = await upload(s, formOf(fields, fixture('logo-512.webp'), 'image/webp'));
    expect(res.status).toBe(403);
  });

  it('campo faltando: 403', async () => {
    const s = await setup();
    const ticket = await ticketOf(s);
    const fields = { ...ticket.fields };
    delete fields.expires;
    const res = await upload(s, formOf(fields, fixture('logo-512.webp'), 'image/webp'));
    expect(res.status).toBe(403);
    expect(s.exists(ticket.key)).toBe(false);
  });

  it('ticket vencido (301 s): 403 e nada no disco', async () => {
    const s = await setup();
    const ticket = await ticketOf(s);
    s.clock.current = new Date(s.clock.current.getTime() + 301_000);
    const res = await upload(s, formOf(ticket.fields, fixture('logo-512.webp'), 'image/webp'));
    expect(res.status).toBe(403);
    expect(s.exists(ticket.key)).toBe(false);
  });

  it('file.type diferente do assinado: 403 e nada no disco', async () => {
    const s = await setup();
    const ticket = await ticketOf(s);
    const res = await upload(s, formOf(ticket.fields, fixture('logo-512.webp'), 'image/jpeg'));
    expect(res.status).toBe(403);
    expect(s.exists(ticket.key)).toBe(false);
  });

  it('o envio dentro da validade grava o arquivo (204)', async () => {
    const s = await setup();
    const ticket = await ticketOf(s);
    s.clock.current = new Date(s.clock.current.getTime() + 299_000);
    const res = await upload(s, formOf(ticket.fields, fixture('logo-512.webp'), 'image/webp'));
    expect(res.status).toBe(204);
    expect(s.read(ticket.key)).toEqual(fixture('logo-512.webp'));
  });
});

describe('D5. do envio à leitura', () => {
  it('204, confirmUpload e GET /api/dev/img/<final>: os mesmos bytes e o cache eterno', async () => {
    const s = await setup();
    const ticket = await ticketOf(s);
    const bytes = fixture('logo-512.webp');
    expect((await upload(s, formOf(ticket.fields, bytes, 'image/webp'))).status).toBe(204);
    const final = await confirmUpload(s.storage, {
      tenantId: s.tenantId,
      key: ticket.key,
      kind: 'logo',
    });

    const res = await s.app.app.request(`/api/dev/img/${final}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
  });

  it('JPEG sai com image/jpeg', async () => {
    const s = await setup();
    const key = `t/${s.tenantId}/cover/${'a'.repeat(8)}-aaaa-aaaa-aaaa-${'b'.repeat(12)}.jpg`;
    s.put(key, fixture('cover-1600.jpg'));
    const res = await s.app.app.request(`/api/dev/img/${key}`);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
  });
});

describe('D6. o que o GET não serve', () => {
  it('temporária, .. e chave que não existe: 404', async () => {
    const s = await setup();
    const ticket = await ticketOf(s);
    await upload(s, formOf(ticket.fields, fixture('logo-512.webp'), 'image/webp'));
    expect(s.exists(ticket.key)).toBe(true);
    const missing = `t/${s.tenantId}/logo/${'c'.repeat(8)}-cccc-cccc-cccc-${'d'.repeat(12)}.webp`;
    for (const path of [
      ticket.key,
      `t/${s.tenantId}/logo/../incoming/x.webp`,
      `t/${s.tenantId}/logo/%2e%2e/incoming/x.webp`,
      '../etc/passwd',
      missing,
      '',
      '%zz',
    ]) {
      expect((await s.app.app.request(`/api/dev/img/${path}`)).status).toBe(404);
    }
  });
});

describe('D7. no Lambda não há rotas de dev', () => {
  it('app com S3ImageStorage: /dev/ responde 404', async () => {
    const send = vi.fn(() => Promise.resolve({}));
    const imageStorage = new S3ImageStorage({ bucket: 'b', client: { send } as never });
    const { app } = createTestApp({ imageStorage });
    const form = formOf({}, new Uint8Array(1), 'image/webp');
    expect((await app.request('/api/dev/uploads', { method: 'POST', body: form })).status).toBe(
      404,
    );
    const key = `t/${'a'.repeat(8)}-aaaa-aaaa-aaaa-${'b'.repeat(12)}/logo/x.webp`;
    expect((await app.request(`/api/dev/img/${key}`)).status).toBe(404);
    expect(send).not.toHaveBeenCalled();
  });
});
