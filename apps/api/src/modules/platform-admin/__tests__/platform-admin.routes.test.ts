// Restaurantes da plataforma pela API (spec 010: R1 a R11, P2 a P6 e P9).
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { testConfig } from '../../../../test/http.js';
import {
  authApp,
  createLogin,
  errorCode,
  PASSWORD,
  randomIp,
} from '../../../platform/auth/__tests__/helpers.js';
import { auditRepo } from '../../../platform/auth/audit.repo.js';
import { operatorsRepo } from '../../../platform/auth/operators.repo.js';
import { accountsRepo } from '../../../platform/db/global-repos/accounts.repo.js';
import { getDb } from '../../../platform/db/kysely.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';

const PLATFORM_ORIGIN = 'http://127.0.0.1:9100';
const ADMIN_URL = 'http://localhost:9000';

// Copiado do platform-access.test.ts: helper de teste não se importa de outro arquivo de teste.
function platformApp() {
  const config = testConfig();
  const harness = authApp({
    config: { allowedOrigins: { ...config.allowedOrigins, [PLATFORM_ORIGIN]: 'platform' } },
  });
  async function operatorSession() {
    const account = await createLogin();
    await operatorsRepo.add(account.id);
    const res = await harness.login(account.email, PASSWORD, {
      headers: { origin: PLATFORM_ORIGIN },
      ip: randomIp(),
    });
    if (res.status !== 200) throw new Error(`login platform falhou: ${res.status}`);
    return { account, cookie: res.headers.get('set-cookie')!.split(';')[0]! };
  }
  return { ...harness, operatorSession };
}

const suffix = () => newId().slice(-12);

function newBody(overrides: Record<string, unknown> = {}) {
  const s = suffix();
  return {
    name: 'Pizzaria Teste',
    slug: `pt-${s}`,
    plan: null,
    storeModel: 'standard',
    notes: null,
    ownerName: 'Dona Teste',
    ownerEmail: `dono-${s}@foodflow.test`,
    ...overrides,
  };
}

interface Created {
  tenant: {
    id: string;
    slug: string;
    storeUrl: string;
    status: string;
    createdAt: string;
    situation: Record<string, unknown>;
  };
  invite: { url: string; purpose: string; expiresAt: string } | null;
}

async function setup() {
  const harness = platformApp();
  const { account, cookie } = await harness.operatorSession();
  const post = (path: string, body?: unknown) =>
    harness.request(path, { method: 'POST', cookie, ...(body === undefined ? {} : { body }) });
  const create = async (overrides: Record<string, unknown> = {}) => {
    const body = newBody(overrides);
    const res = await post('/platform/tenants', body);
    expect(res.status).toBe(201);
    return { body, created: (await res.json()) as Created };
  };
  return { ...harness, operator: account, cookie, post, create };
}

const sha256 = (token: string) => createHash('sha256').update(token).digest();
const tokenOf = (url: string) => new URL(url).searchParams.get('token')!;

async function openInvites(accountId: string) {
  return getDb()
    .selectFrom('accountInvites')
    .selectAll()
    .where('accountId', '=', accountId)
    .where('usedAt', 'is', null)
    .execute();
}

const auditOf = (tenantId: string) =>
  getDb().selectFrom('platformAudit').selectAll().where('tenantId', '=', tenantId).execute();

afterEach(() => vi.restoreAllMocks());

