# T13 — API do admin: catálogo completo e configurações

> Spec 001: seções 6.2 (`GET .../catalog`, `GET` e `PUT .../settings`), 6.4, 4 (padrões de `pizza_settings`), 10 (aceite da 001b) · Spec 000: 10.3, 10.4, 15 (Z1–Z3), 17 · Depende de: T12 (revisada), T05

## Objetivo

O admin lê o catálogo inteiro do tenant, inclusive os inativos, e lê e grava as configurações da pizzaria. Esta tarefa também cria as duas matrizes de teste (papel × endpoint e isolamento) que a T14 e a T15 vão completar.

## Arquivos

```
apps/api/src/modules/pizza-catalog/pizza-catalog.routes.ts         novo: registerPizzaCatalogRoutes
apps/api/src/modules/pizza-catalog/pizza-catalog.service.ts        + getStaffCatalog, getSettings, putSettings
apps/api/src/modules/pizza-catalog/pizza-catalog.repository.ts     + loadFullCatalog, findSettings, insertSettings, updateSettings
apps/api/src/modules/pizza-catalog/pizza-catalog.mapper.ts         + toPizzaSize, toPriceTier, toPizzaFlavor, toOptionGroup, toOptionItem, toPizzaSettings, toStaffCatalog
apps/api/src/modules/pizza-catalog/index.ts                        + registerPizzaCatalogRoutes
apps/api/src/app.ts                                                registra as rotas do admin, ao lado de registerUnitsRoutes
apps/api/src/modules/pizza-catalog/__tests__/fixtures.ts           + staffSetup, signInMember (abaixo)
apps/api/src/platform/auth/__tests__/helpers.ts                   RequestOptions.method ganha 'PUT' (só o tipo; o resto já funciona)
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.routes.test.ts      novo
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.staff-isolation.test.ts   novo
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.settings.test.ts    novo
```

Referência: `modules/units/` inteiro (rotas, service, mapper e os três testes). A regra `module-internals-are-private` vale também para os testes: **não importe** `modules/units/__tests__/fixtures.ts`. Copie o `signInMember` para as fixtures do catálogo, sem o `grantUnits` (o catálogo não tem escopo de unidade, decisão 61).

## Rotas

Em `pizza-catalog.routes.ts`, no molde de `units.routes.ts` (mesmo `serviceContext(c)`):

| Rota | Permissão | Service | Resposta |
|---|---|---|---|
| `GET /staff/pizza/catalog` | `catalog.read` | `getStaffCatalog(ctx)` | `200 StaffPizzaCatalog` (o objeto direto, sem `{ items }`) |
| `GET /staff/pizza/settings` | `catalog.read` | `getSettings(ctx)` | `200 PizzaSettings` |
| `PUT /staff/pizza/settings` | `catalog.manage` | `putSettings(ctx, body)` | `200 PizzaSettings` |

O `PUT` recebe `PutPizzaSettingsInput`. O `app.ts` já aplica `noStore`, `originGuard`, `session` e `tenantContext` em `/staff/*` (`app.use`), então as três rotas herdam tudo sem código novo.

## Service

- `getStaffCatalog`: um `withTenant`, `repo.loadFullCatalog(tx)`, `toStaffCatalog(rows)`.
- `getSettings`: sem linha → `{ pricingRule: 'highest', fractionOptionPricing: 'full', allowMixedCategories: true, version: 0, createdAt: null, updatedAt: null }`. Ponha esses padrões numa constante do mapper e use a mesma no `toStaffCatalog`. O `loadActiveCatalog` da T05 já tem os padrões: se estiverem soltos lá, passe a usar a mesma constante.
- `putSettings(ctx, { version, ...values })`:
  - `version = 0` → `insert ... on conflict (tenant_id) do nothing returning *`. Nada voltou: a linha já existe → `AppError('version_conflict')`.
  - `version > 0` → `update ... set ..., version = version + 1, updated_at = now() where tenant_id = ? and version = ? returning *`. Nada voltou → `AppError('version_conflict')`. Não há `404` para configurações: sem linha e com `version > 0` também é `409`.

## Repositório: `loadFullCatalog(tx)`

