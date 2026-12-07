# `pedidos/cupom` — Cupom na prévia, no envio e na loja

> Spec [008](../008-cupons.md): seções 4.1, 6, 7 e 11; decisões 135 a 139 e 142 · Depende de: `cupons/api-admin` · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/pedidos-cupom` · Commit: `feat(pedidos): cupom na prévia, no envio e na loja (pedidos/cupom)`
> Escrita contra a branch `feat/cupons-api-admin` (`76f5d45`). Confira a `main` antes de começar: a `cupons/api-admin` precisa estar nela.

## Objetivo

O cupom passa a valer no pedido:
- a prévia pública responde se um código vale;
- o envio confere o cupom dentro do `placeInTx`, com a trava da decisão 136, e grava o retrato (`coupon_id`, `coupon_code`, `discount_cents`);
- o `PublicStore` ganha o `featuredCoupon`;
- o `PublicOrder` e o `StaffOrder` ganham o código e o desconto.

Nenhuma tela muda. A loja e o painel usam os campos novos nas tarefas 6 e 7.

## Arquivos

```
packages/contracts/src/coupon-code.ts                       novo: o CouponCode sai do coupons.ts (sem ciclo)
packages/contracts/src/coupons.ts                           importa e reexporta o CouponCode
packages/contracts/src/orders.ts                            PlaceOrderInput.couponCode; PublicOrder.couponCode e discountCents
packages/contracts/src/units.ts                             PublicStore.featuredCoupon
apps/api/src/modules/coupons/coupons.rules.ts               novo: a conferência de 4.1
apps/api/src/modules/coupons/coupons.repository.ts          + busca por código, usos do telefone, primeiro pedido, divulgado
apps/api/src/modules/coupons/coupons.mapper.ts              + toPublicCoupon
apps/api/src/modules/coupons/coupons.public.service.ts      novo: a prévia
apps/api/src/modules/coupons/coupons.public.routes.ts       novo
apps/api/src/modules/coupons/index.ts                       + applyCoupon, findFeaturedCoupon, registerCouponsPublicRoutes
apps/api/src/modules/orders/orders.service.ts               a conferência no placeInTx e o total com desconto
apps/api/src/modules/orders/orders.repository.ts            PublicOrderRow e o select com coupon_code e discount_cents
apps/api/src/modules/orders/orders.public.mapper.ts         + couponCode, discountCents
apps/api/src/modules/orders/orders.staff.mapper.ts          + couponCode, discountCents
apps/api/src/modules/units/units.service.ts                 featuredCoupon no getPublicStore
apps/api/src/app.ts                                         rotas públicas do cupom e o middleware da prévia
packages/api-client/src/public.ts                           + checkCoupon
apps/api/src/modules/coupons/__tests__/coupons.public.test.ts   novo (C1 a C9)
apps/api/src/modules/orders/__tests__/orders.coupon.test.ts     novo (E1 a E11)
apps/api/src/modules/orders/__tests__/orders.concurrency.test.ts  + E12
```

Mais os testes e as fixtures da lista "Testes que mudam".

## Contratos

**Sem ciclo de import.** O `coupons.ts` importa o `CustomerPhone` do `orders.ts`. Se o `orders.ts` importar o `CouponCode` do `coupons.ts`, os dois arquivos se importam, e um deles lê a constante do outro antes de ela existir. Por isso o `CouponCode` vai, sem mudar nada, para o `coupon-code.ts`:

```ts
// packages/contracts/src/coupon-code.ts
// O código do cupom (C1). Arquivo próprio: o orders.ts e o coupons.ts usam, e um não importa o outro.
import { z } from 'zod';

/** C1: tira todo espaço e põe em maiúsculas antes de validar. */
export const CouponCode = z
  .string()
  .transform((v) => v.replace(/\s+/g, '').toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{3,20}$/));
