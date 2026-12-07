# `cupons/api-admin` — Cadastro de cupons na API

> Spec [008](../008-cupons.md): seções 4 (C1 a C5, C9, C10), 7 (as quatro rotas `/staff/coupons`) e 11; decisões 136, 140 a 143 · Depende de: `cupons/contratos`, `cupons/migration` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/cupons-api-admin` · Commit: `feat(cupons): cadastro de cupons na API (cupons/api-admin)`
> Escrita contra a `main` em `15b000e` (PR #125).

## Objetivo

Criar o módulo `coupons` na API com as quatro rotas do admin: listar (com usos e situação), criar, editar e arquivar. Divulgar é o `featured` do criar e do editar. O `api-client` ganha as quatro funções. A prévia pública, o `featuredCoupon` e o desconto no pedido ficam para a `pedidos/cupom`.

## Arquivos

```
packages/db/package.json                                   db:types com --date-parser string (decisão 143)
packages/db/src/types.ts                                   regenerado: startsOn e endsOn viram string
apps/api/src/platform/db/kysely.ts                         a coluna date volta como string (decisão 143)
packages/contracts/src/coupons.ts                          + CouponIdParams
apps/api/src/modules/coupons/index.ts                      novo
apps/api/src/modules/coupons/coupons.situation.ts          novo: localDate e couponSituation, puras
apps/api/src/modules/coupons/coupons.repository.ts         novo
apps/api/src/modules/coupons/coupons.mapper.ts             novo
apps/api/src/modules/coupons/coupons.service.ts            novo
apps/api/src/modules/coupons/coupons.routes.ts             novo
apps/api/src/modules/coupons/__tests__/fixtures.ts         novo
apps/api/src/modules/coupons/__tests__/coupons.situation.test.ts  novo (S1 a S3)
apps/api/src/modules/coupons/__tests__/coupons.test.ts     novo (A1 a A9)
apps/api/src/modules/coupons/__tests__/coupons.routes.test.ts     novo (A10)
apps/api/src/modules/coupons/__tests__/coupons.isolation.test.ts  novo (A11)
apps/api/src/app.ts                                        registra as rotas
packages/api-client/src/coupons-staff.ts                   novo
packages/api-client/src/index.ts                           espalha o couponsStaffApi
packages/api-client/__tests__/endpoints.test.ts            + 4 linhas na tabela ENDPOINTS (A12)
```

**Módulo de referência:** [`appearance`](../../../apps/api/src/modules/appearance/) (rotas, `serviceContext`, repositório com `TenantTx`, `version_conflict`, fixtures e matriz papel × rota). Para `:id` nas rotas, `units.routes.ts`. O passo a passo está no [guia de módulo novo](../../guides/novo-modulo.md), seções 4 e 6. O teste de isolamento é obrigatório (seção 6 do guia).

## Decisão 143: a coluna `date` volta como string

`coupons.starts_on` e `ends_on` são as primeiras colunas `date` do banco. Hoje o `pg` as devolve como `Date` à meia-noite do fuso do processo, e o `types.ts` diz `Timestamp`. A data pode escorregar um dia ao virar `YYYY-MM-DD`. Decisão: a `date` volta como string `YYYY-MM-DD`, sem conversão, igual ao contrato (`z.iso.date()`). A condutora testou as duas pontas no banco de dev.

1. Em `packages/db/package.json`, o script `db:types` ganha `--date-parser string` (depois de `--camel-case`). Rode `npm run db:types -w @foodflow/db`. O diff do `types.ts` é só `startsOn` e `endsOn`, de `Timestamp | null` para `string | null`. Se mudar mais alguma linha, pare e relate.
2. Em `apps/api/src/platform/db/kysely.ts`, antes do `initDb`:

```ts
// A coluna date volta como 'YYYY-MM-DD', sem passar por Date (decisão 143).
pg.types.setTypeParser(pg.types.builtins.DATE, (value: string) => value);
```

O `timestamptz` não muda: continua `Date`.

## Contrato

No fim de `packages/contracts/src/coupons.ts`:

```ts
export const CouponIdParams = z.object({ couponId: z.uuid() });
```

Nada mais muda no contrato. A situação `archived` da C10 **não** entra no `COUPON_SITUATIONS`: a lista do admin não mostra arquivados, e o arquivar responde `204` (abaixo).

## Rotas

Todas com `permission: 'coupons.manage'` (decisão 140).

| Rota | Entrada | Resposta |
|---|---|---|
| `GET /staff/coupons` | — | `200 StaffCouponList`: os não arquivados do tenant, do mais novo para o mais velho (`created_at desc, id`) |
| `POST /staff/coupons` | `CreateCouponInput` | `201 StaffCoupon` |
| `PATCH /staff/coupons/:couponId` | `CouponIdParams`, `UpdateCouponInput` | `200 StaffCoupon` |
| `POST /staff/coupons/:couponId/archive` | `CouponIdParams`, `ArchiveCouponInput` | `204`, sem corpo (como o `logout` do `auth.routes.ts`) |

## Regras do serviço

**Hoje.** A situação depende da data local do restaurante. Leia o fuso com `tenantTimeZone(ctx.tenantId)` (`platform/db/global-repos/tenant-time-zone.ts`) **antes** do `withTenant`, como o `orders.service.ts`. O instante vem de `ctx.clock.now()`.

**`coupons.situation.ts`** (puro, sem banco):

```ts
/** 'YYYY-MM-DD' no fuso do restaurante. O en-CA formata assim. */
export function localDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** C10, sem o archived. A ordem importa: pausado vence agendado, que vence expirado, que vence esgotado. */
export function couponSituation(
  coupon: { active: boolean; startsOn: string | null; endsOn: string | null; maxUses: number | null },
  uses: number,
  today: string,
): CouponSituation {
  if (!coupon.active) return 'paused';
  if (coupon.startsOn !== null && today < coupon.startsOn) return 'scheduled';
  if (coupon.endsOn !== null && today > coupon.endsOn) return 'expired';
  if (coupon.maxUses !== null && uses >= coupon.maxUses) return 'exhausted';
  return 'active';
}
```

**Usos (decisão 136).** Uso é pedido com o cupom que não está `rejected` nem `cancelled`. Uma query só para a lista inteira: `select coupon_id, count(*) from orders where tenant_id = $1 and coupon_id in (...) and status not in ('rejected', 'cancelled') group by coupon_id`. O `count` volta como string: converta com `Number`. Cupom sem pedido tem `0`. Esta função fica no repositório do `coupons` porque a `pedidos/cupom` vai usar a mesma contagem.

**Mapper.** `toStaffCoupon(row, uses, today)` monta o `StaffCoupon`: `rule` sai de `kind`, `percent`, `amountCents` e `minOrderCents` (passe pelo `CouponRule.parse`, como o `toAppearance` faz com o tema); `situation` sai da `couponSituation`.

**Criar (POST).**
1. Com `featured: true`, primeiro tira o divulgado atual: `update coupons set featured = false, version = version + 1, updated_at = now() where featured` (decisão 142). Depois insere. A ordem importa: o índice `coupons_featured_key` recusaria dois.
2. O `id` sai de `newId()` (`platform/ids.ts`).
3. Código repetido entre os não arquivados: o banco recusa com `23505` no `coupons_code_key`. Traduza para `AppError('coupon_code_taken')` (409). Molde: `isTokenReuse` no `orders.service.ts` (confira `code` e `constraint`).
4. Dois "divulgar" ao mesmo tempo podem bater no `coupons_featured_key` (`23505`): traduza para `version_conflict`.

**Editar (PATCH).** Tudo numa transação:
1. Busca o cupom com `for update`. Não existe, é de outro tenant (o RLS esconde) ou está arquivado → `AppError('not_found')` (404).
2. `version` diferente do gravado → `version_conflict` (409).
3. Junta o gravado com a entrada: o campo ausente fica como está; `rule`, se veio, troca inteira.
4. Confere as datas juntas (só uma veio na entrada, a outra é a gravada): `startsOn > endsOn` → `AppError('validation_failed', [{ path: 'endsOn', issue: 'dates_order' }])` (400).
5. `featured: true` num cupom que não era divulgado → tira o divulgado atual como no criar (o `where` exclui o próprio `id`).
6. Grava com `version + 1` e `updated_at = now()`. O `coupon_code_taken` e o `version_conflict` do `23505` valem aqui também.
7. Pausar e retomar são `active: false` e `active: true`. Não há rota própria.

**Arquivar (POST `/archive`).** Busca com `for update`; não existe ou já arquivado → `not_found`; `version` diferente → `version_conflict`. Grava `archived_at = now()`, `featured = false`, `version + 1`, `updated_at = now()`. Pedidos antigos continuam apontando para o cupom (decisão 141).

**O que fica fora daqui:** a prévia pública, a conferência no envio (4.1) e o `featuredCoupon` do `PublicStore`. O `index.ts` exporta só o `registerCouponsRoutes` por enquanto. A `pedidos/cupom` acrescenta o que precisar.

## `api-client`

`packages/api-client/src/coupons-staff.ts`, no molde do `appearance-staff.ts`:

```ts
// O CouponCode tem transform: a entrada é o lado de entrada do Zod, como o NewProduct do products-staff.ts.
export type NewCoupon = z.input<typeof CreateCouponInput>;
export type CouponChanges = z.input<typeof UpdateCouponInput>;