Igual ao `loadActiveCatalog`, mas **sem nenhum filtro de `active`** e trazendo os preços de todos os tamanhos. Uma consulta por tabela, em sequência, sempre pelo `tx` e com `where tenant_id = tx.tenantId`; listas por `(sort, name)`, com `id` como desempate. Preços ordenados pelo `(sort, name)` do tamanho.

## Mapper

Campo por campo, como o `toUnit`: uma coluna nova não vaza. Datas com `toISOString()`. `toStaffCatalog` aninha os itens nos grupos (`StaffOptionGroup`) e os preços nas faixas e nos itens. Grupo sem item sai com `items: []` (no admin, ao contrário da loja, o grupo vazio aparece).

## Fixtures de teste

```ts
// __tests__/fixtures.ts (acréscimo)
/** Tenant da fábrica, com o DEMO_PIZZA_SEED, e um membro logado com o papel pedido. */
export async function staffSetup(role: Role = 'owner', seed: PizzaCatalogSeed | null = DEMO_PIZZA_SEED)
// → { app, tenantId, cookie, send(method, path, body?) }
```

`send` chama `app.request` com o cookie, como o `ownerSetup` de `units.routes.test.ts`. `staffSetup` reaproveita o `pizzaStore` para criar o tenant e gravar o seed.

## Critérios de aceite

**`pizza-catalog.routes.test.ts`** (no molde do Z2 de `units.routes.test.ts`):

- Uma lista `ENDPOINTS` com as três rotas desta tarefa, cada uma com a permissão de 6.2 e o status de sucesso. Corpos de sucesso: `PUT settings` com `{ version: 0, pricingRule: 'average', fractionOptionPricing: 'full', allowMixedCategories: true }`.
- "A matriz cobre todas as rotas": as rotas registradas que começam com `/staff/pizza` são exatamente as da lista. É este teste que obriga a T14 e a T15 a acrescentarem as suas.
- `it.each(ROLES)`: cada papel recebe o status de sucesso ou `403`, segundo `ROLE_PERMISSIONS`. Cada papel usa um tenant novo, para o `PUT` com `version: 0` não dar `409` no segundo papel.
- `GET .../catalog` com o seed: `StaffPizzaCatalog.parse` aceita o corpo, e nenhum objeto tem campo além do contrato: compare as chaves de cada nível com o helper `keys` de `pizza-catalog.public.test.ts` (Q1), porque `.strict()` não vale para os objetos aninhados; 4 tamanhos, 3 faixas, 8 sabores e 2 grupos, na ordem da 7.1; cada faixa com 4 preços.
- `GET .../catalog` inclui os inativos: depois de desativar um sabor e uma opção direto no banco (pelo `tx`), os dois aparecem, com `active: false`.
- `GET .../catalog` de um tenant sem seed: listas vazias e `settings` com `version: 0`.
- Sem sessão → `401`; `PUT` sem `Origin` → `403` (o `originGuard` vale). Para tirar o header, passe `headers: { origin: undefined }` ao `request` do `authApp`, como os testes de auth fazem.

**`pizza-catalog.settings.test.ts`:**

- `GET` sem linha → padrões com `version: 0` e datas `null`.
- `PUT` com `version: 0` → `200`, `version: 1`; o `GET .../catalog` público (T05) passa a mostrar a regra nova.
- Segundo `PUT` com `version: 0` → `409 version_conflict`.
- `PUT` com `version: 1` → `200`, `version: 2`; de novo com `version: 1` → `409`.
- `PUT` com `version: 3` num tenant sem linha → `409`.

**`pizza-catalog.staff-isolation.test.ts`** (no molde de `units.isolation.test.ts`):

- Uma lista `BY_ID` vazia nesta tarefa, com o teste "todo endpoint com `:id` está na lista" (as rotas registradas sob `/staff/pizza` com `:` no caminho são exatamente as da lista). A T14 e a T15 preenchem.
- Com os tenants A e B, ambos com seed: o `GET .../catalog` do dono de A não contém nenhum id de B (compare os conjuntos de ids das cinco listas, itens e preços inclusive).
- O `PUT settings` de A não muda o `GET settings` de B.

`npm run test`, `lint`, `typecheck` e `format:check` verdes; Z1 (rotas declaram permissão) continua verde.

## Fora do escopo

Criação e edição de tamanhos, faixas, sabores, grupos e opções (T14, T15). Nada de eventos (6.6).
