# T14 — API do admin: tamanhos e faixas de preço

> Spec 001: seções 6.2 (sizes e tiers), 6.3, 6.5 (`prices_incomplete`, `catalog_limit_reached`), decisões 59 e 61 · Spec 000: 10.3, 10.4, 6.4 (concorrência) · Depende de: T13

## Objetivo

O admin cria e edita tamanhos e faixas. Ativar um tamanho e gravar os preços de uma faixa respeitam a regra dos preços completos (6.3). Esta tarefa cria a trava e a função de checagem que a T15 reaproveita.

## Arquivos

```
apps/api/src/modules/pizza-catalog/pizza-catalog.routes.ts       + 4 rotas
apps/api/src/modules/pizza-catalog/pizza-catalog.service.ts      + createSize, updateSize, createTier, updateTier
apps/api/src/modules/pizza-catalog/pizza-catalog.prices.ts       novo: lockCatalogPrices, assertCoversActiveSizes, missingPricesForSize (abaixo)
apps/api/src/modules/pizza-catalog/pizza-catalog.repository.ts   + funções por entidade (abaixo)
apps/api/src/modules/pizza-catalog/pizza-catalog.mapper.ts       já tem toPizzaSize e toPriceTier (T13)
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.routes.test.ts           + entradas na ENDPOINTS
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.staff-isolation.test.ts  + entradas na BY_ID
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.sizes-tiers.test.ts      novo
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.concurrency.test.ts      novo
```

Repositório, por entidade: `countSizes`, `insertSize`, `findSize`, `updateSize(tx, id, version, changes)`, `countTiers`, `insertTier`, `findTier` (com os preços), `updateTier(tx, id, version, changes)`, `replaceTierPrices(tx, tierId, prices)`, `listActiveSizeIds`, `listSizeIds`. O `insertPizzaCatalog` da T04 continua como está (ajuste 2 do README).

## Rotas

| Rota | Permissão | Body | Resposta |
|---|---|---|---|
| `POST /staff/pizza/sizes` | `catalog.manage` | `CreatePizzaSizeInput` | `201 PizzaSize`, inativo, `version: 1` |
| `PATCH /staff/pizza/sizes/:sizeId` | `catalog.manage` | `UpdatePizzaSizeInput` | `200 PizzaSize` |
| `POST /staff/pizza/tiers` | `catalog.manage` | `CreatePriceTierInput` | `201 PriceTier` |
| `PATCH /staff/pizza/tiers/:tierId` | `catalog.manage` | `UpdatePriceTierInput` | `200 PriceTier` |

## Regras

**Edição com `version`:** igual ao `updateUnit`. O `update` filtra por `id` e `version`, faz `version + 1` e `updated_at = now()`. Nenhuma linha → `findX`: existe → `409 version_conflict`; não existe (ou é de outro tenant) → `404 not_found`. Com `prices` no `PATCH` da faixa, o `version` da faixa sobe do mesmo jeito (6.2), na mesma transação da troca dos preços.

**Limite (6.2):** na criação, `countX(tx) >= 200` → `422 catalog_limit_reached`. A contagem inclui os inativos. Sem trava para o limite: duas criações simultâneas podem chegar a 201, e isso é aceito no MVP.

**Preços dentro do body (decisão 59):** um `sizeId` de `prices` que não é tamanho do tenant (inexistente ou de outro tenant) → `422 size_not_found`, com `details: [{ path: 'sizeId', issue: '<id>' }]`. Preço de tamanho **inativo** é aceito e gravado.

**Preços completos (6.3), com `details` no formato da 000 (ajuste 6 do README):**

| Quando | Checagem | Erro |
|---|---|---|
| `PATCH` de tamanho com `active: true`, e o tamanho estava inativo | toda faixa e todo item **ativo** (de qualquer grupo, ativo ou não) têm preço nesse tamanho | `422 prices_incomplete`, `details`: um `{ path: 'tierId', issue }` por faixa sem preço e um `{ path: 'itemId', issue }` por item sem preço; faixas antes, por `(sort, name)`; itens depois, na ordem do grupo e, dentro dele, por `(sort, name)` |
| `POST` de faixa | `prices` cobre todo tamanho ativo | `422 prices_incomplete`, `details`: um `{ path: 'sizeId', issue }` por tamanho ativo sem preço, por `(sort, name)` |
| `PATCH` de faixa com `prices` | o mesmo: a troca substitui todos os preços, então não pode deixar um tamanho ativo sem preço (ajuste 7 do README) | igual |

Ponha essas regras em `pizza-catalog.prices.ts`, com estas assinaturas, para a T15 usar nos itens:

