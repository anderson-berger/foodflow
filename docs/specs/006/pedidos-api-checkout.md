# `pedidos/api-checkout` — A rota que grava o pedido

> Spec [006](../006-pedido.md): seções 6.1 (P1–P14), 9.1 e 14.1 (C1–C15); decisões 103 a 107, 109, 110 e 112 · Depende de: `pedidos/base-do-checkout` · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/pedidos-api-checkout` · Commit: `feat(pedidos): checkout grava o pedido (pedidos/api-checkout)`
> Segunda metade da `pedidos/api-checkout` do plano aprovado (README da 006, "Ajustes", item 3). Conferido contra a `main` em `868b459`, depois do merge da `pedidos/base-do-checkout` (PR #74).

## Objetivo

`POST /api/public/stores/by-host/:host/orders` grava o pedido: recalcula tudo no servidor, confere as regras P1 a P14 numa transação, grava o retrato e emite os eventos. Ainda sem loja, sem acompanhamento e sem painel.

## Ajuste no contrato (decisão 114, que ajusta a 107)

O token de acompanhamento **é gerado pela loja**, junto com a `idempotencyKey`. Sem isso, um pedido repetido (resposta perdida na rede) não teria como devolver o token, porque o banco só guarda o hash. Em `packages/contracts/src/orders.ts`:

```ts
export const PlaceOrderInput = z.object({
  idempotencyKey: z.uuid(),
  trackingToken: TrackingToken,          // novo: 32 bytes aleatórios da loja, em base64url
  …
});
```

O `PlaceOrderResult` não muda: o servidor devolve o mesmo token que recebeu.

## Arquivos

```
packages/contracts/src/orders.ts                         trackingToken no PlaceOrderInput
packages/contracts/src/{pizza,product,well-formed}.ts    a observação do item recusa Unicode quebrado
packages/contracts/test/orders.test.ts                   muda (ver "Testes que mudam")
apps/api/src/modules/orders/index.ts                     novo
apps/api/src/modules/orders/orders.public.routes.ts      novo
apps/api/src/modules/orders/orders.service.ts            novo: placeOrder
apps/api/src/modules/orders/orders.repository.ts         novo
apps/api/src/modules/orders/orders.events.ts             novo: order.created, order.auto_cancel_due
apps/api/src/app.ts                                      storeOriginGuard e o registro das rotas
docs/domains/platform.md                                 a área pública ganha o POST que grava
apps/api/src/modules/orders/__tests__/…                  novos
```

O molde é o módulo `units` (gabarito, decisão 42): rotas, service sem HTTP e repositório só com `TenantTx`.

## O fluxo do `placeOrder`

Na rota: `app.use('/public/stores/by-host/:host/orders', storeOriginGuard)` no `app.ts`, junto dos outros `use`, e a resposta com `cache-control: no-store`, inclusive no erro.

1. `resolvePublicTenant(host)`: `404` para host inexistente ou tenant suspenso.
2. **Repetição (P14):** num `withTenant` curto, procura a `idempotencyKey`. Se achar e o hash do `trackingToken` bater, devolve `200 { number, trackingToken }`, sem cobrar o limite. Se o hash não bater, `403 forbidden`.
3. **Limite:** `throttle.reserveCharges` com `order_ip:<normalizeIp(clientIp(c))>` (20 por hora) e `order_phone:<sha256(tenantId|telefone)>` (10 por hora). A chave nunca leva o telefone em claro.
4. `tenantTimeZone(tenantId)`, antes da transação.
5. **Transação** (`withTenant`):
   1. `orderingConditions(tx, unitId, timeZone)`. `null` → `422 unit_not_found`. `open: false` → `422 store_closed`.
   2. **P5/P6/P7:** entrega exige `delivery.mode !== 'off'` e `delivery.minutes`; retirada exige `pickup.enabled` e `pickup.minutes`. Senão, `422 fulfillment_unavailable`. A taxa: `fixed` → `feeCents`; `neighborhoods` → a do bairro enviado, procurado em `neighborhoods` (que já traz só os ativos da unidade), e `neighborhoodId` nulo ou fora da lista → `422 neighborhood_not_found`; retirada → 0. No modo `fixed`, um `neighborhoodId` enviado é ignorado e o pedido grava bairro nulo.
   3. **P9:** `payments[method]` falso → `422 payment_method_unavailable`. Pix sem `pix` → o mesmo erro.
   4. **P2:** `loadPublicPizzaCatalog(tx)` e `loadPublicProductCatalog(tx)`, **uma vez cada**, e `quotePizza` / `quoteProduct` em cada item. Erro de item → o código da cotação, com `details: [{ path: 'items.<i>', issue: <código> }]` mais os detalhes que a cotação trouxer.
   5. **P8:** subtotal = soma dos `totalCents`. Abaixo de `minOrderCents` → `422 below_min_order`, com `details: [{ path: 'minOrderCents', issue: String(min) }]`.
   6. **P11:** total = subtotal + taxa. Diferente de `expectedTotalCents` → `422 order_total_changed`, com `details: [{ path: 'totalCents', issue: String(total) }]`.
   7. **P10:** `changeForCents` menor que o total → `422 change_too_small`.
   8. **Número (decisão 106):** `insert into unit_order_counters (tenant_id, unit_id, last_number) values (…, 1) on conflict (tenant_id, unit_id) do update set last_number = unit_order_counters.last_number + 1 returning last_number`.
   9. **P13:** com Pix, `pixPayload({ key, merchantName, merchantCity, amountCents: total, txid: 'PED' + number })`.
   10. Insere o pedido (`minutes_min/max` do modo escolhido; `auto_cancel_at = now + autoCancelMinutes`, quando houver; `tracking_token_hash = hashToken(trackingToken)`) e os itens: `position` na ordem do corpo, `name` = `quote.summary` cortado em 300 caracteres (o inteiro fica no `quote`), `size_name` = o nome do tamanho no catálogo (pizza), `unit_price_cents`, `total_cents`, `notes` = `input.notes`, `input` e `quote` como jsonb.
   11. `order.created` no outbox, com `{ orderId, unitId, number }`. Com prazo, `order.auto_cancel_due` com `{ orderId }` e `notBefore: auto_cancel_at`. Sem handler ainda: o `createHandlers` não muda, e o worker marca o evento como processado (`handlers.get(type) ?? []`, em `worker-loop.ts`). O handler do `order.auto_cancel_due` é da `pedidos/cancelamento-automatico`; até lá, o evento sai sem efeito.
6. `201 { number, trackingToken }`.

**Erro nos passos 3 a 5** (P14): o primeiro envio pode ter gravado enquanto a repetição corria. Antes de responder qualquer erro (limite, loja fechada, total, `23505` da chave), refaça o passo 2 numa transação nova e, se achar o pedido, devolva `200`. Sem pedido, o `23505` de `orders_tracking_token_hash_key` (mesmo token com chave nova) vira `403 forbidden`. O contador sobe dentro da transação desfeita, então não sobra número pulado. Resta uma janela aceita: a repetição recusada antes do commit do primeiro envio recebe o erro.

**Log:** a rota registra só `orderId`, `unitId` e `number`. Telefone, nome, endereço e token nunca vão para o log, nem para o payload dos eventos.

## Testes

Em `apps/api/src/modules/orders/__tests__/`: um `fixtures.ts` (tenant com o seed de pizza, produto e funcionamento do forno-alto, um `postOrder(host, body, origin?)` e um corpo válido), `orders.checkout.test.ts`, `orders.concurrency.test.ts` (pool maior, molde do `units.concurrency.test.ts`).

| # | Caso | Esperado |
|---|---|---|
| C1 | Pedido válido no forno-alto: uma pizza meio a meio e um refrigerante, bairro Jardim, Pix | `201`; total = itens + R$ 6,00; `pix_payload` com o total e o `txid` `PED1`; itens com `input` e `quote`; um `order.created` |
| C2 | Segundo pedido da mesma unidade · primeiro de outra unidade | `number` 2 · 1 |
| C3 | Unidade pausada · sem turno | `422 store_closed`, nada gravado em `orders` nem em `unit_order_counters` |
| C4 | Sabor esgotado | `422 flavor_sold_out` com `path` `items.0`, nada gravado |
| C5 | Bairro inativo · de outra unidade · de outro tenant | `422 neighborhood_not_found` nos três |
| C6 | Abaixo do mínimo · retirada desligada · Pix desligado · troco menor que o total | `below_min_order` · `fulfillment_unavailable` · `payment_method_unavailable` · `change_too_small` |
| C7 | `expectedTotalCents` diferente | `422 order_total_changed` com o total certo |
| C8 | Mesma `idempotencyKey` e token duas vezes em sequência · ao mesmo tempo (no teste de concorrência) | Um pedido só; a repetição é `200` com o mesmo número e token |
| C9 | `Origin` de outra loja · ausente · `Content-Type` de formulário | `403` nos três |
| C10 | 11º pedido do mesmo telefone na hora · 21º do mesmo IP | `429` |
| C11 | Host de tenant suspenso | `404` |
| C12 | **Concorrência:** um pedido que espera a trava de uma pausa ou de uma troca de turnos | Recebe `store_closed` depois do commit delas; com rollback, grava (detalhe abaixo) |
| C13 | **Concorrência:** 20 pedidos simultâneos na mesma unidade | Números de 1 a 20, sem repetição |
| C14 | Mudar o preço do sabor depois do pedido | O `quote` e o `total_cents` gravados não mudam |
| C15 | Log de um pedido (`captureLogger`) | Sem telefone, nome, endereço ou token em nenhuma linha |
| C16 | Mesma `idempotencyKey` com outro token | `403`, sem revelar o pedido |
| C17 | Prazo de 15 min ligado na unidade | `auto_cancel_at` = `created_at` + 15 min, e um `order.auto_cancel_due` com `next_attempt_at` igual |
| C18 | Resposta de sucesso e de erro | `cache-control: no-store` nas duas |
| C19 | Produto cujo resumo passa de 300 caracteres | `201`; `name` cortado, `quote.summary` inteiro |
| C20 | Mesmo token com `idempotencyKey` nova | `403`, um pedido só |
| C21 | Nome de um emoji · endereço de três · observação de item com Unicode quebrado | `400` |
| C22 | **Concorrência:** repetição antes do commit do primeiro envio, recusada por loja fechada ou por limite | `200` com o pedido gravado |

**C12, em detalhe** (determinístico, sem depender de sorte; é o teste que a spec 002, 5.1, exige):

1. **Pausa:** abra uma transação de teste com o tenant (`getDb().transaction()` mais `set_config('app.tenant_id', …, true)`), faça `select … from units where id = … for update` e grave `paused_until` = agora + 1 h. Sem fazer o commit, dispare o `placeOrder` (ele fica esperando a linha). Espere ~200 ms, confirme que a promessa ainda não resolveu, faça o commit e confira: `422 store_closed`, nada gravado.
2. **Mesma coisa com rollback:** o pedido grava (`201`).
3. **Turnos:** na transação de teste, pegue o advisory lock `unit-operation:<id>` (`pg_advisory_xact_lock(hashtextextended(…, 0))`, o mesmo do `lockUnitOperationRow`) e apague os turnos. Dispare o pedido, espere, faça o commit: `422 store_closed`.

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| `packages/contracts/test/orders.test.ts` | O corpo base ganha `trackingToken` válido (`'A'.repeat(43)`); nenhuma asserção muda |
| `apps/api/test/routes.test.ts` | `MIDDLEWARE_PATHS` ganha `'/api/public/stores/by-host/:host/orders'` (o `storeOriginGuard`). Se outro teste precisar mudar, pare e relate |

Antes de começar, rode `grep -rn "PlaceOrderInput" apps packages e2e` para confirmar que não há outra chamada.

## Doc

No `docs/domains/platform.md`, seção "API": a frase sobre a área pública passa a dizer que ela tem dois `POST`, o cálculo da pizza (não grava, decisão 60) e o pedido (grava, com o `storeOriginGuard`, o limite e a idempotência da ADR-002). A tabela de prefixos ganha a linha do `storeOriginGuard`. O `docs/domains/pedidos.md` é da `pedidos/aceite`.

## Fora do escopo

`GET` do acompanhamento (`pedidos/acompanhamento`), loja, painel, handler do cancelamento automático, `api-client`.

## Ao terminar

Relatório da etapa 5: C1 a C18, um a um. Commit local, sem push.
