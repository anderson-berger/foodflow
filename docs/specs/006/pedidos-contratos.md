# `pedidos/contratos` — Contratos, permissões e erros do pedido

> Spec [006](../006-pedido.md): seção 8, P1, P7, P10, P12, S1–S3, S5, decisão 107 · Depende de: nada · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/pedidos-contratos` · Commit: `feat(pedidos): contratos, permissões e erros do pedido (pedidos/contratos)`
> Pode correr em paralelo com `pedidos/migration` e `carrinho/entrada-no-item`: não mexem nos mesmos arquivos.

## Objetivo

Criar os schemas Zod do pedido, a regra pura das transições, as três permissões novas e os nove erros novos. Nenhuma rota, tela ou tabela muda.

## Arquivos

```
packages/contracts/src/orders.ts       novo
packages/contracts/src/index.ts        exporta orders.js
packages/contracts/src/authz.ts        3 permissões novas
packages/contracts/src/errors.ts       9 erros novos
packages/contracts/test/orders.test.ts novo
```

O molde é o [`operation.ts`](../../../packages/contracts/src/operation.ts) e o [teste dele](../../../packages/contracts/test/operation.test.ts).

## `orders.ts`

**Copie como está.** A condutora já o compilou no repositório, com o typecheck limpo e os testes de permissão e de sessão passando.

```ts
// Contratos do pedido (spec 006, seção 8): checkout, acompanhamento, painel e as transições (S1, S2).
import { z } from 'zod';
import type { Permission } from './authz.js';
import { PizzaItemInput, PizzaQuote } from './pizza.js';
import { ProductItemInput, ProductQuote } from './product.js';
import { inputVersion } from './version.js';

const cents = z.number().int().min(0);
const text = (min: number, max: number) => z.string().trim().min(min).max(max);

// ── Valores ────────────────────────────────────────────────────────

export const ORDER_STATUSES = [
  'pending',
  'accepted',
  'preparing',
  'ready',
  'out_for_delivery',
  'completed',
  'rejected',
  'cancelled',
] as const;
export const OrderStatus = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof OrderStatus>;

/** Encerrado não muda mais (S1). */
export const FINAL_STATUSES: readonly OrderStatus[] = ['completed', 'rejected', 'cancelled'];

export const PaymentStatus = z.enum(['pending', 'paid']);
export type PaymentStatus = z.infer<typeof PaymentStatus>;

export const PaymentMethod = z.enum(['cash', 'pix', 'credit', 'debit', 'meal_voucher']);
export type PaymentMethod = z.infer<typeof PaymentMethod>;

export const Fulfillment = z.enum(['delivery', 'pickup']);
export type Fulfillment = z.infer<typeof Fulfillment>;

const OrderMinutes = z
  .object({ min: z.number().int().min(1).max(300), max: z.number().int().min(1).max(300) })
  .refine((m) => m.min <= m.max, { message: 'O mínimo passa do máximo', path: ['min'] });

/** 10 ou 11 dígitos depois de tirar o que não é número (P12; o check de units.phone). */
export const CustomerPhone = z
  .string()
  .transform((value) => value.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{10,11}$/));

/** 32 bytes em base64url, sem preenchimento (decisão 107). */
export const TrackingToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

// ── Checkout (P1–P14) ──────────────────────────────────────────────

export const OrderItemInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('pizza'), input: PizzaItemInput }),
  z.object({ kind: z.literal('product'), input: ProductItemInput }),
]);
export type OrderItemInput = z.infer<typeof OrderItemInput>;

const FulfillmentInput = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('delivery'),
    neighborhoodId: z.uuid().nullable(),
    addressLine: text(5, 200),
    addressDetails: z.string().trim().max(200).optional(),
  }),
  // Estrito: endereço na retirada é 400 (P7).
  z.strictObject({ type: z.literal('pickup') }),
]);