```ts
/** Serializa, por tenant, as gravações que mexem em preço ou em tamanho ativo (abaixo). */
export function lockCatalogPrices(tx: TenantTx): Promise<void>;
/** Lança size_not_found ou prices_incomplete. */
export function assertCoversActiveSizes(tx: TenantTx, prices: readonly SizePrice[]): Promise<void>;
/** Para ativar um tamanho: faixas e itens ativos sem preço nele. */
export function missingPricesForSize(tx: TenantTx, sizeId: string): Promise<ErrorDetail[]>;
```

**Trava:** sem ela, ativar um tamanho e criar uma faixa sem preço nesse tamanho, ao mesmo tempo, podem passar os dois (cada um lê antes de o outro gravar). `lockCatalogPrices` faz `select pg_advisory_xact_lock(hashtextextended('pizza-catalog-prices:' || tenant_id, 0))`: uma trava por tenant, solta no fim da transação, que serializa essas gravações sem tabela nova. Ela não depende de nenhuma linha, então vale também para o tenant que ainda não tem tamanho (um `for update` nas linhas de `pizza_sizes` não travaria nada nesse caso). Chame no começo da transação de: ativar tamanho, criar faixa, `PATCH` de faixa com `prices` e, na T15, criar item, `PATCH` de item com `prices` e reativar item. Criar tamanho não precisa da trava: ele nasce inativo.

Desativar um tamanho não tem checagem.

## Critérios de aceite

**`pizza-catalog.sizes-tiers.test.ts`**, com `staffSetup()` (seed da 7.1):

- `POST sizes` → `201`, `active: false`, `version: 1`, `diameterCm: null` quando omitido; `PizzaSize.strict()` aceita.
- CRUD com `409`: `PATCH` de tamanho e de faixa com `version` velho → `409 version_conflict`; com o certo → `200` e `version + 1`.
- `PATCH` com um UUID que não existe → `404 not_found`.
- **Bloqueio 1 de 6.3:** cria a "Família", tenta ativar → `422 prices_incomplete`, com `details` listando as 3 faixas e as 5 opções do seed, nessa ordem. Grava os preços que faltam (`PATCH` das faixas; os das opções, direto no banco, porque as rotas de item são da T15) e ativa → `200`. O catálogo público passa a ter 5 tamanhos.
- Ativar um tamanho que já está ativo não checa preço (`200` mesmo com uma faixa sem preço nele, montada à mão).
- Um item **inativo** sem preço não bloqueia a ativação.
- **Bloqueio 2 de 6.3:** `POST tiers` sem o preço da Gigante → `422 prices_incomplete`, `details: [{ path: 'sizeId', issue: <id da Gigante> }]`. Com os 4 → `201`, `PriceTier.strict()` aceita, preços na ordem dos tamanhos.
- `POST tiers` com preço de um tamanho inativo, além dos 4 ativos → `201`, e o preço inativo aparece no `GET .../catalog` do admin, mas não no público.
- `PATCH tiers` com `prices` sem a Média → `422 prices_incomplete`; os preços antigos continuam (a transação desfez tudo).
- `PATCH tiers` com `prices` completos → os preços antigos somem e os novos valem no quote público (Q2 com o preço novo).
- `prices` com um `sizeId` de outro tenant → `422 size_not_found`, com a mesma resposta (status, `code`, `details` salvo o id) que um UUID aleatório.
- `catalog_limit_reached`: com 200 tamanhos gravados pelo `insertPizzaCatalog` num tenant sem seed, o `POST sizes` → `422`. O mesmo para faixas.

**`pizza-catalog.concurrency.test.ts`** (no molde de `units.concurrency.test.ts`, pool `max: 10`, várias rodadas): em cada rodada, cria um tamanho inativo e dispara ao mesmo tempo "ativar esse tamanho" e "criar uma faixa com preço só para os tamanhos já ativos". Exatamente um dos dois dá certo, e o outro recebe `422 prices_incomplete`. Ao fim, nenhum tamanho ativo fica sem preço em nenhuma faixa.

**Matrizes:** as 4 rotas entram na `ENDPOINTS` (corpos válidos para o seed: o `POST tiers` leva os 4 preços ativos; o `PATCH` de tamanho troca o `name`) e as 2 de `:id` entram na `BY_ID`. Isolamento: `PATCH` com o id de um tamanho ou de uma faixa de B, pelo dono de A → `404 not_found`, e o registro de B não muda.

## Fora do escopo

Sabores, grupos e opções (T15). Tela (T16, T17).
