# `cupons/contratos` — Contratos do cupom, regra do desconto e permissão

> Spec [008](../008-cupons.md): seções 3.2 (decisões 135, 139 e 140), 4 (C1 a C3, C8, C10), 4.1, 6 e 12 (V1, V3) · Depende de: nada · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/cupons-contratos` · Commit: `feat(contracts): contratos do cupom e regra do desconto (cupons/contratos)`
> Escrita contra a `main` em `d86c428`, junto com a spec (antes do merge dela).

## Objetivo

Criar em `packages/contracts` o que as outras tarefas da 008 usam: os schemas do cupom, a função pura do desconto (`couponDiscount`), os códigos de erro e a permissão `coupons.manage`. Nada de banco, rota ou tela.

## Arquivos

```
packages/contracts/src/coupons.ts            novo
packages/contracts/src/index.ts              export * from './coupons.js'
packages/contracts/src/errors.ts             códigos novos
packages/contracts/src/authz.ts              coupons.manage
packages/contracts/test/coupons.test.ts      novo
```

## Contrato (`coupons.ts`)

```ts
const cents = z.number().int().min(0);
const minOrderCents = cents.max(10_000_000);

/** C1: tira todo espaço e põe em maiúsculas antes de validar. */
export const CouponCode = z
  .string()
  .transform((v) => v.replace(/\s+/g, '').toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{3,20}$/));

/** C2, C3 e decisão 135. */
export const CouponRule = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('percent'), percent: z.number().int().min(1).max(99), minOrderCents }),
    z.object({ kind: z.literal('fixed'), amountCents: z.number().int().min(1).max(100_000), minOrderCents }),
  ])
  .refine((r) => r.kind === 'percent' || r.minOrderCents > r.amountCents, {
    message: 'O pedido mínimo precisa ser maior que o desconto',
    path: ['minOrderCents'],
  });
export type CouponRule = z.infer<typeof CouponRule>;

/** C8. Pura: a API (pedidos/cupom) e a loja (loja/cupom-checkout) usam a mesma. */
export function couponDiscount(
  rule: CouponRule,
  subtotalCents: number,
): { ok: true; discountCents: number } | { ok: false; reason: 'coupon_min_order' };

export const COUPON_SITUATIONS = ['active', 'paused', 'scheduled', 'expired', 'exhausted'] as const;
export const CouponSituation = z.enum(COUPON_SITUATIONS);

/** A faixa da loja (seção 9) e a resposta da prévia (seção 7). */
export const PublicCoupon = z.object({
  code: z.string(),
  rule: CouponRule,
  firstOrderOnly: z.boolean(),
  endsOn: z.iso.date().nullable(),
});

export const CheckCouponInput = z.object({ code: CouponCode, phone: CustomerPhone.optional() });

/** Campos do formulário do admin (seção 8). Sem refine: o Update usa .partial(). */
const CouponFields = z.object({
  code: CouponCode,
  rule: CouponRule,
  startsOn: z.iso.date().nullable(),
  endsOn: z.iso.date().nullable(),
  maxUses: z.number().int().min(1).max(100_000).nullable(),
  maxUsesPerPhone: z.number().int().min(1).max(100_000).nullable(),
  firstOrderOnly: z.boolean(),
  active: z.boolean(),
  featured: z.boolean(),
});

export const CreateCouponInput = CouponFields.refine(datesInOrder, { path: ['endsOn'], message: '…' });
export const UpdateCouponInput = CouponFields.partial()
  .extend({ version: inputVersion })
  .refine(datesInOrder, { path: ['endsOn'], message: '…' });