describe('POST /platform/tenants', () => {
  it('R1: slug reservado, slug em uso e criação nova', async () => {
    const t = await setup();

    const reserved = await t.post('/platform/tenants', newBody({ slug: 'admin' }));
    expect(reserved.status).toBe(422);
    const reservedBody = (await reserved.json()) as {
      error: { code: string; details: { path: string }[] };
    };
    expect(reservedBody.error.code).toBe('slug_reserved');
    expect(reservedBody.error.details[0]!.path).toBe('slug');

    const painel = await t.post('/platform/tenants', newBody({ slug: 'painel' }));
    expect(painel.status).toBe(422);
    expect(((await painel.json()) as { error: { code: string } }).error.code).toBe('slug_reserved');

    const { body, created } = await t.create();
    expect(created.invite).toMatchObject({ purpose: 'first_access' });
    expect(created.invite!.url.startsWith(`${ADMIN_URL}/definir-senha?token=`)).toBe(true);
    expect(created.tenant.storeUrl).toBe(`http://${body.slug}.loja.localhost`);
    expect(created.tenant.situation).toMatchObject({
      ordersThisMonth: 0,
      lastOrderAt: null,
      ownerAccess: 'pending',
    });

    const taken = await t.post('/platform/tenants', newBody({ slug: body.slug }));
    expect(taken.status).toBe(409);
    await expect(errorCode(taken)).resolves.toBe('slug_taken');
  });

  it('a unidade nasce com o restaurante e não vaza na resposta (spec 014)', async () => {
    const t = await setup();
    const { body, created } = await t.create({ name: 'Pizzaria Uma Loja' });
    expect(Object.keys(created).sort()).toEqual(['invite', 'tenant']);

    const unitsOf = (tenantId: string) =>
      withTenant({ tenantId, accountId: null }, async (tx) => ({
        units: await tx.selectFrom('units').selectAll().execute(),
        settings: await tx.selectFrom('unitSettings').selectAll().execute(),
      }));
    const first = await unitsOf(created.tenant.id);
    expect(first.units).toHaveLength(1);
    expect(first.units[0]).toMatchObject({
      name: 'Pizzaria Uma Loja',
      phone: null,
      addressLine: null,
    });
    expect(first.settings).toHaveLength(0);

    const taken = await t.post('/platform/tenants', newBody({ slug: body.slug }));
    expect(taken.status).toBe(409);
    await expect(errorCode(taken)).resolves.toBe('slug_taken');
    expect((await unitsOf(created.tenant.id)).units).toHaveLength(1);
  });

  it('R2: grava tenant, domínio, conta sem senha, membership, convite e auditoria sem o token', async () => {
    const t = await setup();
    const { body, created } = await t.create({ plan: 'basico', storeModel: 'custom' });
    const tenantId = created.tenant.id;

    const tenant = await getDb()
      .selectFrom('tenants')
      .selectAll()
      .where('id', '=', tenantId)
      .executeTakeFirstOrThrow();
    expect(tenant).toMatchObject({ plan: 'basico', storeModel: 'custom', status: 'active' });
    const domain = await getDb()
      .selectFrom('tenantDomains')
      .selectAll()
      .where('tenantId', '=', tenantId)
      .execute();
    expect(domain).toMatchObject([{ host: `${body.slug}.loja.localhost`, kind: 'platform' }]);

    const account = await accountsRepo.findByEmail(body.ownerEmail);
    expect(account).toMatchObject({ name: body.ownerName, passwordHash: null });
    const memberships = await withTenant({ tenantId, accountId: null }, (tx) =>
      tx.selectFrom('tenantMemberships').select(['accountId', 'role']).execute(),
    );
    expect(memberships).toEqual([{ accountId: account!.id, role: 'owner' }]);

    const invites = await openInvites(account!.id);
    expect(invites).toHaveLength(1);
    expect(invites[0]!.tokenHash.equals(sha256(tokenOf(created.invite!.url)))).toBe(true);
    expect(invites[0]!.purpose).toBe('first_access');

    const audit = await auditOf(tenantId);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: 'tenant.create', operatorAccountId: t.operator.id });
    expect(audit[0]!.details).toEqual({
      slug: body.slug,
      name: body.name,
      plan: 'basico',
      storeModel: 'custom',
      ownerEmail: body.ownerEmail,
    });
    expect(JSON.stringify(audit[0]!.details)).not.toContain(tokenOf(created.invite!.url));
  });

  it('R3: falha no meio da transação não grava nada', async () => {
    const t = await setup();
    const body = newBody();
    vi.spyOn(auditRepo, 'append').mockRejectedValueOnce(new Error('falha forçada'));

    const res = await t.post('/platform/tenants', body);
    expect(res.status).toBe(500);

    const tenants = await getDb()
      .selectFrom('tenants')
      .select('id')
      .where('slug', '=', body.slug)
      .execute();
    expect(tenants).toEqual([]);
    const domains = await getDb()
      .selectFrom('tenantDomains')
      .select('host')
      .where('host', '=', `${body.slug}.loja.localhost`)
      .execute();
    expect(domains).toEqual([]);
    expect(await accountsRepo.findByEmail(body.ownerEmail)).toBeUndefined();
    const invites = await sql`select 1 from account_invites i join accounts a on a.id = i.account_id
      where a.email = ${body.ownerEmail}`.execute(getDb());
    expect(invites.rows).toEqual([]);
  });

  it('R4: dono com senha tem a conta reaproveitada, sem convite e com a senha intacta', async () => {
    const t = await setup();
    const owner = await createLogin();
    const before = await accountsRepo.findByEmail(owner.email);

    const { created } = await t.create({ ownerEmail: owner.email, ownerName: 'Outro Nome' });

    expect(created.invite).toBeNull();
    const after = await accountsRepo.findByEmail(owner.email);
    expect(after).toEqual(before);
    expect(await openInvites(owner.id)).toEqual([]);
    const memberships = await withTenant({ tenantId: created.tenant.id, accountId: null }, (tx) =>
      tx.selectFrom('tenantMemberships').select(['accountId', 'role']).execute(),
    );
    expect(memberships).toEqual([{ accountId: owner.id, role: 'owner' }]);
  });

  it('R5: dono sem senha e com convite aberto recebe convite novo e invalida o anterior', async () => {
    const t = await setup();
    const first = await t.create();
    const ownerEmail = first.body.ownerEmail;

    const second = await t.create({ ownerEmail });

    expect(second.created.invite).not.toBeNull();
    expect(tokenOf(second.created.invite!.url)).not.toBe(tokenOf(first.created.invite!.url));
    const account = await accountsRepo.findByEmail(ownerEmail);
    const open = await openInvites(account!.id);
    expect(open).toHaveLength(1);
    expect(open[0]!.tokenHash.equals(sha256(tokenOf(second.created.invite!.url)))).toBe(true);
    const old = await getDb()
      .selectFrom('accountInvites')
      .select('usedAt')
      .where('tokenHash', '=', sha256(tokenOf(first.created.invite!.url)))
      .executeTakeFirstOrThrow();
    expect(old.usedAt).not.toBeNull();
  });

  it('corpo inválido responde validation_failed', async () => {
    const t = await setup();
    const res = await t.post('/platform/tenants', newBody({ ownerEmail: 'nao-e-email' }));
    expect(res.status).toBe(400);
    await expect(errorCode(res)).resolves.toBe('validation_failed');
  });
});

