# T11 — `packages/api-client`

> Spec: seção 12 (bullet do api-client), 9 (formato de erro), 7.2 · Depende de: T10 · Revisão Opus: não

## Arquivos

```
packages/api-client/package.json         depende só de packages/contracts e zod
packages/api-client/src/http.ts          request(): fetch em /api, credentials 'same-origin', valida a resposta com Zod
packages/api-client/src/errors.ts        ApiError { status, code, details, requestId }
packages/api-client/src/auth.ts          login, selectTenant, me, logout
packages/api-client/src/units.ts         listUnits, createUnit, getUnit, updateUnit, openUnit, closeUnit
packages/api-client/src/public.ts        getStoreByHost
packages/api-client/src/index.ts         createApiClient({ fetch? }) → objeto com todas as funções
packages/api-client/__tests__/*.test.ts  com fetch falso
```

## Regras

- **Toda** requisição `POST/PUT/PATCH/DELETE` manda `Content-Type: application/json` e um corpo JSON, mesmo sem dados (`{}`), porque o `originGuard` recusa o resto (7.2). Vale para `open`, `close` e `logout`.
- `204` → `undefined`, sem tentar ler JSON.
- Resposta fora do contrato → lança `ApiError` com `code: 'invalid_response'` (código só do cliente, não da API) e loga o erro do Zod no console.
- Resposta de erro sem o formato da seção 9 (ex.: HTML de um 502 do CloudFront) → `ApiError` com `code: 'internal_error'` e o status real.
- `fetch` injetável, para os testes e para o Playwright não precisarem de nada especial.

## Critérios de aceite

- Cada função tem um teste de sucesso e um de erro, com fetch falso.
- Teste específico: `openUnit` manda `Content-Type: application/json` e corpo `{}`.
- O pacote não importa nada de `apps/*` nem de `packages/db` (o dependency-cruiser já barra).

## Fora do escopo

Cache, retentativa, estado global. Isso é dos fronts.
