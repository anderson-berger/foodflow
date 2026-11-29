# T03 — Esqueleto da API

> Spec: seções 6.3, 6.4, 7.5 (só `originSecret` e `requestId`), 9 · Depende de: T01 · Revisão Opus: não

## Objetivo

Uma API Hono que sobe local e no formato Lambda, com montagem de dependências, formato de erro único, `route()` obrigando permissão ou `public`, e `GET /api/health`. Ainda sem banco nas rotas.

## Arquivos

```
apps/api/src/platform/db/kysely.ts       initDb / getDb / closeDb (6.4); CamelCasePlugin; closeDb zera a instância
apps/api/src/platform/clock.ts           Clock, systemClock (6.3)
apps/api/src/platform/ids.ts             newId(): UUIDv7 (pacote `uuidv7`)
apps/api/src/platform/config.ts          AppConfig lido do env e validado com Zod
apps/api/src/platform/log.ts             pino; redact de password, token, cookie, authorization
apps/api/src/platform/http/errors.ts     AppError(code, details?) + onError → formato da seção 9
apps/api/src/platform/http/route.ts      route() (ver abaixo)
apps/api/src/platform/http/context.ts    tipos das Variables do Hono: clock, config, requestId, logger (auth entra na T06)
apps/api/src/platform/http/middlewares/origin-secret.ts
apps/api/src/platform/http/middlewares/request-id.ts
apps/api/src/app.ts                      createApp(deps) (6.4); monta em /api; registra health
apps/api/src/lambda.ts                   initDb + createApp + handle() de hono/aws-lambda
apps/api/src/local.ts                    initDb + createApp + @hono/node-server na porta 3000
apps/api/test/setup.ts                   setupFiles do Vitest: initDb({ max: 1 }) e closeDb no fim
apps/api/test/http.ts                    helper: createApp com Clock falso e config de teste; app.request()
packages/contracts/src/errors.ts         códigos de erro da tabela da seção 9 + status HTTP de cada um
packages/contracts/src/authz.ts          por ora só `export const PERMISSIONS = [] as const` e o tipo Permission (a T06 completa)
```

## `AppConfig`

| Campo | Env | Observação |
|---|---|---|
| `env` | `APP_ENV` | `local` \| `test` \| `stage` \| `prod` |
| `allowedOrigins` | `ALLOWED_ORIGINS` | JSON `{ "<origin>": "admin" \| "kds" }` |
| `sessionCookie` | `SESSION_COOKIE_NAME`, `SESSION_COOKIE_SECURE` | local: `ff_session`, sem Secure |
| `originSecret` | `ORIGIN_SECRET` | ausente = middleware desligado; obrigatório se `env` for stage/prod |
| `storeBaseDomain` | `STORE_BASE_DOMAIN` | |
| `db` | `DATABASE_URL` | `max: 1`, `connectionTimeoutMillis: 5000` |

## `route()`

- Assinatura: `route(app, { method, path, public: true } | { method, path, permission: Permission }, schemas, handler)`. O tipo não aceita nenhum dos dois ausente, nem os dois juntos.
- Valida `params`, `query` e `body` com os schemas Zod passados; falha → `AppError('validation_failed', details)` com `path` e `issue` por campo.
- Registra a rota num array exportado (`registeredRoutes`), que o teste Z1 (T07) percorre.
- Nesta tarefa, `permission` ainda não é checada (a T07 faz isso); só fica guardada no registro.

## Critérios de aceite

- `GET /api/health` → `200 { status: 'ok' }`, com `x-request-id` na resposta (gerado ou o mesmo recebido).
- Erro não tratado → `500 internal_error`, sem detalhe no corpo e com o stack no log.
- `originSecret` ligado pela config: sem o header → `403 forbidden`; com o header certo → passa. Desligado: passa.
- Um teste com `// @ts-expect-error` prova que `route()` sem `permission` nem `public` não compila.
- `getDb()` antes de `initDb()` lança erro; `initDb()` duas vezes lança erro; `closeDb()` e `initDb()` de novo funciona.
- `npm run dev -w apps/api` sobe em `localhost:3000`.

## Fora do escopo

`withTenant` (T04), sessões e `originGuard` (T06), `outboxTrigger` (T09), qualquer rota além de health.
