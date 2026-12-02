# T06b — Módulo `catalog-availability`: esgotar, modo e permissão

> Spec [004](../004-catalogo-geral.md): seção 9.3, D7, D8, decisões 88 e 89 · Depende de: T06a · Modelo: Sonnet · **Revisão Opus: sim**

## Objetivo

O atendente, a cozinha, o gerente e o dono passam a marcar e desmarcar "esgotado" em sabores, opções de pizza, produtos, variações e opções de produto. O dono e o gerente escolhem se o esgotado volta sozinho às 05:00 (`next_day`) ou só quando alguém reativa (`manual`).

## O relógio (ajuste em relação à spec 9.3)

A spec diz para calcular a D8 com o `Clock` injetado. **Aqui o relógio é o do banco:**

- o service lê `select now()` na mesma transação;
- e passa esse instante para a função pura `soldOutUntil(now, mode)`.

O motivo: toda leitura do esgotado já usa o `now()` do banco (T03, T04 e T06a). Nos testes da API, o `Clock` está parado em 01/01/2026, e um esgotado gravado com ele já nasceria vencido. O ajuste está registrado no [README](README.md).

## Arquivos

```
packages/contracts/src/catalog.ts                  novo
packages/contracts/src/index.ts                    + export * from './catalog.js'
packages/contracts/src/authz.ts                    + 'catalog.toggle_availability'
packages/contracts/test/catalog.test.ts            novo
apps/api/src/modules/catalog-availability/index.ts
apps/api/src/modules/catalog-availability/catalog-availability.routes.ts
apps/api/src/modules/catalog-availability/catalog-availability.service.ts
apps/api/src/modules/catalog-availability/catalog-availability.repository.ts    catalog_settings e o now()
apps/api/src/modules/catalog-availability/sold-out-until.ts                     função pura
apps/api/src/modules/catalog-availability/__tests__/sold-out-until.test.ts
apps/api/src/modules/catalog-availability/__tests__/catalog-availability.test.ts
apps/api/src/modules/catalog-availability/__tests__/catalog-availability.routes.test.ts
apps/api/src/modules/pizza-catalog/index.ts               + setFlavorSoldOut, setOptionItemSoldOut
apps/api/src/modules/pizza-catalog/pizza-catalog.repository.ts   + as duas gravações
apps/api/src/modules/product-catalog/index.ts             + setProductSoldOut, setVariantSoldOut, setProductOptionItemSoldOut
apps/api/src/modules/product-catalog/product-catalog.repository.ts   + as três gravações
apps/api/src/app.ts                                       + registerCatalogAvailabilityRoutes
docs/domains/produtos.md e docs/domains/catalogo.md       o esgotado
```

O molde do módulo é o [`units`](../../../apps/api/src/modules/units/index.ts) para a forma, e o `getSettings`/`putSettings` da pizza para as configurações.

## Contratos (`catalog.ts`)

```ts
// Esgotado e configurações do catálogo (spec 004, 9.3; decisões 88 e 89).
import { z } from 'zod';
import { inputVersionOrNew } from './version.js';

export const SoldOutMode = z.enum(['next_day', 'manual']);
export type SoldOutMode = z.infer<typeof SoldOutMode>;

export const AvailabilityTarget = z.enum([
  'pizza_flavor',
  'pizza_option',
  'product',
  'product_variant',
  'product_option',
]);
export type AvailabilityTarget = z.infer<typeof AvailabilityTarget>;

export const SetAvailabilityInput = z.object({
  target: AvailabilityTarget,
  id: z.uuid(),
  soldOut: z.boolean(),
});
export type SetAvailabilityInput = z.infer<typeof SetAvailabilityInput>;

/** A resposta: o esgotado como ficou gravado. until null com soldOut = até reativar. */
export const AvailabilityResult = z.object({
  target: AvailabilityTarget,
  id: z.uuid(),
  soldOut: z.boolean(),
  until: z.iso.datetime().nullable(),
});
export type AvailabilityResult = z.infer<typeof AvailabilityResult>;

/** version 0 = sem linha: vale o padrão next_day. */
export const CatalogSettings = z.object({
  soldOutMode: SoldOutMode,
  version: z.number().int().min(0),
  createdAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime().nullable(),
});
export type CatalogSettings = z.infer<typeof CatalogSettings>;

export const PutCatalogSettingsInput = z.object({
  version: inputVersionOrNew,
  soldOutMode: SoldOutMode,
});
export type PutCatalogSettingsInput = z.infer<typeof PutCatalogSettingsInput>;
```

