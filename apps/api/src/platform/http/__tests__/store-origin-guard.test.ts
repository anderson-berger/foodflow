// Origem do POST público que grava (decisão 104, ADR-002; tarefa pedidos/base-do-checkout: B3–B5).
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import type { AppEnv } from '../context.js';
import { onError } from '../errors.js';
import { storeOriginGuard } from '../middlewares/store-origin-guard.js';

const HOST = 'forno-alto.loja.localhost';

function guarded() {
  const app = new Hono<AppEnv>();
  app.onError(onError);
  app.use('/x/:host', storeOriginGuard);
  app.post('/x/:host', (c) => c.json({ ok: true }));
  app.get('/x/:host', (c) => c.json({ ok: true }));
  return app;
}

const post = (headers: Record<string, string>) =>
  guarded().request(`/x/${HOST}`, { method: 'POST', headers, body: '{}' });

const JSON_TYPE = { 'content-type': 'application/json' };

describe('B3. origem da loja', () => {
  it('Origin com o host da loja (qualquer porta) passa', async () => {
    const res = await post({ ...JSON_TYPE, origin: `http://${HOST}:9002` });
    expect(res.status).toBe(200);
  });

  it('o Content-Type aceita parâmetro e caixa diferente', async () => {
    const res = await post({
      'content-type': 'Application/JSON; charset=utf-8',
      origin: `https://${HOST.toUpperCase()}`,
    });
    expect(res.status).toBe(200);
  });
});

describe('B4. recusas', () => {
  it.each([
    ['Origin de outro host', { ...JSON_TYPE, origin: 'http://outra.loja.localhost:9002' }],
    ['Origin ausente', JSON_TYPE],
    ['Origin "null"', { ...JSON_TYPE, origin: 'null' }],
    ['Content-Type text/plain', { 'content-type': 'text/plain', origin: `http://${HOST}` }],
  ])('%s → 403', async (_name, headers) => {
    const res = await post(headers);
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('forbidden');
  });
});

describe('B5. GET', () => {
  it('sem Origin passa', async () => {
    const res = await guarded().request(`/x/${HOST}`);
    expect(res.status).toBe(200);
  });
});
