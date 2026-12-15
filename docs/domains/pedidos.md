# Domínio: pedidos

O que o código faz **hoje**, depois da 006 e da 008. O comportamento pedido está na [spec 006](../specs/006-pedido.md), e as decisões, no [`decisoes.md`](../decisoes.md) (100 a 112, 114 e 116). O cupom no pedido tem [documento próprio](cupons.md).

## Onde fica cada parte

| Parte | Caminho | O que faz |
|---|---|---|
| Contratos | `packages/contracts/src/orders.ts` | `PlaceOrderInput`, `PublicOrder`, `StaffOrder`, os status, as transições (`nextStatuses`) e a permissão de cada destino (`permissionFor`) |
| Permissões | `packages/contracts/src/authz.ts` | `orders.read`, `orders.advance` e `orders.manage` |
| Banco | `packages/db/migrations/20261231000001_orders.sql` | `orders`, `order_items` e `unit_order_counters`. A `20270102000001_coupons.sql` acrescenta as colunas do cupom |
| Módulo da API | `apps/api/src/modules/orders/` | `orders.service.ts` (checkout e acompanhamento), `orders.staff.service.ts` (painel), `orders.auto-cancel.ts`, os eventos, as rotas e os repositórios |
| Pix | `packages/pix/` | O "copia e cola" do Pix estático. Veja [integrações](../integracoes.md) |
| Cliente da API | `packages/api-client/src/public.ts` e `packages/api-client/src/orders-staff.ts` | `placeOrder`, o acompanhamento e as chamadas do painel |
| Núcleo da loja | `packages/store-core/src/checkout/` e `packages/store-core/src/order/` | O checkout (`useCheckout.ts`), a tentativa (`attempt.ts`), os pedidos do aparelho (`orders-storage.ts`) e o acompanhamento (`useOrderTracking.ts`, `useOpenOrder.ts`) |
| Loja | `apps/loja/src/modules/checkout/` e `apps/loja/src/modules/orders/pages/OrderPage.vue` | O checkout e a página do pedido |
| Admin | `apps/admin/src/modules/orders/` | A tela **Pedidos** (`/pedidos`): quadro, detalhe, ações e alarme |

## As rotas

Registradas no `apps/api/src/app.ts`.

| Rota | Quem | O que faz |
|---|---|---|
| `POST /public/stores/by-host/:host/orders` | visitante | Cria o pedido. `no-store` e `storeOriginGuard`. Responde `201`; a repetição responde `200` |
| `GET /public/stores/by-host/:host/orders/track` | visitante com o token | O pedido para a loja. O token vai no header `X-Order-Token`, nunca no caminho (decisão 116) |
| `GET /staff/units/:unitId/orders` | `orders.read` | A lista do painel. Com `updatedSince`, só o que mudou |
| `GET /staff/orders/:id` | `orders.read` | Um pedido |
| `POST /staff/orders/:id/status` | `orders.advance` na rota; a do destino no service | Muda o status |
| `POST /staff/orders/:id/payment` | `orders.manage` | Marca como pago ou não pago |

Pedido de outro tenant ou de unidade fora do escopo do membro responde `404`.

## O checkout

`placeOrder` (`orders.service.ts`):

1. **Tenant pelo endereço.** O `host` decide a empresa.
2. **Repetição (P14).** Procura a `idempotencyKey`. Achou com o mesmo token: devolve o pedido gravado, com `200`. Achou com outro token: `403`.
3. **Limite de tentativas.** 20 por hora por IP e 10 por hora por telefone. A chave do telefone é um hash, nunca o número.
4. **A transação** (`placeInTx`), nesta ordem:
   - trava a unidade (advisory lock e `for update`, decisão 105), que precisa existir (`unit_not_found`) e estar aberta (`store_closed`);
   - entrega ou retirada ligada (`fulfillment_unavailable`); na entrega por bairro, o bairro existe (`neighborhood_not_found`). Na taxa fixa, o bairro enviado é ignorado;
   - forma de pagamento ligada; o Pix precisa da chave (`payment_method_unavailable`);
   - cada item (`kind: 'item'`) é recalculado pelo `quoteItem`, com o cardápio lido na mesma transação (`loadPublicMenu`). Os itens `pizza` e `product` não são mais aceitos (decisão 176). Erro de item aponta `items.N`;
   - subtotal abaixo do mínimo da unidade: `below_min_order`;
   - cupom, se veio (veja [cupons](cupons.md));
   - total = subtotal + taxa − desconto. Diferente do `expectedTotalCents` da loja: `order_total_changed`, com o total novo;
   - troco menor que o total: `change_too_small`.
5. **Só então** o contador da unidade sobe (`unit_order_counters`, decisão 106). Pedido recusado não gasta número.
6. Grava o pedido e os itens, gera o Pix (com `txid` `PED<número>`) e põe os eventos no outbox.
7. **Recusa na corrida.** Se a transação falha, a chave é relida antes de responder: o primeiro envio pode ter gravado enquanto este corria.