export const PlaceOrderInput = z.object({
  idempotencyKey: z.uuid(),
  unitId: z.uuid(),
  customer: z.object({ name: text(2, 80), phone: CustomerPhone }),
  fulfillment: FulfillmentInput,
  payment: z
    .object({ method: PaymentMethod, changeForCents: cents.max(10_000_000).nullable().optional() })
    .refine((p) => p.method === 'cash' || p.changeForCents == null, {
      message: 'Troco só no dinheiro',
      path: ['changeForCents'],
    }),
  notes: z.string().trim().max(280).optional(),
  items: z.array(OrderItemInput).min(1).max(30),
  expectedTotalCents: cents,
});
export type PlaceOrderInput = z.infer<typeof PlaceOrderInput>;

export const PlaceOrderResult = z.object({
  number: z.number().int().min(1),
  trackingToken: TrackingToken,
});
export type PlaceOrderResult = z.infer<typeof PlaceOrderResult>;

// ── Acompanhamento (decisão 107) ───────────────────────────────────

export const PublicOrder = z.object({
  number: z.number().int().min(1),
  status: OrderStatus,
  paymentStatus: PaymentStatus,
  fulfillment: Fulfillment,
  neighborhoodName: z.string().nullable(),
  items: z.array(
    z.object({
      name: z.string(),
      sizeName: z.string().nullable(),
      quantity: z.number().int().min(1),
      totalCents: cents,
    }),
  ),
  subtotalCents: cents,
  deliveryFeeCents: cents,
  totalCents: cents,
  paymentMethod: PaymentMethod,
  changeForCents: cents.nullable(),
  pixPayload: z.string().nullable(), // só com Pix pendente e pedido aberto
  minutes: OrderMinutes,
  statusReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
  acceptedAt: z.iso.datetime().nullable(),
  unit: z.object({ name: z.string(), phone: z.string().nullable() }),
});
export type PublicOrder = z.infer<typeof PublicOrder>;

// ── Painel (seção 9.3) ─────────────────────────────────────────────

const StaffOrderItem = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('pizza'),
    position: z.number().int().min(0),
    quantity: z.number().int().min(1),
    name: z.string(),
    sizeName: z.string(),
    unitPriceCents: cents,
    totalCents: cents,
    notes: z.string().nullable(),
    quote: PizzaQuote,
  }),
  z.object({
    kind: z.literal('product'),
    position: z.number().int().min(0),
    quantity: z.number().int().min(1),
    name: z.string(),
    sizeName: z.null(),
    unitPriceCents: cents,
    totalCents: cents,
    notes: z.string().nullable(),
    quote: ProductQuote,
  }),
]);

export const StaffOrder = PublicOrder.omit({ items: true }).extend({
  id: z.uuid(),
  unitId: z.uuid(),
  version: z.number().int().min(1),
  customer: z.object({ name: z.string(), phone: z.string() }),
  addressLine: z.string().nullable(),
  addressDetails: z.string().nullable(),
  notes: z.string().nullable(),
  items: z.array(StaffOrderItem),
  autoCancelAt: z.iso.datetime().nullable(),
  finishedAt: z.iso.datetime().nullable(),
  paidAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});
export type StaffOrder = z.infer<typeof StaffOrder>;

/** cursor = now() do banco na leitura, para o próximo updatedSince (decisão 108). */
export const StaffOrderList = z.object({ orders: z.array(StaffOrder), cursor: z.iso.datetime() });
export type StaffOrderList = z.infer<typeof StaffOrderList>;

export const StaffOrderListQuery = z.object({ updatedSince: z.iso.datetime().optional() });
export type StaffOrderListQuery = z.infer<typeof StaffOrderListQuery>;

const NEEDS_REASON: readonly OrderStatus[] = ['rejected', 'cancelled'];

