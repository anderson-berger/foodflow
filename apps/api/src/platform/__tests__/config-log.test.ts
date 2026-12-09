import { describe, expect, it } from 'vitest';
import { captureLogger } from '../../../test/http.js';
import { loadConfig } from '../config.js';

const env = {
  APP_ENV: 'local',
  ALLOWED_ORIGINS: '{"http://localhost:9000":"admin"}',
  SESSION_COOKIE_NAME: 'ff_session',
  SESSION_COOKIE_SECURE: 'false',
  STORE_BASE_DOMAIN: 'loja.localhost',
  ADMIN_URL: 'http://localhost:9000',
  DATABASE_URL: 'postgres://u:p@localhost/db',
};

describe('loadConfig', () => {
  it('monta o AppConfig, com pool max: 1 e timeout de 5 s', () => {
    expect(loadConfig(env)).toEqual({
      env: 'local',
      allowedOrigins: { 'http://localhost:9000': 'admin' },
      sessionCookie: { name: 'ff_session', secure: false },
      storeBaseDomain: 'loja.localhost',
      adminUrl: 'http://localhost:9000',
      db: { connectionString: env.DATABASE_URL, max: 1, connectionTimeoutMillis: 5000 },
    });
  });

  it('K1. IMAGE_BUCKET e IMAGE_DISK_DIR entram no AppConfig, só quando presentes', () => {
    expect(loadConfig(env)).not.toHaveProperty('imageBucket');
    expect(loadConfig(env)).not.toHaveProperty('imageDiskDir');
    expect(loadConfig({ ...env, IMAGE_BUCKET: 'b', IMAGE_DISK_DIR: '/x' })).toMatchObject({
      imageBucket: 'b',
      imageDiskDir: '/x',
    });
  });

  it.each(['stage', 'prod'])('%s exige ORIGIN_SECRET', (APP_ENV) => {
    expect(() => loadConfig({ ...env, APP_ENV })).toThrow('ORIGIN_SECRET');
    expect(loadConfig({ ...env, APP_ENV, ORIGIN_SECRET: 'x' }).originSecret).toBe('x');
  });

  it.each([
    ['ALLOWED_ORIGINS', 'não é json'],
    ['ALLOWED_ORIGINS', '{"http://localhost:9000":"loja"}'],
    ['SESSION_COOKIE_SECURE', 'sim'],
    ['ORIGIN_SECRET', ''],
    ['ADMIN_URL', undefined],
    ['ADMIN_URL', 'não é url'],
    ['DATABASE_URL', undefined],
  ])('rejeita %s = %s', (name, value) => {
    expect(() => loadConfig({ ...env, [name]: value })).toThrow(name);
  });
});

describe('logger', () => {
  it('esconde password, token, cookie e authorization', () => {
    const { logger, lines } = captureLogger();
    logger.info({
      password: 's1',
      body: { token: 's2' },
      req: { headers: { cookie: 's3', authorization: 's4' } },
    });
    expect(JSON.stringify(lines())).not.toMatch(/s[1-4]"/);
  });
});