const base = '/staff/coupons';

listCoupons: () => request(base, StaffCouponList),
createCoupon: (input: NewCoupon) => request(base, StaffCoupon, { method: 'POST', body: input }),
updateCoupon: (id: string, input: CouponChanges) =>
  request(`${base}/${id}`, StaffCoupon, { method: 'PATCH', body: input }),
archiveCoupon: (id: string, input: ArchiveCouponInput) =>
  request(`${base}/${id}/archive`, z.void(), { method: 'POST', body: input }),
```

O `index.ts` exporta `NewCoupon` e `CouponChanges`, junto dos `New*` que já exporta.

## Testes

Os testes da API rodam da raiz (`npx vitest run <caminhos>`), senão dão `initDb não foi chamado`.

**Fixtures** (`__tests__/fixtures.ts`): um tenant com um membro logado, no molde do `appearanceSetup` (sem o disco de imagens), com o papel e o relógio como parâmetros. Para os usos, um `insertOrder(tenantId, couponId, status)` que grava o pedido direto com `withTenant` e `tx.insertInto('orders')`. As colunas obrigatórias e os checks estão no `insertOrder` de [`coupons.constraints.test.ts`](../../../packages/db/__tests__/coupons.constraints.test.ts): com cupom, `coupon_code`, `discount_cents` maior que zero e `total_cents = subtotal − desconto`; `rejected` e `cancelled` pedem `finished_at`. A unidade vem do `createUnitRaw` de `apps/api/test/factories.ts`. **Não importe** fixtures do módulo `orders`: o depcruise barra (`module-internals-are-private`).

| # | Caso | Esperado |
|---|---|---|
| S1 | `localDate`: `2027-01-01T02:30Z` em `America/Sao_Paulo` · `2027-01-01T03:00Z` | `2026-12-31` · `2027-01-01` |
| S2 | `couponSituation`: pausado e fora da validade · antes do início · depois do fim · `uses` igual a `maxUses` · `endsOn` igual a hoje · `startsOn` igual a hoje | `paused` · `scheduled` · `expired` · `exhausted` · `active` · `active` |
| S3 | `couponSituation` sem datas e sem `maxUses`, com 1 000 usos | `active` |
| A1 | (V2) Criar com código `" abc10 "` · outro `"ABC10"` · arquivar o primeiro e criar `"ABC10"` de novo | `201` com `code: "ABC10"`, `version: 1`, `uses: 0`, `situation: "active"` · `409 coupon_code_taken` · `201` |
| A2 | (V3) Criar `fixed` 2 000 com mínimo 2 000 · `percent` 100 · `endsOn` antes de `startsOn` | `400 validation_failed` nos três; nada gravado |
| A3 | Listar com um arquivado e dois ativos | Só os dois, o mais novo primeiro |
| A4 | Datas: criar com `startsOn: "2027-01-31"` e `endsOn: "2027-02-28"` | A resposta e a lista devolvem as mesmas strings; o `startsOn` lido pelo repositório é `string` |
| A5 | Situação pelo relógio, tenant em `America/Sao_Paulo`: `endsOn: "2026-12-31"` com o relógio em `2027-01-01T02:30Z` · em `2027-01-01T03:00Z` | `active` · `expired` |
| A6 | Usos: cupom com `maxUses` 3 e pedidos `pending`, `completed`, `rejected` e `cancelled`; um pedido de outro cupom | `uses: 2`, `situation: "active"`; com mais um `pending`, `uses: 3` e `exhausted` |
| A7 | Editar: `active: false` · `version` velha · só `endsOn` antes do `startsOn` gravado · código igual ao de outro cupom · `rule` trocada de `percent` para `fixed` | `paused` e `version + 1` · `409 version_conflict` · `400 validation_failed` com `path: "endsOn"` · `409 coupon_code_taken` · `200` com a regra nova, sem `percent` gravado |
| A8 | (V12, admin) Criar A divulgado; criar B divulgado · editar A com `featured: true` · editar A com `featured: false` | Só B divulgado, e a `version` de A subiu · só A · nenhum |
| A9 | Arquivar: certo · de novo · `version` velha · `id` que não existe · editar um arquivado · arquivar o divulgado | `204` e some da lista · `404` · `409` · `404` · `404` · `featured` vai a `false` no banco |
| A10 | (V13) Matriz papel × rota: a matriz cobre todas as rotas de `/staff/coupons`; para cada papel, `403` sem `coupons.manage`, e o status de sucesso com ela (`200`, `201` ou `204`) | Atendente, cozinha e entregador: `403` nas quatro |
| A11 | Isolamento: tenant B lista · edita · arquiva um cupom de A · cria o mesmo código de A | Lista vazia · `404` · `404` · `201` |
| A12 | `api-client`: as quatro funções na tabela `ENDPOINTS`, com método, URL, corpo e resposta | O teste "a tabela cobre todas as funções do cliente" passa |

No A10, cada papel precisa de um cupom próprio para o PATCH e o archive (crie direto no banco, com `withTenant`, antes de chamar as rotas).

### Testes que mudam

Só o `endpoints.test.ts` do `api-client`, com linhas novas (nenhuma asserção existente muda). O `routes.test.ts` (Z1) e a matriz do `require-permission.test.ts` passam a cobrir as rotas novas sozinhos. As matrizes de isolamento dos outros módulos filtram pelo próprio prefixo.

O `types.ts` novo só muda as duas colunas do cupom, que nenhum código usa ainda. Se o `typecheck`, o `db:check` ou um teste existente quebrar, pare e relate.

## Fora do escopo

- Prévia pública, conferência no envio, `featuredCoupon` e desconto no pedido (`pedidos/cupom`).
- Telas do admin (`admin/cupons`).
- `docs/domains/cupons.md` (`cupons/aceite`).
- Rota para ler um cupom só, ou para listar arquivados.

## Ao terminar

Relatório da etapa 5: S1 a S3 e A1 a A12, um a um, e o diff do `types.ts`. Confira `git status --short --ignored`: nada de teste ou fixture fora do commit. Commit local, sem push.