**Endereço de entrega (spec 025).** A entrega leva `address` (`DeliveryAddressInput`): CEP opcional, rua, número, complemento opcional, bairro, cidade e UF. O servidor grava os campos em `orders` (`postal_code`, `street`, `street_number`, `district`, `city`, `state`, `city_ibge_code`), monta o `address_line` sem o complemento (`formatAddressLine`) e grava o complemento em `address_details`. A taxa continua decidida pelo `neighborhoodId`, nunca pelo texto do bairro (decisões 14 e 200). Na retirada o `address` é recusado, e o CHECK `orders_pickup_check` mantém todas as colunas nulas. Pedido anterior à 025 tem só o `address_line`. O painel mostra o endereço e o CEP (`StaffOrder.postalCode`); o `PublicOrder` não traz endereço (decisão 107).

O pedido guarda um **retrato** de tudo: nome e tamanho do item, preços, bairro, taxa, prazo e cupom. Mudar o cardápio ou a unidade depois não muda o pedido. Cada item guarda o que o cliente escolheu (`input`) e a cotação do servidor (`quote`). Os itens `pizza` e `product` gravados antes da 013 continuam abrindo no painel pelo retrato ([`cardapio.md`](cardapio.md#pedidos-antigos)).

## O acompanhamento

- A loja gera a chave e o token juntos, e eles valem até o pedido dar certo (decisão 114). Ficam na memória.
- O banco guarda só o hash do token (`tracking_token_hash`). Na loja, o token fica no fragmento da URL (`/pedido#<token>`), que não vai para o servidor.
- O aparelho guarda até 10 pedidos, o mais novo primeiro (`orders-storage.ts`). A página da loja mostra "Acompanhar pedido #N" para o mais novo, com menos de 24 h.
- A página do pedido consulta a cada 15 s, só com a aba visível. Quando a aba volta, consulta na hora (034b).
- O `PublicOrder` não traz nome, telefone nem endereço. O Pix só aparece com o pagamento pendente e o pedido aberto.

## Status

```
pending ──► accepted ──► preparing ──► out_for_delivery (entrega) ──► completed
   │            │             │        ready (retirada)            ──► completed
   ▼            ▼             ▼              │
rejected    cancelled     cancelled      cancelled
```

- `completed`, `rejected` e `cancelled` são finais: não mudam mais (S1).
- `pending → cancelled` não é da equipe: só o cancelamento automático faz (decisão 112). A equipe recusa (`rejected`).
- Recusar e cancelar exigem o motivo (de 3 a 200 caracteres).
- Ao aceitar, a equipe pode trocar o prazo (`minutes`).
- `preparing`, `ready` e `out_for_delivery` pedem `orders.advance`. Os outros destinos pedem `orders.manage` (S2).
- Toda mudança confere o `version`: versão velha dá `409` (`version_conflict`).

Quem pode o quê:

| Papel | Ver | Avançar (preparo, pronto, saiu) | Aceitar, recusar, cancelar, concluir, pagamento |
|---|---|---|---|
| Dono, gerente, atendente | sim | sim | sim |
| Cozinha | sim | sim | não |
| Entregador | não | não | não |

## Pagamento

`payment_status` é `pending` ou `paid`. A equipe marca à mão. Marcar o que já está marcado devolve o pedido sem gravar e sem olhar o `version`. Não há confirmação automática do Pix.

## Cancelamento automático

Com `auto_cancel_minutes` na unidade, o pedido nasce com `auto_cancel_at` e um evento `order.auto_cancel_due` agendado para essa hora. O worker cancela o pedido que ainda está `pending`, com o motivo "O restaurante não confirmou o pedido a tempo". O cancelamento grava também `orders.auto_cancelled = true` (decisão 154): é essa coluna, e não o texto do motivo, que conta os cancelados por falta de aceite na situação da plataforma. Pedido que já saiu de `pending` fica como está. Sem o campo, nada é agendado.

## Eventos

| Evento | Quando | Handler |
|---|---|---|
| `order.created` | Pedido gravado | nenhum |
| `order.auto_cancel_due` | Pedido gravado, com o cancelamento automático ligado | `autoCancelDue` |
| `order.status_changed` | Toda mudança de status, inclusive a automática | nenhum |
| `order.payment_changed` | Pagamento marcado ou desmarcado | nenhum |

Os eventos levam só ids, número e status: nunca telefone, nome, endereço ou token. O log do pedido criado também.

## O painel

- O quadro consulta a cada 4 s. A primeira leitura traz os pedidos abertos e os encerrados nas últimas 12 h. As seguintes mandam o `cursor` da anterior em `updatedSince` (com 30 s de folga) e trazem só o que mudou (decisão 108).
- O alarme toca enquanto houver pedido `pending`, e cada pedido novo gera uma notificação do navegador (`order-alarm.ts`, `browser-alarm.ts`). A tela fica acesa enquanto o painel está aberto.
- **Não há** comanda impressa: a `pedidos/comanda` espera a H5 (impressão).

## Testes

- API: `apps/api/src/modules/orders/__tests__/` (checkout, concorrência, cupom, acompanhamento, painel, cancelamento automático).
- Banco: `packages/db/__tests__/orders.constraints.test.ts`.
- Contratos e núcleo: `packages/contracts/test/orders.test.ts` e `packages/store-core/test/` (`checkout.test.ts`, `useCheckout.test.ts`, `useOrderTracking.test.ts`).
- Admin e loja: `apps/admin/src/__tests__/order-*.test.ts`, `apps/loja/src/__tests__/CheckoutPage.test.ts` e `OrderPage.test.ts`.
