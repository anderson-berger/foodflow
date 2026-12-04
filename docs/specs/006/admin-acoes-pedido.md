# `admin/acoes-pedido` — Detalhe do pedido, status e pagamento no painel

> Spec [006](../006-pedido.md): seções 6.2 (S1 a S7), 9.3 e 11.1 (detalhe, recusar e cancelar) · Depende de: `admin/painel-pedidos` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/admin-acoes-pedido` · Commit: `feat(admin): detalhe do pedido com status e pagamento (admin/acoes-pedido)`
> Escrita contra a `main` em `e0d4695`, depois do merge da `admin/painel-pedidos` (PR #83).
> **Segunda de três** (ajuste 8 do [README](README.md)): a `admin/painel-pedidos` mostra os pedidos; esta abre o detalhe e muda o status e o pagamento; a `admin/alarme-pedidos` toca o alarme.

## Objetivo

Clicar num cartão do painel abre o detalhe do pedido, com os itens por extenso. Dali, a equipe leva o pedido ao próximo status que a permissão deixa, recusa ou cancela com motivo, e marca ou desmarca o pagamento. Se outra pessoa mexeu no pedido antes, o painel recarrega o pedido e avisa.

## Arquivos

```
apps/admin/src/modules/orders/order-items.ts                  novo: itens por extenso
apps/admin/src/modules/orders/order-actions.ts                novo: botões, rótulos e motivos
apps/admin/src/modules/orders/useOrderActions.ts              novo: chamadas, conflito e erros
apps/admin/src/modules/orders/useOrderBoard.ts                upsert(order)
apps/admin/src/modules/orders/components/OrderDetailDialog.vue novo
apps/admin/src/modules/orders/components/ReasonDialog.vue      novo
apps/admin/src/modules/orders/components/OrderCard.vue        clicável (emite "open")
apps/admin/src/modules/orders/pages/OrdersPage.vue            abre o detalhe
apps/admin/src/__tests__/fixtures.ts                          staffPizzaItem e staffProductItem
apps/admin/src/__tests__/order-items.test.ts                  novo
apps/admin/src/__tests__/order-actions.test.ts                novo
```

O `api-client` não muda: as quatro rotas entraram na `admin/painel-pedidos`. A API também não muda.

Molde: o mesmo da tarefa anterior. Regras em `.ts` puro, chamadas num composable, componentes só desenham. O tratamento de conflito segue o `handleSaveError` do `useAvailability.ts`.

## Itens por extenso (`order-items.ts`)

Sem Vue e sem `api`. A `pedidos/comanda` vai usar a mesma função (11.2 da spec), por isso ela devolve texto e não HTML.

```ts
export interface ItemLines {
  title: string;    // "2× Pizza Grande", "1× Coca-Cola · 2 L"
  lines: string[];  // uma fração, um adicional ou a observação por linha
  totalCents: number;
}
export function itemLines(item: StaffOrder['items'][number]): ItemLines;
```

- **Pizza** (`kind: 'pizza'`): título `${quantity}× Pizza ${sizeName}`. Depois, uma linha por fração do `quote.fractions`, na ordem de `position`: com uma fração só, `"Calabresa (inteira)"`; com mais, `"${label} ${flavorName}"` (`"1/2 Calabresa"`). O `label` já vem pronto no `quote`.
- **Adicional da pizza:** uma linha por item de `quote.options`. Com `fractions` nulo (pizza inteira): `"+ Borda de catupiry"`. Com frações: `"+ Bacon (1/2 Calabresa)"`; mais de uma fração, separadas por `", "` (`"+ Bacon (1/3 Calabresa, 1/3 Atum)"`). A fração é achada pela `position` no `quote.fractions`.
- **Produto** (`kind: 'product'`): título `${quantity}× ${quote.productName}`, com `" · ${variantName}"` quando a variação não é nula. Uma linha `"+ ${name}"` por adicional.
- **Observação** (`notes`), nos dois: última linha, `"Obs.: ${notes}"`.
- `totalCents` é o do item.

## Ações (`order-actions.ts`)

Sem Vue e sem `api`. As transições e as permissões vêm do `contracts` (`nextStatuses` e `permissionFor`), nunca escritas de novo aqui.

```ts
export const STATUS_LABELS: Record<OrderStatus, string>;   // o status, para o detalhe
export const ACTION_LABELS: Partial<Record<OrderStatus, string>>; // o botão que leva ao status
export const REASON_PRESETS = ['Fora da área', 'Item em falta', 'Loja fechando', 'Cliente desistiu'] as const;

export interface OrderAction { to: OrderStatus; label: string; needsReason: boolean; }
/** Os botões do detalhe: nextStatuses filtrado pela permissão, na ordem do nextStatuses. */
export function availableActions(order: StaffOrder, can: (p: Permission) => boolean): OrderAction[];