O nome `AvailabilityResult` evita conflito com o `Availability` (`{ soldOut, until }`) da T04.

**`authz.ts`:** `'catalog.toggle_availability'` entra no fim de `PERMISSIONS` e na lista de owner, manager, attendant e kitchen (decisão 89). Os testes que derivam as expectativas de `ROLE_PERMISSIONS` continuam passando sozinhos. Se algum teste lista as permissões à mão, atualize a lista e registre no relatório.

## `sold-out-until.ts`

```ts
// Até quando vale um esgotado (spec 004, D8). Função pura: o instante vem do banco.
import type { SoldOutMode } from '@foodflow/contracts';

/** Fuso fixo até a spec 005 trazer o da loja (decisão 88). */
const ZONE = 'America/Sao_Paulo';
const RESET_HOUR = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Quantos minutos o relógio local está à frente do UTC naquele instante (negativo no Brasil). */
function offsetMinutes(at: Date): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ZONE,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  const localAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
  );
  // Os segundos não entram no formato: compara com o instante truncado no minuto.
  const atMinute = Math.floor(at.getTime() / 60_000) * 60_000;
  return (localAsUtc - atMinute) / 60_000;
}

/** next_day: as próximas 05:00 locais estritamente depois de now. manual: null (até reativar). */
export function soldOutUntil(now: Date, mode: SoldOutMode): Date | null {
  if (mode === 'manual') return null;
  const offset = offsetMinutes(now) * 60_000;
  const local = new Date(now.getTime() + offset); // o relógio local, lido como se fosse UTC
  let reset =
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), RESET_HOUR) - offset;
  if (reset <= now.getTime()) reset += DAY_MS;
  return new Date(reset);
}
```

## Gravações nos dois módulos

Cada função recebe `(tx: TenantTx, id: string, soldOut: boolean, until: Date | null)`. Ela grava `sold_out = soldOut`, `sold_out_until = soldOut ? until : null` e `updated_at = now()`, filtrando por `tenantId` e `id`, e **não mexe no `version`** (decisão 89). Devolve `true` se achou a linha e `false` se não achou. Item inativo pode ser marcado.

| Módulo | Função exportada no `index.ts` | Tabela |
|---|---|---|
| `pizza-catalog` | `setFlavorSoldOut` | `pizza_flavors` |
| `pizza-catalog` | `setOptionItemSoldOut` | `option_items` |
| `product-catalog` | `setProductSoldOut` | `products` |
| `product-catalog` | `setVariantSoldOut` | `product_variants` |
| `product-catalog` | `setProductOptionItemSoldOut` | `product_option_items` |

A dependência vai só do `catalog-availability` para os dois. Eles **não** importam o módulo novo.

## Service e rotas

```ts
const TARGETS = {
  pizza_flavor: { write: setFlavorSoldOut, notFound: 'flavor_not_found' },
  pizza_option: { write: setOptionItemSoldOut, notFound: 'option_not_found' },
  product: { write: setProductSoldOut, notFound: 'product_not_found' },
  product_variant: { write: setVariantSoldOut, notFound: 'variant_not_found' },
  product_option: { write: setProductOptionItemSoldOut, notFound: 'option_not_found' },
} as const;
```

`setAvailability(ctx, input)`, dentro de um `withTenant`:

1. Lê `now` com `select now()` e o modo no `catalog_settings` (sem linha = `next_day`).
2. `until = input.soldOut ? soldOutUntil(now, mode) : null`.
3. Chama o `write` do alvo. Se ele devolver `false` → `AppError(notFound)` (`422`, decisão 59).
4. Responde `{ target, id, soldOut, until: until?.toISOString() ?? null }`.