export const StaffCoupon = CouponFields.extend({
  id: z.uuid(),
  uses: z.number().int().min(0),
  situation: CouponSituation,
  version: z.number().int().min(1),
});
export const StaffCouponList = z.object({ coupons: z.array(StaffCoupon) });
export const ArchiveCouponInput = z.object({ version: inputVersion });
```

- Cada schema com o `type` do mesmo nome, como no resto do pacote.
- `datesInOrder`: helper local. Passa se uma das datas falta; senão, `startsOn <= endsOn` (a comparação de strings `YYYY-MM-DD` basta). No `Update` com só uma data, quem confere contra o valor gravado é a API (`cupons/api-admin`).
- `CustomerPhone` vem de `./orders.js`; `inputVersion`, de `./version.js`.
- **`couponDiscount`:** subtotal abaixo de `minOrderCents` → `{ ok: false, reason: 'coupon_min_order' }`. Senão, `percent` → `Math.floor(subtotal * percent / 100)`; `fixed` → `amountCents`. Com a regra válida e o mínimo atingido, o desconto é sempre menor que o subtotal (decisão 135). A função não confere isso de novo.
- Se o `z.discriminatedUnion` com `.refine` atrapalhar o `.infer` ou o `.partial()` do `CouponFields`, pare e relate antes de mudar a forma.

## Erros (`errors.ts`)

Num bloco com o comentário `// Cupons (spec 008, 4.1).`, antes do `version_conflict`:

| Código | Status | Mensagem |
|---|---|---|
| `coupon_not_found` | 422 | Cupom inválido |
| `coupon_not_started` | 422 | Este cupom ainda não começou a valer |
| `coupon_expired` | 422 | Este cupom expirou |
| `coupon_exhausted` | 422 | Este cupom esgotou |
| `coupon_phone_limit` | 422 | Você já usou este cupom |
| `coupon_first_order_only` | 422 | Este cupom vale só no primeiro pedido |
| `coupon_min_order` | 422 | O pedido não atingiu o mínimo do cupom |
| `coupon_code_taken` | 409 | Já existe um cupom com esse código |

As mensagens com data ("a partir de dd/mm") e valor ("a partir de R$ X") da seção 4.1 são montadas na loja, com os detalhes do erro. Isso é da `loja/cupom-checkout`; aqui, só a mensagem genérica.

## Permissão (`authz.ts`)

- `coupons.manage` no fim de `PERMISSIONS`.
- No fim das listas de `owner` e `manager`. `attendant`, `kitchen` e `courier` não recebem (decisão 140).
- Nenhuma rota usa a permissão ainda. Ela entra nas rotas com a `cupons/api-admin`.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| V1 | `couponDiscount`: 10% de 1 999 · 99% de 101 · `fixed` 1 500 com mínimo 4 000 e subtotal 3 999 | `199` · `99` · `{ ok: false, reason: 'coupon_min_order' }` |
| V3 | `CouponRule`: `fixed` 2 000 com mínimo 2 000 · `percent` 100 · `percent` 0 | Falha nos três |
| T1 | `couponDiscount`: subtotal igual ao mínimo · `fixed` 1 500, mínimo 4 000, subtotal 4 000 | `ok` · `1500` |
| T2 | `couponDiscount` com `percent` de 1 a 99 e subtotais de 1 a 10 000 (laço) | Sempre `0 ≤ desconto < subtotal` e `desconto === floor(subtotal × p / 100)` |
| T3 | `CouponCode`: `" abc 10 "` · `"ab"` · `"PROMO-10"` · `"ÇUPOM"` · 21 caracteres | `"ABC10"` · falha · falha · falha · falha |
| T4 | `CreateCouponInput`: `startsOn` depois de `endsOn` · só uma das datas · as duas nulas | Falha · passa · passa |
| T5 | `UpdateCouponInput`: só `{ active: false, version: 3 }` · sem `version` | Passa · falha |
| T6 | `ERRORS` | Os 8 códigos da tabela, com o status dela |
| T7 | `ROLE_PERMISSIONS` | `coupons.manage` só em `owner` e `manager` |

### Testes que mudam

Nenhum. O `session.test.ts` do admin compara `PERMISSIONS.filter(session.can)` com `ROLE_PERMISSIONS[role]`: com a permissão no fim das duas listas, a ordem bate. Se esse ou outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- Tabela, colunas no `orders` e RLS (`cupons/migration`).
- `couponCode` no `PlaceOrderInput`, `discountCents` no `PublicOrder` e no `StaffOrder`, `featuredCoupon` no `PublicStore` (`pedidos/cupom`). Mudar esses contratos agora quebraria a API, que ainda não os preenche.
- A frase do cupom ("10% em pedidos a partir de R$ 50") e as mensagens com data e valor: admin e loja.

## Ao terminar

Relatório da etapa 5: V1, V3 e T1 a T7, um a um. Commit local, sem push.