/** "Marcar como pago" ou "Desmarcar pago"; null sem orders.manage. */
export function paymentAction(order: StaffOrder, can: (p: Permission) => boolean): { paid: boolean; label: string } | null;

/** S7: "Pix pago · devolver ao cliente" com Pix pago e pedido cancelado ou recusado; senão null. */
export function refundNotice(order: StaffOrder): string | null;
```

| Status | `STATUS_LABELS` | `ACTION_LABELS` (botão) |
|---|---|---|
| `pending` | Aguardando confirmação | — |
| `accepted` | Aceito | Aceitar |
| `rejected` | Recusado | Recusar |
| `preparing` | Em preparo | Iniciar preparo |
| `ready` | Pronto para retirada | Pronto para retirada |
| `out_for_delivery` | Saiu para entrega | Saiu para entrega |
| `completed` | Concluído | Concluir |
| `cancelled` | Cancelado | Cancelar pedido |

- `needsReason`: `true` para `rejected` e `cancelled` (o `SetOrderStatusInput` exige o `reason`).
- `paymentAction`: com `paymentStatus` `pending`, "Marcar como pago" (`paid: true`); com `paid`, "Desmarcar pago" (`paid: false`). Vale em qualquer status, como na API (S6): o dinheiro da entrega pode ser conferido depois de concluir.
- Aceitar não manda prazo novo: vale o retrato do checkout (S5). Ajustar o prazo ao aceitar fica fora desta tarefa.

## Estado (`useOrderActions.ts` e `upsert`)

No `useOrderBoard`, um método novo:

```ts
/** Junta um pedido que veio de uma ação, pelo mesmo mergeOrders (fica a versão maior). */
upsert(order: StaffOrder): void;
```

O composable das ações recebe o `upsert` e não conhece o painel por dentro:

```ts
export const CONFLICT_MESSAGE = 'Outra pessoa mudou este pedido. Ele foi recarregado: confira e tente de novo.';

export function useOrderActions(upsert: (order: StaffOrder) => void): {
  busy: Ref<boolean>;
  error: Ref<string | null>;
  notice: Ref<string | null>;
  setStatus(order: StaffOrder, to: OrderStatus, reason?: string): Promise<boolean>;
  setPayment(order: StaffOrder, paid: boolean): Promise<boolean>;
};
```

1. **Chamada:** `api.setOrderStatus(order.id, { version: order.version, to, reason })` ou `api.setOrderPayment(order.id, { version: order.version, paid })`. Sucesso: `upsert` da resposta e `true`.
2. **Uma de cada vez:** com `busy`, uma chamada nova devolve `false` sem chamar a API (clique duplo no balcão).
3. **`409 version_conflict` ou `422 order_transition_invalid`:** `api.getStaffOrder(order.id)`, `upsert` do pedido e `notice = CONFLICT_MESSAGE`. Se a recarga falhar, o erro dela vai para `error`. Devolve `false`.
4. **`404`:** `error = "Este pedido não está mais disponível."`. Devolve `false`.
5. **Outro erro** (o `401` incluso, que o boot já trata): `error = errorMessage(err)`. Devolve `false`.
6. Cada chamada nova zera `error` e `notice`.

## Componentes

- **`OrderCard.vue`:** o `q-card` vira clicável (`clickable`, `role="button"`, `tabindex="0"`, Enter abre) e emite `open`. O conteúdo não muda.
- **`OrdersPage.vue`:** guarda o `id` do pedido aberto, não o pedido. O detalhe recebe `orders.find(o => o.id === openId)`, então a consulta periódica atualiza o que está aberto. Se o pedido sumir da lista (o `pruneClosed`), o diálogo fecha.
- **`OrderDetailDialog.vue`** (`q-dialog`; no celular, `maximized` pelo `useQuasar().screen.lt.md`):
  - topo: `#12`, `STATUS_LABELS`, hora do pedido (`createdAt`, `HH:mm`) e o prazo `minutes` ("40–50 min");
  - cliente: nome e telefone; entrega com bairro, `addressLine` e `addressDetails`, ou "Retirada";
  - itens: `itemLines` de cada um, título e total na mesma linha, as `lines` abaixo;
  - `notes` do pedido, se houver;
  - subtotal, taxa, total (`formatCents`), forma de pagamento, troco (`changeForCents`) e o selo "Pix pendente" (como no cartão);
  - `statusReason`, se houver, e o `refundNotice` num `q-banner` laranja;
  - `notice` (`q-banner` informativo) e `error` (`role="alert"`) do `useOrderActions`;
  - botões: um por `availableActions`, os de `needsReason` com `color="negative"` e `flat`; o do `paymentAction`; todos com `:loading="busy"` e `:disable="busy"`. Sem botão, nada no lugar.
