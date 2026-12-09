import { z } from 'zod';
import type { DbConfig } from './db/kysely.js';

export type AppName = 'admin' | 'kds' | 'platform';

const allowedOriginsSchema = z.record(z.url(), z.enum(['admin', 'kds', 'platform']));

const jsonString = z.string().transform((value, ctx): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    ctx.addIssue({ code: 'custom', message: 'JSON inválido' });
    return z.NEVER;
  }
});

const envSchema = z
  .object({
    APP_ENV: z.enum(['local', 'test', 'stage', 'prod']),
    ALLOWED_ORIGINS: jsonString.pipe(allowedOriginsSchema),
    SESSION_COOKIE_NAME: z.string().min(1),
    SESSION_COOKIE_SECURE: z.enum(['true', 'false']),
    ORIGIN_SECRET: z.string().min(1).optional(),
    WORKER_FUNCTION_NAME: z.string().min(1).optional(),
    IMAGE_BUCKET: z.string().min(1).optional(),
    IMAGE_DISK_DIR: z.string().min(1).optional(),
    STORE_BASE_DOMAIN: z.string().min(1),
    ADMIN_URL: z.url(),
    DATABASE_URL: z.string().min(1),
  })
  .refine((env) => !['stage', 'prod'].includes(env.APP_ENV) || env.ORIGIN_SECRET !== undefined, {
    path: ['ORIGIN_SECRET'],
    message: 'obrigatório em stage e prod',
  });

export interface AppConfig {
  env: 'local' | 'test' | 'stage' | 'prod';
  allowedOrigins: Record<string, AppName>;
  sessionCookie: { name: string; secure: boolean };
  /** Ausente: o middleware originSecret fica desligado. */
  originSecret?: string;
  /** Função do worker; só o lambda.ts precisa dela. */
  workerFunctionName?: string;
  /** Bucket das imagens; só o lambda.ts e o worker.ts precisam dele. */
  imageBucket?: string;
  /** Diretório do adaptador de disco; ausente, o padrão de apps/api/.uploads. */
  imageDiskDir?: string;
  storeBaseDomain: string;
  /** Origem do admin, base do link de primeiro acesso (decisão 155). */
  adminUrl: string;
  db: DbConfig;
}

/** Lê e valida a configuração. O erro cita as variáveis, nunca os valores. */
export function loadConfig(source: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Configuração inválida. ${problems.join('; ')}`);
  }
  const env = parsed.data;
  return {
    env: env.APP_ENV,
    allowedOrigins: env.ALLOWED_ORIGINS,
    sessionCookie: { name: env.SESSION_COOKIE_NAME, secure: env.SESSION_COOKIE_SECURE === 'true' },
    ...(env.ORIGIN_SECRET === undefined ? {} : { originSecret: env.ORIGIN_SECRET }),
    ...(env.WORKER_FUNCTION_NAME === undefined
      ? {}
      : { workerFunctionName: env.WORKER_FUNCTION_NAME }),
    ...(env.IMAGE_BUCKET === undefined ? {} : { imageBucket: env.IMAGE_BUCKET }),
    ...(env.IMAGE_DISK_DIR === undefined ? {} : { imageDiskDir: env.IMAGE_DISK_DIR }),
    storeBaseDomain: env.STORE_BASE_DOMAIN,
    adminUrl: env.ADMIN_URL,
    db: { connectionString: env.DATABASE_URL, max: 1, connectionTimeoutMillis: 5000 },
  };
}
