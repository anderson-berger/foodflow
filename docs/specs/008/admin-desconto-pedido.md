# `admin/desconto-pedido` — A linha do cupom no detalhe do pedido

> Spec [008](../008-cupons.md): seção 10 · Depende de: `pedidos/cupom` · Modelo: Haiku ou Sonnet · Revisão Opus: não
> Branch: `feat/admin-desconto-pedido` · Commit: `feat(admin): linha do cupom no detalhe do pedido (admin/desconto-pedido)`
> Escrita contra a branch `feat/pedidos-cupom` (`8e91c98`). Confira a `main` antes de começar: a `pedidos/cupom` precisa estar nela.
> Pode correr junto com a `loja/cupom-checkout`: esta só mexe em `apps/admin`.

## Objetivo

No detalhe do pedido do painel, a linha "Cupom CÓDIGO − R$ X" aparece entre a taxa de entrega e o total, quando o pedido tem cupom. O `StaffOrder` já traz `couponCode` e `discountCents` (`pedidos/cupom`). O total do pedido já vem com o desconto. Nada mais muda no painel.

## Arquivos

```
apps/admin/src/modules/orders/order-totals.ts                    novo: a linha do cupom, pura
apps/admin/src/modules/orders/components/OrderDetailDialog.vue   + a linha
apps/admin/src/__tests__/order-totals.test.ts                    novo (D1 a D3)
```

**Molde:** `order-items.ts` e o `order-items.test.ts` (função pura e o teste dela). O dinheiro usa o `formatCents` de `modules/pizza-catalog/money.ts`, como o `OrderDetailDialog.vue` já faz.

## Código

```ts
// apps/admin/src/modules/orders/order-totals.ts
// As linhas de total do detalhe do pedido que dependem do cupom (spec 008, seção 10).
import type { StaffOrder } from '@foodflow/contracts';
import { formatCents } from '../pizza-catalog/money';

/** "Cupom ABC10" e "− R$ 15,00"; null sem cupom. */
export function couponLine(
  order: Pick<StaffOrder, 'couponCode' | 'discountCents'>,
): { label: string; value: string } | null {
  if (order.couponCode === null || order.discountCents === 0) return null;
  return { label: `Cupom ${order.couponCode}`, value: `− ${formatCents(order.discountCents)}` };
}
```

No `OrderDetailDialog.vue`, entre a linha "Taxa de entrega" e a "Total", no mesmo formato delas:

```vue
<div v-if="coupon" class="row justify-between"><span>{{ coupon.label }}</span><span>{{ coupon.value }}</span></div>
```

Com `const coupon = computed(() => (props.order ? couponLine(props.order) : null))`: o `order` da prop pode ser nulo. A linha usa `class="row justify-between"`, como a da taxa.

## Testes (`order-totals.test.ts`)

| # | Caso | Esperado |
|---|---|---|
| D1 | `couponCode: 'ABC10'`, `discountCents: 1500` | `{ label: 'Cupom ABC10', value: '− ' + formatCents(1500) }` |
| D2 | `couponCode: null`, `discountCents: 0` | `null` |
| D3 | `couponCode: 'ABC10'`, `discountCents: 0` (não acontece pelo banco, mas a função não mostra "− R$ 0,00") | `null` |

### Testes que mudam

Nenhum. Se algum teste existente precisar mudar de asserção, pare e relate. Sem e2e nesta tarefa.

## Fora do escopo

- A comanda (`pedidos/comanda`, bloqueada pela H5): a tarefa dela cita a seção 10.
- O card do pedido no quadro: ele já mostra o total, que vem com o desconto.

## Ao terminar

Relatório da etapa 5: D1 a D3 e a linha nova do `OrderDetailDialog.vue`. Confira `git status --short --ignored`. Commit local, sem push.
