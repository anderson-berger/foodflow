import { describe, expect, it } from 'vitest';
import { captureLogger, createTestApp } from './http.js';

describe('GET /api/health', () => {
  it('responde 200 { status: "ok" } e gera um x-request-id', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
    expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('devolve o mesmo x-request-id recebido e o põe no log', async () => {
    const { logger, lines } = captureLogger();
    const { app } = createTestApp({ logger });
    const res = await app.request('/api/health', { headers: { 'x-request-id': 'abc-123' } });
    expect(res.headers.get('x-request-id')).toBe('abc-123');
    expect(lines()).toEqual([
      expect.objectContaining({
        requestId: 'abc-123',
        method: 'GET',
        route: '/api/health',
        status: 200,
      }),
    ]);
  });

  it('descarta um x-request-id fora do formato', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/health', { headers: { 'x-request-id': 'a'.repeat(200) } });
    expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('rota inexistente → 404 not_found no formato único', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/nada', { headers: { 'x-request-id': 'r1' } });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: 'not_found', message: 'Não encontrado' },
      requestId: 'r1',
    });
  });
});

describe('originSecret', () => {
  const withSecret = () => createTestApp({ config: { originSecret: 's3gredo' } }).app;

  it.each<[string, Record<string, string>]>([
    ['sem o header', {}],
    ['com o header errado', { 'x-origin-secret': 'outro' }],
  ])('ligado, %s → 403 forbidden, com requestId', async (_name, headers) => {
    const res = await withSecret().request('/api/health', { headers });
    expect(res.status).toBe(403);
    const requestId = res.headers.get('x-request-id');
    expect(requestId).not.toBeNull();
    expect(await res.json()).toEqual({
      error: { code: 'forbidden', message: 'Acesso negado' },
      requestId,
    });
  });

  it('ligado, com o header certo → passa', async () => {
    const res = await withSecret().request('/api/health', {
      headers: { 'x-origin-secret': 's3gredo' },
    });
    expect(res.status).toBe(200);
  });

  it('desligado → passa', async () => {
    const res = await createTestApp().app.request('/api/health');
    expect(res.status).toBe(200);
  });
});