- **`ReasonDialog.vue`:** abre nos botões com `needsReason`. Um `q-option-group` com os `REASON_PRESETS` e "Outro motivo", que mostra um `q-input` (3 a 200 caracteres, com `counter`). Confirmar fica desabilitado sem motivo válido. Título: "Recusar o pedido #12?" ou "Cancelar o pedido #12?".

## Critérios

| # | Caso | Esperado |
|---|---|---|
| A1 | `itemLines` de pizza meio a meio (Calabresa e Atum) com Bacon só na metade da Calabresa, borda na pizza inteira e observação | Título "2× Pizza Grande"; linhas "1/2 Calabresa", "1/2 Atum", "+ Bacon (1/2 Calabresa)", "+ Borda de catupiry", "Obs.: …" |
| A2 | `itemLines` de pizza de um sabor · de três terços com adicional em dois deles | "Calabresa (inteira)" · "+ Bacon (1/3 Calabresa, 1/3 Atum)" |
| A3 | `itemLines` de produto com variação e adicionais · sem variação | "1× X-Bacon · Duplo", "+ Cheddar" · "1× Coca-Cola" |
| A4 | `availableActions` de um pedido em cada status aberto, com `orders.manage` | `pending`: Aceitar, Recusar · `accepted`: Iniciar preparo, Cancelar pedido · `preparing` entrega: Saiu para entrega, Cancelar pedido · `preparing` retirada: Pronto para retirada, Cancelar pedido · `ready`: Concluir, Cancelar pedido. Nenhum leva `pending → cancelled` |
| A5 | `availableActions` só com `orders.advance` (a cozinha) | `pending`: nenhum · `accepted`: Iniciar preparo · `ready`: nenhum |
| A6 | `availableActions` de um encerrado | Lista vazia |
| A7 | `paymentAction`: pendente aberto · pago aberto · pendente encerrado · pago encerrado · sem `orders.manage` | Marcar como pago · Desmarcar pago · Marcar como pago · Desmarcar pago · null |
| A8 | `refundNotice`: Pix pago cancelado · Pix pago concluído · dinheiro pago cancelado | O aviso · null · null |
| A9 | `setStatus` com sucesso | Chama com o `version` do pedido; `upsert` da resposta; `true` |
| A10 | `setStatus` com `409` · com `422` | `getStaffOrder`, `upsert` da versão nova, `notice` de conflito, `false` |
| A11 | `setStatus` com `409` e a recarga falhando | `error` com a mensagem da recarga; sem `notice` |
| A12 | `setStatus` duas vezes antes da primeira responder | Uma chamada só; a segunda devolve `false` |
| A13 | `setPayment(order, true)` e `404` | Chamada com `{ version, paid: true }` · `error` "Este pedido não está mais disponível." |
| A14 | `upsert` com versão menor que a do painel | O painel fica com a maior (o `mergeOrders`) |

Nos testes do composable, o `api-mock` e o molde do `availability.test.ts`. O `upsert` é um `vi.fn()` no `useOrderActions` e o real no A14 (pelo `useOrderBoard`, como no `order-board-polling.test.ts`).

**Validação manual:** `npm run dev`, entrar como dono do forno-alto, fazer um pedido na loja e abri-lo no painel. Conferir os itens por extenso (fazer uma pizza meio a meio com adicional numa metade). Aceitar, iniciar o preparo, mandar para entrega e concluir, vendo o cartão mudar de coluna. Num pedido novo, recusar com "Item em falta" e ver o motivo na página do pedido da loja. Marcar como pago um Pix e ver o selo sumir. Abrir o mesmo pedido em duas abas, aceitar numa e tentar aceitar na outra: o aviso de conflito aparece e os botões passam a ser os do novo status. Entrar como cozinha e conferir que só aparecem os botões de preparo. Repetir no celular (DevTools).

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| `apps/admin/src/__tests__/fixtures.ts` | `staffPizzaItem(overrides)` e `staffProductItem(overrides)` novos; o `staffOrder` não muda |

Nenhum e2e muda: o painel não está em nenhum. Se outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- Ajustar o prazo ao aceitar (o `minutes` do S5). Fica com o retrato do checkout.
- "Imprimir" no detalhe e "Imprimir ao aceitar": `pedidos/comanda`.
- "cancela em N min": `pedidos/cancelamento-automatico`.
- Alarme, "Iniciar turno", notificação e "Sessão expirada": `admin/alarme-pedidos`.
- Rota própria do detalhe (`/pedidos/:id`). Mudar a API ou o `api-client`.

## Ao terminar

Relatório da etapa 5: A1 a A14, um a um, e a validação manual. Commit local, sem push.