describe('GET /platform/tenants', () => {
  interface Page {
    items: Created['tenant'][];
    total: number;
    page: number;
    pageSize: number;
  }
  type T = Awaited<ReturnType<typeof setup>>;
  const list = async (t: T, query: string) => {
    const res = await t.request(`/platform/tenants${query}`, { cookie: t.cookie });
    expect(res.status).toBe(200);
    return (await res.json()) as Page;
  };

  it('R6: a busca acha pelo slug, o mais novo primeiro, com storeUrl e situação', async () => {
    const t = await setup();
    const tag = suffix();
    const a = await t.create({ slug: `pa-${tag}` });
    const b = await t.create({ slug: `pb-${tag}` });

    const page = await list(t, `?q=${tag}`);
    expect(page).toMatchObject({ total: 2, page: 1, pageSize: 20 });
    expect(page.items.map((x) => x.id)).toEqual([b.created.tenant.id, a.created.tenant.id]);
    const found = page.items[1]!;
    expect(found.storeUrl).toBe(`http://${a.body.slug}.loja.localhost`);
    expect(found.situation).toEqual({
      lastOrderAt: null,
      ordersThisMonth: 0,
      autoCancelledThisMonth: 0,
      failures7d: 0,
      ownerAccess: 'pending',
      activeSupport: [],
    });
  });

  it('R6b: pagina a busca; o total é o da busca, não o da página', async () => {
    const t = await setup();
    const tag = suffix();
    const ids: string[] = [];
    for (const n of [1, 2, 3]) {
      ids.push((await t.create({ slug: `p${n}-${tag}` })).created.tenant.id);
    }
    const newest = [...ids].reverse();

    const first = await list(t, `?q=${tag}&page=1&pageSize=2`);
    expect(first).toMatchObject({ total: 3, page: 1, pageSize: 2 });
    expect(first.items.map((x) => x.id)).toEqual(newest.slice(0, 2));

    const second = await list(t, `?q=${tag}&page=2&pageSize=2`);
    expect(second.total).toBe(3);
    expect(second.items.map((x) => x.id)).toEqual(newest.slice(2));

    const past = await list(t, `?q=${tag}&page=5&pageSize=2`);
    expect(past).toMatchObject({ total: 3, items: [] });
  });

  it('R6c: o nome casa sem acento e sem caixa; % e _ são texto, não curinga', async () => {
    const t = await setup();
    const tag = suffix();
    const { created } = await t.create({ name: `Cantina São João ${tag}` });

    const ids = (await list(t, `?q=${encodeURIComponent(`SAO JOÃO ${tag}`)}`)).items.map(
      (x) => x.id,
    );
    expect(ids).toEqual([created.tenant.id]);

    expect((await list(t, `?q=${encodeURIComponent(`${tag}%`)}`)).total).toBe(0);
    expect((await list(t, `?q=${encodeURIComponent(`s_o jo_o ${tag}`)}`)).total).toBe(0);
  });

  it('R6d: página e tamanho fora da faixa dão 400', async () => {
    const t = await setup();
    for (const query of ['?page=0', '?pageSize=101', '?pageSize=abc']) {
      const res = await t.request(`/platform/tenants${query}`, { cookie: t.cookie });
      expect(res.status).toBe(400);
    }
  });
});

