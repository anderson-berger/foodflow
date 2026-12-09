// Toda rota da API é registrada por aqui e declara `permission` ou `public` (spec 000, seção 8).
import type { ErrorDetail, Permission } from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { z } from 'zod';
import { requirePermission } from '../authz/require-permission.js';
import type { AppEnv } from './context.js';
import { AppError } from './errors.js';

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export type RouteDefinition = { method: HttpMethod; path: string } & (
  | { public: true; permission?: never; platform?: never }
  | { permission: Permission; public?: never; platform?: never }
  | { platform: true; public?: never; permission?: never }
);

export interface RouteSchemas {
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
}

export type RouteInput<S extends RouteSchemas> = {
  [K in keyof S]: S[K] extends z.ZodType ? z.output<S[K]> : never;
};

/** Rotas registradas, percorridas pelo teste Z1 (T07). */
export const registeredRoutes: RouteDefinition[] = [];

// createApp roda várias vezes nos testes: cada rota entra uma vez só.
function register(definition: RouteDefinition): void {
  const index = registeredRoutes.findIndex(
    (r) => r.method === definition.method && r.path === definition.path,
  );
  if (index === -1) registeredRoutes.push(definition);
  else registeredRoutes[index] = definition;
}

/** O caminho do primeiro texto, valor ou chave, com byte nulo. Sem recursão: o body é do cliente. */
function findNulByte(body: unknown): string | undefined {
  const pending: [string[], unknown][] = [[[], body]];
  for (let next = pending.pop(); next; next = pending.pop()) {
    const [path, value] = next;
    if (typeof value === 'string' && value.includes('\0')) return path.join('.');
    if (typeof value !== 'object' || value === null) continue;
    for (const [key, child] of Object.entries(value)) {
      if (key.includes('\0')) return path.join('.');
      pending.push([[...path, key], child]);
    }
  }
  return undefined;
}

async function readBody(c: Context<AppEnv>): Promise<unknown> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new AppError('validation_failed', [{ path: '', issue: 'invalid_json' }]);
  }
  // O Postgres não guarda o byte nulo em texto: sem isto, a gravação responderia 500.
  const path = findNulByte(body);
  if (path !== undefined) {
    throw new AppError('validation_failed', [{ path, issue: 'nul_byte' }]);
  }
  return body;
}

async function validate(
  c: Context<AppEnv>,
  schemas: RouteSchemas,
): Promise<Record<string, unknown>> {
  const sources: [keyof RouteSchemas, () => unknown][] = [
    ['params', () => c.req.param()],
    ['query', () => c.req.query()],
    ['body', () => readBody(c)],
  ];
  const input: Record<string, unknown> = {};
  const details: ErrorDetail[] = [];
  for (const [key, read] of sources) {
    const schema = schemas[key];
    if (!schema) continue;
    const result = schema.safeParse(await read());
    if (result.success) input[key] = result.data;
    else {
      details.push(
        ...result.error.issues.map((i) => ({ path: i.path.map(String).join('.'), issue: i.code })),
      );
    }
  }
  if (details.length > 0) throw new AppError('validation_failed', details);
  return input;
}

// Só este prefixo passa por session e tenantContext (spec 000, 7.5).
const PERMISSION_PREFIX = '/staff/';
// Só este prefixo passa por session e platformContext (spec 010, A3).
const PLATFORM_PREFIX = '/platform/';

function assertValidDefinition({
  method,
  path,
  public: isPublic,
  permission,
  platform,
}: RouteDefinition) {
  const name = `${method.toUpperCase()} ${path}`;
  const declared = [isPublic === true, permission !== undefined, platform === true];
  if (declared.filter(Boolean).length !== 1) {
    throw new Error(
      `${name}: declare permission, public: true ou platform: true, e só um dos dois`,
    );
  }
  if (platform === true && !path.startsWith(PLATFORM_PREFIX)) {
    throw new Error(`${name}: rota platform só existe sob /api${PLATFORM_PREFIX}`);
  }
  if (permission !== undefined && !path.startsWith(PERMISSION_PREFIX)) {
    throw new Error(`${name}: rota com permission só existe sob /api${PERMISSION_PREFIX}`);
  }
}

/**
 * Com `permission`, a checagem roda antes da validação: quem não pode, recebe 403 sem
 * saber se a entrada era válida. O handler recebe a entrada já validada pelos schemas.
 */
export function route<S extends RouteSchemas>(
  app: Hono<AppEnv>,
  definition: RouteDefinition,
  schemas: S,
  handler: (c: Context<AppEnv>, input: RouteInput<S>) => Response | Promise<Response>,
): void {
  assertValidDefinition(definition);
  register(definition);
  app.on(definition.method.toUpperCase(), definition.path, async (c) => {
    if (definition.permission !== undefined) requirePermission(c, definition.permission);
    const input = (await validate(c, schemas)) as RouteInput<S>;
    return handler(c, input);
  });
}