export type CouponCode = z.infer<typeof CouponCode>;
```

No `coupons.ts`, troque a definição por `import { CouponCode } from './coupon-code.js';` e `export { CouponCode } from './coupon-code.js';`. O `index.ts` não muda: ele já exporta o `coupons.ts`.

- `PlaceOrderInput` ganha `couponCode: CouponCode.optional()`.
- `PublicOrder` ganha `couponCode: z.string().nullable()` e `discountCents: cents`, logo depois de `deliveryFeeCents`. O `StaffOrder` herda os dois (é `PublicOrder.omit(...)`).
- `PublicStore` ganha `featuredCoupon: PublicCoupon.nullable()`. O `units.ts` importa do `coupons.ts`, e isso não fecha ciclo.

## A conferência (`coupons.rules.ts`)

A ordem e os códigos são os da tabela 4.1 da spec. A conferência para no primeiro que falha.

```ts
/** Quem confere: a prévia sem trava; o envio com trava e com o subtotal. */
export interface CouponCheck {
  code: string;
  /** Data local do restaurante ('YYYY-MM-DD'), de localDate. */
  today: string;
  /** Sem telefone, a 5 e a 6 não rodam (prévia sem telefone). */
  phone?: string;
  /** Só no envio: trava a linha do cupom antes de contar os usos (decisão 136). */
  lock: boolean;
}
```

1. `repo.findByCode(tx, code, { lock })`: o cupom com esse `code`, não arquivado e ativo. Com `lock`, usa `for update`. Não achou → `AppError('coupon_not_found')`. Pausado, arquivado e inexistente dão a mesma resposta (seção 11).
2. `startsOn` depois de `today` → `AppError('coupon_not_started', [{ path: 'startsOn', issue: startsOn }])`. A loja monta "vale a partir de dd/mm" com o `issue`.
3. `endsOn` antes de `today` → `coupon_expired`.
4. `maxUses` e `countUses` (a função da `cupons/api-admin`) `>= maxUses` → `coupon_exhausted`.
5. Com `phone` e `maxUsesPerPhone`: os pedidos do telefone com esse cupom, fora `rejected` e `cancelled`, `>= maxUsesPerPhone` → `coupon_phone_limit`.
6. Com `phone` e `firstOrderOnly`: o telefone tem algum pedido no tenant, com ou sem cupom, fora `rejected` e `cancelled` (C6) → `coupon_first_order_only`. A busca usa o `orders_customer_phone_idx`.

Devolve a linha do cupom. A regra 7 (mínimo) é da `couponDiscount`, só no envio.

As duas contagens por telefone ficam no `coupons.repository.ts`, ao lado do `countUses`. Os dois `status not in ('rejected', 'cancelled')` usam a mesma constante.

## O que o módulo `coupons` exporta

```ts
// index.ts
export { registerCouponsRoutes } from './coupons.routes.js';
export { registerCouponsPublicRoutes } from './coupons.public.routes.js';
export { applyCoupon, findFeaturedCoupon } from './coupons.public.service.js';
```

**`applyCoupon(tx, { code, phone, subtotalCents, now, timeZone })`**, para o `placeInTx`:
- roda a conferência com `lock: true` e `today = localDate(now, timeZone)`;
- depois, `couponDiscount(toRule(row), subtotalCents)`;
- `ok: false` → `AppError('coupon_min_order', [{ path: 'minOrderCents', issue: String(rule.minOrderCents) }])`, no molde do `below_min_order`;
- devolve `{ couponId, code, discountCents }`.

**`findFeaturedCoupon(tx, now, timeZone)`**, para o `getPublicStore`: o cupom com `featured`, que passa de 1 a 4, como `PublicCoupon`, ou `null` (decisão 142). A 5 e a 6 não rodam: a faixa não sabe quem é o cliente (seção 7). Nada de trava.

**`checkCoupon({ host, ip, clock }, input)`**, a prévia:
1. `resolvePublicTenant(host)`.
2. Throttle por IP, 30 por hora: `throttle.reserveCharges([{ key: \`coupon_check_ip:${ip}\`, limit: 30, windowSeconds: 60 * 60 }], clock.now())`. Estourou → `429 too_many_attempts`, que o `reserveCharges` já lança.
3. `tenantTimeZone(tenantId)`, antes do `withTenant`.
4. No `withTenant`, a conferência de 1 a 6 sem trava, com `today` do `clock.now()`. Devolve o `toPublicCoupon(row)`.

`toPublicCoupon(row)` no mapper: `{ code, rule: toRule(row), firstOrderOnly, endsOn }`.

## Rota da prévia

```ts
// coupons.public.routes.ts, no molde do orders.public.routes.ts
route(
  app,
  { method: 'post', path: '/public/stores/by-host/:host/coupons/check', public: true },
  { params: PublicHostParams, body: CheckCouponInput },
  async (c, { params, body }) =>
    c.json(await checkCoupon({ host: params.host, ip: normalizeIp(clientIp(c)), clock: c.get('clock') }, body)),
);
```

No `app.ts`: `registerCouponsPublicRoutes(app)` junto das públicas. A prévia leva o telefone, então ganha o mesmo middleware do envio, ao lado da linha do `/orders`:

```ts
app.use('/public/stores/by-host/:host/coupons/check', noStore, storeOriginGuard);
```

O teste C1 manda o `Origin` do host, como o `fixtures.ts` dos pedidos faz (`origin`).

## No `placeInTx`

Entre o `below_min_order` e o `expectedTotalCents`:

```ts
const coupon = input.couponCode
  ? await applyCoupon(tx, {
      code: input.couponCode,
      phone: input.customer.phone,
      subtotalCents,
      now: conditions.now,
      timeZone,
    })
  : null;
const discountCents = coupon?.discountCents ?? 0;
const totalCents = subtotalCents + feeCents - discountCents;
```

- O `now` é o `conditions.now`, o `now()` da transação: o mesmo instante que decide se a loja está aberta.
- O `order_total_changed`, o `change_too_small` e o Pix já usam o `totalCents`: com a troca acima, usam o total com desconto.
- No `ordersRepo.insert`: `couponId: coupon?.couponId ?? null`, `couponCode: coupon?.code ?? null` e `discountCents`.
- O `nextNumber` continua depois de todas as conferências: um cupom recusado não gasta número (V10).
- A repetição (P14) devolve o pedido gravado antes de chegar aqui: não confere o cupom de novo. Não mude o `placeOrder`.

## Mappers e `PublicStore`

- `PublicOrderRow` e o `select` do `findPublicByTokenHash` ganham `orders.couponCode` e `orders.discountCents`. Os dois mappers passam `couponCode` e `discountCents`.
- No `getPublicStore`, dentro do `withTenant`: `featuredCoupon: await findFeaturedCoupon(tx, now, timeZone)`, com o `now` do `unitsRepo.dbNow(tx)` que a função já lê. O `units` importa do `index.ts` do `coupons`.

## `api-client`

No `public.ts`:

```ts
/** 200 com o cupom, ou ApiError 422 com o motivo (4.1). */
checkCoupon: (host: string, input: z.input<typeof CheckCouponInput>) =>
  request(`${storePath(host)}/coupons/check`, PublicCoupon, { method: 'POST', body: input }),
```

Mais a linha na tabela `ENDPOINTS` e a entrada no `it.each` de "codifica o host na URL", no `endpoints.test.ts`.

## Testes

O cupom de teste nasce direto no banco, com `withTenant` e `tx.insertInto('coupons')`. **Não importe** fixtures de outro módulo, porque o depcruise barra (`module-internals-are-private`):
- o teste do `orders` usa as fixtures do próprio `orders` (`orderStore`, `validOrder`) e grava o cupom no banco;
- o teste do `coupons` usa as fixtures do próprio `coupons` (`insertOrder`) e cria o host com o `tenantDomainsRepo`, como o `appearance.test.ts`.

**Prévia** (`coupons.public.test.ts`):

| # | Caso | Esperado |
|---|---|---|
| C1 | Código `" abc10 "` de um cupom `percent` 10, mínimo 5 000, até `2027-12-31` | `200` com `{ code: "ABC10", rule, firstOrderOnly: false, endsOn: "2027-12-31" }` |
| C2 | (V4) Pausado · arquivado · inexistente · de outro tenant | `422 coupon_not_found` nos quatro, com o mesmo corpo (fora o `requestId`) |
| C3 | (V5) `startsOn` amanhã · `endsOn` ontem, com o relógio em `2027-01-01T02:30Z` e `endsOn: "2026-12-31"` (ainda 31/12 em São Paulo) · o mesmo às `03:00Z` | `coupon_not_started` com `issue` = `startsOn` · `200` · `coupon_expired` |
| C4 | `maxUses` 2 com dois pedidos `pending` · com um `pending` e um `cancelled` | `coupon_exhausted` · `200` |
| C5 | `maxUsesPerPhone` 1, o telefone com um pedido com o cupom · outro telefone · sem telefone | `coupon_phone_limit` · `200` · `200` |
| C6 | (V9) `firstOrderOnly`, telefone com um pedido `completed` sem cupom · só com um `rejected` · sem telefone | `coupon_first_order_only` · `200` · `200` |
| C7 | A ordem de 4.1: pausado e expirado · expirado e esgotado | `coupon_not_found` · `coupon_expired` |
| C8 | Throttle: 31 prévias do mesmo IP | A 31ª dá `429 too_many_attempts` |
| C9 | Sem o `Origin` da loja | A recusa do `storeOriginGuard`, igual à do envio |

**Envio** (`orders.coupon.test.ts`):

| # | Caso | Esperado |
|---|---|---|
| E1 | (V6) Cupom `percent` 10 no Pix, `expectedTotalCents` com o desconto | `201`; no banco, `coupon_id`, `coupon_code: "ABC10"`, `discount_cents = floor(subtotal × 10 / 100)` e `total = subtotal + taxa − desconto`; o `pix_payload` com o total novo |
| E2 | `expectedTotalCents` sem o desconto | `422 order_total_changed`, com o total novo no `issue` |
| E3 | Subtotal abaixo do mínimo do cupom | `422 coupon_min_order` com `issue` = mínimo; nada gravado |
| E4 | (V10) Cupom pausado antes do envio | `422 coupon_not_found`; nada gravado; o próximo pedido sem cupom pega o número seguinte ao último gravado |
| E5 | (V8) Pedido com cupom `maxUses` 1 e depois recusado · cancelado | Um pedido novo com o mesmo cupom grava |
| E6 | (V9) `firstOrderOnly` com o telefone que já tem um pedido | `422 coupon_first_order_only` |
| E7 | (V11) Pedido com 10%; o cupom editado para 20%; o `PublicOrder` e o `StaffOrder` do primeiro | O desconto continua o de 10% |
| E8 | `PublicOrder` (acompanhamento) e `StaffOrder` com cupom · sem cupom | `couponCode: "ABC10"` e o `discountCents` gravado · `couponCode: null` e `discountCents: 0` |
| E9 | Dinheiro com troco menor que o total sem desconto, mas maior que o total com desconto | `201` |
| E10 | Repetição (P14): o primeiro envio com cupom grava; o cupom é pausado; o mesmo envio de novo | `200` com o mesmo pedido |
| E11 | (V12, loja) `PublicStore` com o cupom A divulgado e valendo · A pausado · A expirado · A esgotado · sem divulgado | `featuredCoupon` com o A · `null` · `null` · `null` · `null` |
| E12 | (V7, em `orders.concurrency.test.ts`) `maxUses` 1 e dois envios ao mesmo tempo, com telefones diferentes | Um `201`; o outro `422 coupon_exhausted`; um pedido só com o cupom no banco |

O E12 segue o molde dos testes de concorrência que já existem no arquivo.

### Testes que mudam

Os campos novos de resposta são obrigatórios: quem monta um `PublicOrder`, `StaffOrder` ou `PublicStore` inteiro precisa deles. **A única mudança permitida** nesses arquivos é acrescentar `couponCode: null` e `discountCents: 0` aos pedidos, e `featuredCoupon: null` às lojas. Vale para fixtures tipadas e para os `toEqual` com o objeto inteiro. Candidatos, pelo `grep`:

- `apps/api/src/modules/orders/__tests__/orders.tracking.test.ts`, `orders.checkout.test.ts`, `orders.staff.test.ts`
- `apps/api/src/modules/units/__tests__/units.public.test.ts`
- `apps/admin/src/__tests__/fixtures.ts`
- `apps/loja/src/__tests__/CheckoutPage.test.ts`, `OrderPage.test.ts`, `StorePage.test.ts`, `StorePage.operation.test.ts`, `theme.test.ts`
- `packages/store-core/test/useOrderTracking.test.ts`, `packages/store-core/test/operation.test.ts`, `packages/store-core/testing/catalog-fixture.ts`
- `packages/api-client/__tests__/endpoints.test.ts`, `http.test.ts`

Rode o `typecheck` e o `npm test` para achar os que faltam.

Além disso:
- `apps/api/test/routes.test.ts`: o `MIDDLEWARE_PATHS` ganha `'/api/public/stores/by-host/:host/coupons/check'`.
- `packages/api-client/__tests__/endpoints.test.ts`: as linhas novas de E e o `checkCoupon` no `it.each` do host.

Também rode `npm run e2e`, porque a tarefa mexe no envio do pedido: o fluxo de pedido sem cupom tem que continuar igual. Qualquer outra asserção que precise mudar: pare e relate.

## Fora do escopo

- O campo de cupom no checkout, a linha de desconto e o `422` na loja (`loja/cupom-checkout`).
- A linha do cupom no painel (`admin/desconto-pedido`) e a faixa (`loja/faixa-cupom`).
- O texto "vale a partir de dd/mm": a mensagem do `ERRORS` não muda; a loja monta a frase com o `issue`.

## Ao terminar

Relatório da etapa 5: C1 a C9 e E1 a E12, um a um; a lista exata dos arquivos de "Testes que mudam" e o que entrou em cada; a saída do `npm run e2e`. Confira `git status --short --ignored`. Commit local, sem push.
