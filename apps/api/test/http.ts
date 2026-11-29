// Monta a aplicação para os testes; as requisições usam app.request().
import { createApp } from '../src/app.js';
import type { Clock } from '../src/platform/clock.js';
import { loadConfig, type AppConfig } from '../src/platform/config.js';
import { createLogger, type Logger } from '../src/platform/log.js';

export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const config = loadConfig({
    APP_ENV: 'test',
    ALLOWED_ORIGINS: JSON.stringify({ 'http://localhost:9000': 'admin' }),
    SESSION_COOKIE_NAME: 'ff_session',
    SESSION_COOKIE_SECURE: 'false',
    STORE_BASE_DOMAIN: 'loja.localhost',
    DATABASE_URL: process.env.DATABASE_URL,
  });
  return { ...config, ...overrides };
}

/** Relógio falso: o teste avança o tempo atribuindo `current` (spec 000, 6.3). */
export function fakeClock(start = new Date('2026-01-01T12:00:00Z')): Clock & { current: Date } {
  const clock = { current: start, now: () => clock.current };
  return clock;
}

/** Logger que guarda as linhas em memória. */
export function captureLogger(): { logger: Logger; lines: () => Record<string, unknown>[] } {
  const written: string[] = [];
  const logger = createLogger({ write: (line: string) => void written.push(line) });
  return {
    logger,
    lines: () => written.map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

export function createTestApp(options: { config?: Partial<AppConfig>; logger?: Logger } = {}) {
  const clock = fakeClock();
  const app = createApp({
    clock,
    config: testConfig(options.config),
    logger: options.logger ?? captureLogger().logger,
  });
  return { app, clock };
}