describe('GET /platform/tenants/:id', () => {
  it('R7: dono, observações e auditoria; id inexistente é 404', async () => {
    const t = await setup();
    const { body, created } = await t.create({ notes: 'cliente piloto' });

    const res = await t.request(`/platform/tenants/${created.tenant.id}`, { cookie: t.cookie });
    expect(res.status).toBe(200);
    const detail = (await res.json()) as {
      notes: string;
      owner: { name: string; email: string };
      audit: { action: string; operatorName: string }[];
    };
    expect(detail.notes).toBe('cliente piloto');
    expect(detail.owner).toEqual({ name: body.ownerName, email: body.ownerEmail });
    expect(detail.audit).toMatchObject([
      { action: 'tenant.create', operatorName: t.operator.name },
    ]);

    const missing = await t.request(`/platform/tenants/${newId()}`, { cookie: t.cookie });
    expect(missing.status).toBe(404);
    await expect(errorCode(missing)).resolves.toBe('not_found');
  });
});

describe('PATCH /platform/tenants/:id', () => {
  it('R8: edita plano e modelo com antes e depois; recusa modelo inválido e corpo vazio', async () => {
    const t = await setup();
    const { created } = await t.create({ plan: 'basico' });
    const path = `/platform/tenants/${created.tenant.id}`;
    const patch = (body: unknown) => t.request(path, { method: 'PATCH', cookie: t.cookie, body });

    const ok = await patch({ plan: 'pro', storeModel: 'custom' });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ plan: 'pro', storeModel: 'custom' });
    const update = (await auditOf(created.tenant.id)).find((a) => a.action === 'tenant.update');
    expect(update!.details).toEqual({
      before: { plan: 'basico', storeModel: 'standard' },
      after: { plan: 'pro', storeModel: 'custom' },
    });

    expect((await patch({ storeModel: 'x' })).status).toBe(400);
    expect((await patch({})).status).toBe(400);
    expect((await patch({ slug: 'outro-slug' })).status).toBe(400);
  });
});

