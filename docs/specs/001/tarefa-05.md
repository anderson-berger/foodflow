# T05 — Rotas públicas de catálogo e quote

> Spec 001: seções 6.1, 5 (só como a API chama `quotePizza`), 7.1 e 7.2 (Q1–Q7), decisões 59, 60 e 63 · Spec 000: 6.1 (regra sem aninhamento), 9, 10, T10 · Depende de: T03, T04, 000/T10 · **Revisão Opus: sim**

## Objetivo

A loja lê o catálogo de pizza pelo host e pede um quote ao servidor. O servidor monta o catálogo do tenant certo e calcula o preço com o mesmo `quotePizza` da loja.

## Arquivos

```
packages/contracts/src/public.ts                     PublicHostParams (o schema de host que hoje está na T10), exportado no index
apps/api/src/platform/http/public-tenant.ts          resolvePublicTenant(host) → { tenantId, tenantName } ou AppError('not_found')
apps/api/src/modules/units/...                       passa a usar PublicHostParams e resolvePublicTenant; sem mudança de comportamento
apps/api/src/modules/pizza-catalog/index.ts          + registerPizzaCatalogPublicRoutes
apps/api/src/modules/pizza-catalog/pizza-catalog.public.routes.ts
apps/api/src/modules/pizza-catalog/pizza-catalog.service.ts       getPublicCatalog(host), quote(host, input)
apps/api/src/modules/pizza-catalog/pizza-catalog.repository.ts    + loadActiveCatalog(tx)
apps/api/src/modules/pizza-catalog/pizza-catalog.mapper.ts        linhas → PublicPizzaCatalog
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.public.test.ts      Q1, Q2, Q4, Q5, Q6, Q7
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.isolation.test.ts   Q3 e vazamento entre tenants
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.service.test.ts     mapeamento de erro, catálogo vazio
apps/api/src/app.ts                                  registra as rotas públicas de pizza
```

## Refatoração de `by-host` (ajuste 1 do README)

Mova a validação de host da T10 (minúsculo, sem porta, até 253 caracteres) para `PublicHostParams`. Mova também os passos 2 e 3 do comportamento da T10 para `resolvePublicTenant(host)`, que faz a consulta global **antes** de qualquer transação. As duas rotas públicas de Unidades e as duas de pizza usam esse helper. Os testes U6 e da T10 continuam passando **sem alteração**.

## Rotas

| Rota | Fluxo |
|---|---|
| `GET /api/public/stores/by-host/:host/pizza/catalog` | `resolvePublicTenant` → `withTenant({ tenantId, accountId: null }, tx => repo.loadActiveCatalog(tx))` → mapper → `PublicPizzaCatalog`. `Cache-Control: public, max-age=10` |
| `POST /api/public/stores/by-host/:host/pizza/quote` | Body `PizzaItemInput`. `resolvePublicTenant` → mesmo `withTenant` → `quotePizza(catalog, input)` **fora** da transação → `ok` devolve `200 PizzaQuote`; `!ok` lança `AppError(error, toErrorDetails(details))`, que sai como `422` (veja "Details do erro"). `Cache-Control: no-store`, sobrescrevendo o padrão de `/api/public/*` se ele vier de um middleware |

Ambas são `route(..., { public: true }, ...)`. Não ganham `originGuard` (decisão 60).

## Details do erro

O `quotePizza` devolve `details` como objeto (`{ maxFlavors: 2 }`), mas o `AppError`, o `onError` e o api-client só aceitam o formato da seção 9 da 000: `readonly ErrorDetail[]`, com `ErrorDetail = { path, issue }`. **Não mude o `ErrorDetail` nem o `AppError`.** Converta no service, numa função privada do módulo:

```ts
// pizza-catalog.service.ts
const toErrorDetails = (details?: Record<string, unknown>): ErrorDetail[] | undefined =>
  details && Object.entries(details).map(([path, value]) => ({ path, issue: String(value) }));
```

Exemplos: `{ maxFlavors: 2 }` → `[{ path: 'maxFlavors', issue: '2' }]`; `{ flavorId: '<uuid>' }` → `[{ path: 'flavorId', issue: '<uuid>' }]`; sem `details` → sem o campo na resposta.

## Repositório: `loadActiveCatalog(tx)`

- Uma consulta por tabela, em sequência e sempre pelo `tx`, com `where tenant_id = tx.tenantId` explícito além do RLS.
- Só itens com `active = true`. O filtro de opções e preços vale também para o grupo do item e para o tamanho do preço: preço de tamanho inativo não entra.
- Ordem `(sort, name)` em cada lista.
- `pizza_settings` ausente → os padrões da seção 4.
- O mapper descarta os grupos sem nenhuma opção ativa (6.1) e leva a `color` do sabor como está (`null` continua `null`).

## Critérios de aceite

- **Q1–Q7** da seção 7.2, usando `seedPizzaCatalog(DEMO_PIZZA_SEED)` num tenant criado pela fábrica de testes, não pelo `dev:seed`. O Q7 usa dois tenants da fábrica: um com `DEMO_PIZZA_SEED` e outro com `{ ...DEMO_PIZZA_SEED, settings: { pricingRule: 'average' } }`.
- **Q2:** o corpo da resposta é `deepEqual` a `quotePizza(catálogo, input)`, em que o catálogo é a resposta do próprio `GET .../catalog`. Não use o fixture da T03, que tem outros UUIDs e outros dados.
- **Isolamento:**
  - com os tenants A e B ambos com catálogo, o `GET` de A não contém nenhum id de B;
  - Q3: um quote no host de A com o `flavorId` de B devolve a mesma resposta (status, `code` e `details` iguais, salvo o id ecoado) que um UUID aleatório.
- **Details:** um quote da Média com 3 sabores → `422`, `code: 'too_many_flavors'` e `details: [{ path: 'maxFlavors', issue: '2' }]`; o `ApiError` do api-client lê essa resposta sem cair em `invalid_response` (um teste do service ou de rota basta, com o `toApiError` de `packages/api-client`).
- **Tenant com dados inativos:** um sabor inativo não aparece no `GET`, e um quote com ele dá `422 flavor_not_found`. O mesmo vale para um tamanho inativo, com `size_not_found`.
- **Catálogo vazio:** um tenant da fábrica sem seed de catálogo recebe `200` com listas vazias e `settings` padrão. (O `nonna-verde` do `dev:seed` agora tem catálogo; o caso vazio é só do teste.)
- **Nenhum aninhamento:** os testes rodam com o pool `max: 1` (6.1 da 000). Um aninhamento vira timeout e reprova.
- O teste que percorre as rotas registradas (Z1) continua verde: as rotas novas declaram `public: true`.

## Fora do escopo

Rotas do admin e permissões `catalog.*` (001b), montador (001c), limite de requisições (em aberto, T15b da 000).