`getCatalogSettings` e `putCatalogSettings` seguem o molde do `getSettings`/`putSettings` da pizza (`version: 0` cria; senão, precisa bater, ou `409`).

| Rota | Permissão | Sucesso |
|---|---|---|
| `PUT /staff/catalog/availability` | `catalog.toggle_availability` | 200 `AvailabilityResult` |
| `GET /staff/catalog/settings` | `catalog.read` | 200 `CatalogSettings` |
| `PUT /staff/catalog/settings` | `catalog.manage` | 200 `CatalogSettings` |

## Critérios de aceite

Os critérios B1 a B10 e A15 estão na [seção 14.2 da spec](../004-catalogo-geral.md).

**`sold-out-until.test.ts`** (instantes em UTC; Brasília é UTC−3):

| # | `now` | Esperado |
|---|---|---|
| B1 | `2026-12-03T02:00:00Z` (23:00 de 02/12) | `2026-12-03T08:00:00Z` |
| B2 | `2026-12-03T06:00:00Z` (03:00 de 03/12) | `2026-12-03T08:00:00Z` |
| B3 | `2026-12-03T08:00:00Z` (05:00 em ponto) | `2026-12-04T08:00:00Z` |
| B3b | `2026-12-03T07:59:59Z` (04:59:59) | `2026-12-03T08:00:00Z` |
| B4a | Modo `manual` | `null` |

**`catalog-availability.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| B4 | Modo `manual` e esgotar o Pudim | `soldOut: true` e `until: null`. O catálogo público mostra esgotado |
| B5 | Esgotar e depois pôr o `sold_out_until` no passado por `UPDATE` | Volta sozinho: `soldOut: false` no público e no admin |
| B6 | Desmarcar | `sold_out` `false` e `sold_out_until` `null` no banco |
| B7 | Esgotar a Coca-Cola | O `version` não muda e o `updated_at` muda |
| B9 | Esgotar com o id de outro tenant, em cada um dos 5 alvos | `422`, com o código da tabela `TARGETS` |
| B10 | Esgotar no modo `next_day`, trocar para `manual` | O item continua com o mesmo `until` |
| B14 | Cada um dos 5 alvos, esgotado pela rota | O catálogo certo (público de pizza ou de produtos) mostra esgotado |
| B15 | Modo `next_day`, esgotar agora | `until` > agora e ≤ agora + 24 h |
| A15 | Grupo obrigatório com uma opção só: esgotar a opção | `200` (D5 não conta esgotado). O produto deixa de ser pedível: `isOrderable` dá `false` sobre o catálogo público |
| S1 | `GET /settings` sem linha | `next_day`, `version: 0` |
| S2 | `PUT /settings` com `version: 0`, depois com a versão antiga | `200` · `409` |

**`catalog-availability.routes.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| B8 | Matriz papel × rota das 3 rotas de `/staff/catalog`, no molde do Z2, com o teste "a matriz cobre todas as rotas" | owner, manager, attendant e kitchen esgotam; courier recebe `403`. Só owner e manager mudam o modo |
| R1 | Sem cookie | `401` |

**Contratos (`catalog.test.ts`):** `SetAvailabilityInput` com `target` desconhecido é recusado. `PutCatalogSettingsInput` com `soldOutMode: 'forever'` é recusado.

**Mais:**

- Todos os testes atuais passam sem mudança, a não ser uma lista de permissões escrita à mão (ver `authz.ts`).
- `npm run depcruise`: o `catalog-availability` importa os outros dois só pelo `index.ts`.
- Os docs `produtos.md` e `catalogo.md` explicam:
  - o esgotado efetivo, os dois modos e a virada às 05:00;
  - o relógio do banco;
  - quem pode esgotar.

## Fora do escopo

- A tela de disponibilidade do admin: T10.
- O montador e a loja mostrarem o esgotado: T07 e T08.
- Fuso por loja: spec 005.

## Ao terminar

Relatório da etapa 5, com:

- os critérios B1 a B10 (com B3b e B4a), B14, B15, A15, S1, S2, B8 e R1, um a um;
- os testes de permissão que precisaram mudar, se algum;
- qualquer desvio, com o motivo.

Commit local, sem push.