describe('suspender e reativar', () => {
  it('R9: cada transição vale uma vez e o repetido é invalid_status', async () => {
    const t = await setup();
    const { created } = await t.create();
    const base = `/platform/tenants/${created.tenant.id}`;

    const suspended = await t.post(`${base}/suspend`);
    expect(suspended.status).toBe(200);
    expect(await suspended.json()).toMatchObject({ status: 'suspended' });
    const again = await t.post(`${base}/suspend`);
    expect(again.status).toBe(409);
    await expect(errorCode(again)).resolves.toBe('invalid_status');

    const reactivated = await t.post(`${base}/reactivate`);
    expect(reactivated.status).toBe(200);
    expect(await reactivated.json()).toMatchObject({ status: 'active' });
    expect((await t.post(`${base}/reactivate`)).status).toBe(409);

    const actions = (await auditOf(created.tenant.id)).map((a) => a.action).sort();
    expect(actions).toEqual(['tenant.create', 'tenant.reactivate', 'tenant.suspend']);
    expect((await t.post(`/platform/tenants/${newId()}/suspend`)).status).toBe(404);
  });

  it('R10: a loja pública de um restaurante suspenso responde 404', async () => {
    const t = await setup();
    const { body, created } = await t.create();
    const host = `${body.slug}.loja.localhost`;
    const store = () => t.request(`/public/stores/by-host/${host}`);

    expect((await store()).status).toBe(200);
    await t.post(`/platform/tenants/${created.tenant.id}/suspend`);
    expect((await store()).status).toBe(404);
  });
});

describe('isolamento de sessão', () => {
  it('R11: sessão admin do mesmo operador recebe 401 em /platform/tenants', async () => {
    const t = await setup();
    const adminCookie = await t.signIn(t.operator.email);

    const res = await t.request('/platform/tenants', { cookie: adminCookie });
    expect(res.status).toBe(401);
    await expect(errorCode(res)).resolves.toBe('unauthenticated');
    expect((await t.request('/platform/tenants')).status).toBe(401);
  });
});

describe('POST /platform/tenants/:id/invite', () => {
  it('C10: dono sem senha recebe first_access; dono com senha, password_reset', async () => {
    const t = await setup();
    const { created } = await t.create();
    const first = await t.post(`/platform/tenants/${created.tenant.id}/invite`);
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as Created['invite'];
    expect(firstBody).toMatchObject({ purpose: 'first_access' });
    expect(firstBody!.url.startsWith(`${ADMIN_URL}/definir-senha?token=`)).toBe(true);

    const owner = await createLogin();
    const withPassword = await t.create({ ownerEmail: owner.email });
    const second = await t.post(`/platform/tenants/${withPassword.created.tenant.id}/invite`);
    expect(second.status).toBe(201);
    expect(await second.json()).toMatchObject({ purpose: 'password_reset' });
  });

  it('C11: gerar duas vezes deixa só o último aberto, com uma auditoria por vez e sem o token', async () => {
    const t = await setup();
    const { body, created } = await t.create();
    const path = `/platform/tenants/${created.tenant.id}/invite`;
    const one = (await (await t.post(path)).json()) as NonNullable<Created['invite']>;
    const two = (await (await t.post(path)).json()) as NonNullable<Created['invite']>;

    const account = await accountsRepo.findByEmail(body.ownerEmail);
    const open = await openInvites(account!.id);
    expect(open).toHaveLength(1);
    expect(open[0]!.tokenHash.equals(sha256(tokenOf(two.url)))).toBe(true);

    const audits = (await auditOf(created.tenant.id)).filter((a) => a.action === 'invite.create');
    expect(audits).toHaveLength(2);
    for (const audit of audits) {
      expect(audit.details).toEqual({ purpose: 'first_access', accountId: account!.id });
      const text = JSON.stringify(audit.details);
      expect(text).not.toContain(tokenOf(one.url));
      expect(text).not.toContain(tokenOf(two.url));
    }
  });

  it('C12: tenant inexistente dá 404 e sessão admin dá 401', async () => {
    const t = await setup();
    const missing = await t.post(`/platform/tenants/${newId()}/invite`);
    expect(missing.status).toBe(404);
    expect(await errorCode(missing)).toBe('not_found');

    const { created } = await t.create();
    const adminCookie = await t.signIn(t.operator.email);
    const res = await t.request(`/platform/tenants/${created.tenant.id}/invite`, {
      method: 'POST',
      cookie: adminCookie,
    });
    expect(res.status).toBe(401);
  });
});
