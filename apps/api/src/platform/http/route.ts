// Toda rota da API é registrada por aqui e declara `permission` ou `public` (spec 000, seção 8).
import type { ErrorDetail, Permission } from '@foodflow/contracts';
import type { Context, Hono } from 'hono';
import type { z } from 'zod';
import { requirePermission } from '../authz/require-permission.js';
import type { AppEnv } from './context.js';
import { AppError } from './errors.js';

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export type RouteDefinition = { method: HttpMethod; path: string } & (
  { public: true; permission?: never } | { permission: Permission; public?: never }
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

async function readBody(c: Context<AppEnv>): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new AppError('validation_failed', [{ path: '', issue: 'invalid_json' }]);
  }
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

function assertValidDefinition({ method, path, public: isPublic, permission }: RouteDefinition) {
  const name = `${method.toUpperCase()} ${path}`;
  if ((isPublic === true) === (permission !== undefined)) {
    throw new Error(`${name}: declare permission ou public: true, e só um dos dois`);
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
