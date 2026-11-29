import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { captureLogger, createTestApp } from '../../../../test/http.js';
import { AppError } from '../errors.js';
import { registeredRoutes, route } from '../route.js';

const schemas = {
  params: z.object({ id: z.uuid() }),
  query: z.object({ page: z.coerce.number().int().min(1).default(1) }),
  body: z.object({ name: z.string().min(2) }),
};

function appWithProbe() {
  const { app } = createTestApp();
  route(app, { method: 'post', path: '/probe/:id', public: true }, schemas, (c, input) => {
    // Falha de compilação aqui significa que o handler perdeu o tipo dos schemas.
    const name: string = input.body.name;
    return c.json({ name, id: input.params.id, page: input.query.page });
  });
  return app;
}

const ID = '019a0000-0000-7000-8000-000000000000';
const post = (body: string) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body,
});

describe('route()', () => {
  it('entrega ao handler a entrada validada, sem os campos extras', async () => {
    const res = await appWithProbe().request(
      `/api/probe/${ID}?page=2`,
      post(JSON.stringify({ name: 'Centro', extra: 1 })),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ name: 'Centro', id: ID, page: 2 });
  });

  it('entrada inválida → 400 com path e issue de cada campo', async () => {
    const res = await appWithProbe().request(
      '/api/probe/x?page=0',
      post(JSON.stringify({ name: 'a' })),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: {
        code: 'validation_failed',
        message: 'Dados inválidos',
        details: [
          { path: 'id', issue: 'invalid_format' },
          { path: 'page', issue: 'too_small' },
          { path: 'name', issue: 'too_small' },
        ],
      },
    });
  });

  it('body que não é JSON → 400 validation_failed', async () => {
    const res = await appWithProbe().request(`/api/probe/${ID}`, post('{'));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: 'validation_failed', details: [{ path: '', issue: 'invalid_json' }] },
    });
  });

  it('registra a rota uma vez só, mesmo com várias aplicações', () => {
    appWithProbe();
    appWithProbe();
    expect(registeredRoutes.filter((r) => r.path === '/probe/:id')).toEqual([
      { method: 'post', path: '/probe/:id', public: true },
    ]);
    expect(registeredRoutes.filter((r) => r.path === '/health')).toHaveLength(1);
  });

  it('o tipo exige permission ou public, e não aceita os dois', () => {
    // Nunca é chamada: só o compilador (npm run typecheck) a avalia.
    const typeOnly = () => {
      const { app } = createTestApp();
      // @ts-expect-error sem permission nem public
      route(app, { method: 'get', path: '/x' }, {}, (c) => c.body(null));
      // @ts-expect-error com os dois
      route(app, { method: 'get', path: '/x', public: true, permission: 'a' }, {}, (c) =>
        c.body(null),
      );
    };
    expect(typeOnly).toBeTypeOf('function');
  });
});

describe('onError', () => {
  it('erro não tratado → 500 sem detalhe no corpo, com o stack no log', async () => {
    const { logger, lines } = captureLogger();
    const { app } = createTestApp({ logger });
    route(app, { method: 'get', path: '/boom', public: true }, {}, () => {
      throw new Error('detalhe interno');
    });

    const res = await app.request('/api/boom', { headers: { 'x-request-id': 'r2' } });

    expect(res.status).toBe(500);
    expect(res.headers.get('x-request-id')).toBe('r2');
    expect(await res.json()).toEqual({
      error: { code: 'internal_error', message: 'Erro interno' },
      requestId: 'r2',
    });
    const logged = lines().find((line) => line.msg === 'erro não tratado');
    expect(logged).toMatchObject({
      requestId: 'r2',
      err: { message: 'detalhe interno', stack: expect.stringContaining('route.test') as string },
    });
    expect(lines().at(-1)).toMatchObject({ route: '/api/boom', status: 500 });
  });

  it('AppError vira o status e o código dele', async () => {
    const { app } = createTestApp();
    route(app, { method: 'get', path: '/conflito', public: true }, {}, () => {
      throw new AppError('version_conflict');
    });
    const res = await app.request('/api/conflito');
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: { code: 'version_conflict' } });
  });

  it('Response pronto do handler também recebe o x-request-id', async () => {
    const { app } = createTestApp();
    route(app, { method: 'get', path: '/cru', public: true }, {}, () => new Response('ok'));
    const res = await app.request('/api/cru', { headers: { 'x-request-id': 'r3' } });
    expect(res.headers.get('x-request-id')).toBe('r3');
  });
});