export const SetOrderStatusInput = z
  .object({
    version: inputVersion,
    to: OrderStatus,
    reason: text(3, 200).optional(),
    minutes: OrderMinutes.optional(),
  })
  .refine((i) => !NEEDS_REASON.includes(i.to) || i.reason !== undefined, {
    message: 'Informe o motivo',
    path: ['reason'],
  })
  .refine((i) => i.to === 'accepted' || i.minutes === undefined, {
    message: 'O prazo só vale ao aceitar',
    path: ['minutes'],
  });
export type SetOrderStatusInput = z.infer<typeof SetOrderStatusInput>;

export const SetPaymentStatusInput = z.object({ version: inputVersion, paid: z.boolean() });
export type SetPaymentStatusInput = z.infer<typeof SetPaymentStatusInput>;

// ── Transições (S1, S2) ────────────────────────────────────────────

/**
 * Para onde a equipe pode levar o pedido (S1). `pending → cancelled` fica de fora:
 * é só do cancelamento automático (S2, decisão 112).
 */
export function nextStatuses(order: {
  status: OrderStatus;
  fulfillment: Fulfillment;
}): OrderStatus[] {
  switch (order.status) {
    case 'pending':
      return ['accepted', 'rejected'];
    case 'accepted':
      return ['preparing', 'cancelled'];
    case 'preparing':
      return [order.fulfillment === 'delivery' ? 'out_for_delivery' : 'ready', 'cancelled'];
    case 'ready':
    case 'out_for_delivery':
      return ['completed', 'cancelled'];
    default:
      return [];
  }
}

/** A permissão de cada destino (S2). */
export function permissionFor(to: OrderStatus): Permission {
  return to === 'preparing' || to === 'ready' || to === 'out_for_delivery'
    ? 'orders.advance'
    : 'orders.manage';
}
```

No `index.ts`, logo depois de `operation.js`:

```ts
export * from './orders.js';
```

## `authz.ts` e `errors.ts`

As permissões entram **no fim** de `PERMISSIONS` e, em cada papel, **na mesma ordem**: o teste do admin compara `PERMISSIONS.filter(can)` com `ROLE_PERMISSIONS[papel]`, e a ordem importa. Os erros entram antes de `version_conflict`. Aplique exatamente este diff (o Prettier quebra a linha de `payment_method_unavailable`):

```diff
diff --git a/packages/contracts/src/authz.ts b/packages/contracts/src/authz.ts
--- a/packages/contracts/src/authz.ts
+++ b/packages/contracts/src/authz.ts
@@ -10,6 +10,9 @@ export const PERMISSIONS = [
   'catalog.read',
   'catalog.manage',
   'catalog.toggle_availability',
+  'orders.read',
+  'orders.advance',
+  'orders.manage',
 ] as const;
 export type Permission = (typeof PERMISSIONS)[number];
 
@@ -22,6 +25,9 @@ export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
     'catalog.read',
     'catalog.manage',
     'catalog.toggle_availability',
+    'orders.read',
+    'orders.advance',
+    'orders.manage',
   ],
   manager: [
     'units.read',
@@ -30,8 +36,25 @@ export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
     'catalog.read',
     'catalog.manage',
     'catalog.toggle_availability',
+    'orders.read',
+    'orders.advance',
+    'orders.manage',
+  ],
+  attendant: [
+    'units.read',
+    'units.toggle_open',
+    'catalog.read',
+    'catalog.toggle_availability',
+    'orders.read',
+    'orders.advance',
+    'orders.manage',
+  ],
+  kitchen: [
+    'units.read',
+    'catalog.read',
+    'catalog.toggle_availability',
+    'orders.read',
+    'orders.advance',
   ],
-  attendant: ['units.read', 'units.toggle_open', 'catalog.read', 'catalog.toggle_availability'],
-  kitchen: ['units.read', 'catalog.read', 'catalog.toggle_availability'],
   courier: [],
 };
