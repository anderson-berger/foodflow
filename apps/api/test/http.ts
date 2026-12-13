// Monta a aplicação para os testes; as requisições usam app.request().
import { createApp } from '../src/app.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Clock } from '../src/platform/clock.js';
import { loadConfig, type AppConfig } from '../src/platform/config.js';
import { DiskImageStorage } from '../src/platform/images/disk-storage.js';
import type { ImageStorage } from '../src/platform/images/image-storage.js';
import { createLogger, type Logger } from '../src/platform/log.js';
import type { WorkerTrigger } from '../src/platform/outbox/trigger.js';

export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const config = loadConfig({
    APP_ENV: 'test',
    ALLOWED_ORIGINS: JSON.stringify({ 'http://localhost:9000': 'admin' }),
    SESSION_COOKIE_NAME: 'ff_session',
    SESSION_COOKIE_SECURE: 'false',
    STORE_BASE_DOMAIN: 'loja.localhost',
    ADMIN_URL: 'http://localhost:9000',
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

/** Disparo falso: só conta as chamadas. */
export function fakeWorkerTrigger(): WorkerTrigger & { calls: number } {
  const fake = {
    calls: 0,
    trigger: () => {
      fake.calls++;
      return Promise.resolve();
    },
  };
  return fake;
}

export interface TestAppOptions {
  config?: Partial<AppConfig>;
  logger?: Logger;
  clock?: ReturnType<typeof fakeClock>;
  workerTrigger?: WorkerTrigger;
  imageStorage?: ImageStorage;
  /** O fetch dos provedores externos. Sem ele, valeria a rede de verdade: sempre passe um falso. */
  fetch?: typeof fetch;
}

export function createTestApp(options: TestAppOptions = {}) {
  const clock = options.clock ?? fakeClock();
  // Sem um storage de fora, o disco vai para um diretório temporário só deste app.
  const imageStorage =
    options.imageStorage ??
    new DiskImageStorage({
      dir: mkdtempSync(join(tmpdir(), 'foodflow-img-')),
      secret: 'segredo-de-teste',
      clock,
    });
  const app = createApp({
    clock,
    imageStorage,
    workerTrigger: options.workerTrigger ?? fakeWorkerTrigger(),
    config: testConfig(options.config),
    logger: options.logger ?? captureLogger().logger,
    // Nenhum teste chama a rede: sem um fetch falso, qualquer chamada falha.
    fetch: options.fetch ?? (() => Promise.reject(new Error('rede desligada nos testes'))),
  });
  return { app, clock, imageStorage };
}