diff --git a/packages/contracts/src/errors.ts b/packages/contracts/src/errors.ts
--- a/packages/contracts/src/errors.ts
+++ b/packages/contracts/src/errors.ts
@@ -55,6 +55,18 @@ export const ERRORS = {
   pix_key_invalid: { status: 422, message: 'Chave Pix inválida para o tipo escolhido' },
   pix_not_configured: { status: 422, message: 'Cadastre a chave Pix antes' },
   neighborhood_duplicated: { status: 422, message: 'Já existe um bairro com esse nome' },
+  store_closed: { status: 422, message: 'A loja está fechada agora' },
+  unit_not_found: { status: 422, message: 'Unidade não encontrada' },
+  fulfillment_unavailable: { status: 422, message: 'Esta forma de entrega não está disponível' },
+  neighborhood_not_found: { status: 422, message: 'Não entregamos neste bairro' },
+  payment_method_unavailable: {
+    status: 422,
+    message: 'Esta forma de pagamento não está disponível',
+  },
+  below_min_order: { status: 422, message: 'O pedido não atingiu o valor mínimo' },
+  change_too_small: { status: 422, message: 'O troco precisa ser maior que o total' },
+  order_total_changed: { status: 422, message: 'Os valores do pedido mudaram. Confira o total' },
+  order_transition_invalid: { status: 422, message: 'O pedido não pode ir para este status' },
   version_conflict: { status: 409, message: 'O registro foi alterado. Recarregue e tente de novo' },
   too_many_attempts: { status: 429, message: 'Muitas tentativas. Tente mais tarde' },
   internal_error: { status: 500, message: 'Erro interno' },
```

## Teste: `orders.test.ts`

| # | Caso | Esperado |
|---|---|---|
| Q1 | `PlaceOrderInput` de retirada em Pix, com um produto | Passa |
| Q2 | Telefone `'(11) 98765-4321'` · `'123'` | Sai `'11987654321'` · falha |
| Q3 | Retirada com `addressLine` | Falha (P7) |
| Q4 | `changeForCents` no Pix · no dinheiro | Falha · passa |
| Q5 | `items` vazio · 31 itens | Falha nos dois |
| Q6 | Entrega com `addressLine` de 4 caracteres · sem `neighborhoodId` (taxa fixa, `null`) | Falha · passa |
| Q7 | `SetOrderStatusInput` para `rejected` e `cancelled` sem `reason` · com `reason` de 2 caracteres · com `'Fora da área'` | Falha · falha · passa |
| Q8 | `minutes` ao ir para `preparing` · ao ir para `accepted` · `{ min: 70, max: 45 }` | Falha · passa · falha |
| Q9 | `nextStatuses` para cada um dos 8 status, com entrega e com retirada | A tabela de S1. `preparing` leva a `out_for_delivery` na entrega e a `ready` na retirada. `pending` **não** inclui `cancelled`. Encerrado devolve `[]` |
| Q10 | `permissionFor` de cada status | `preparing`, `ready` e `out_for_delivery` pedem `orders.advance`; os demais, `orders.manage` |
| Q11 | Permissões por papel, no molde do teste de `catalog.toggle_availability` | `orders.read` e `orders.advance`: owner, manager, attendant e kitchen. `orders.manage`: owner, manager e attendant. O courier, nenhuma |
| Q12 | `TrackingToken` com 43 caracteres base64url · com 42 · com `+` | Passa · falha · falha |
| Q13 | Os 9 códigos novos estão em `ERRORS` com status 422 | Sim |

**Mais:**

- Os testes da matriz papel × permissão (`require-permission.test.ts`) e de sessão (API e admin) passam **sem mudança**: eles leem `PERMISSIONS` e `ROLE_PERMISSIONS`.
- Todos os testes atuais passam sem mudança.

## Fora do escopo

Rotas, `api-client`, telas e o uso das permissões no menu do admin: tarefas seguintes.

## Ao terminar

Relatório da etapa 5: Q1 a Q13, um a um. Commit local, sem push.
