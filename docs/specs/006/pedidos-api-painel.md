# `pedidos/api-painel` — A API do painel de pedidos

> Spec [006](../006-pedido.md): seções 6.2 (S1–S7), 9.3 e 14.3 (B1–B8); decisões 99, 101 e 108 · Depende de: `pedidos/api-checkout` · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/pedidos-api-painel` · Commit: `feat(pedidos): API do painel de pedidos (pedidos/api-painel)`
> Escrita contra a `main` em `174fadd`, depois do merge da `loja/checkout` (PR #76). Corre junto com a `pedidos/acompanhamento` (ver "Em paralelo").

## Objetivo

As rotas de staff que o painel usa: listar os pedidos da unidade com cursor, abrir um pedido, mudar o status e marcar o pagamento. Ainda sem tela (`admin/painel-pedidos`) e sem `api-client` para elas.

## Arquivos

```
apps/api/src/modules/orders/orders.staff.routes.ts       novo
apps/api/src/modules/orders/orders.staff.service.ts      novo
apps/api/src/modules/orders/orders.staff.repository.ts   novo
apps/api/src/modules/orders/orders.staff.mapper.ts       novo: toStaffOrder
apps/api/src/modules/orders/orders.events.ts             order.status_changed e order.payment_changed
apps/api/src/modules/orders/index.ts                     exporta registerOrdersStaffRoutes e os tipos dos eventos
apps/api/src/app.ts                                      registra as rotas
apps/api/src/modules/orders/__tests__/orders.staff.test.ts         novo
apps/api/src/modules/orders/__tests__/orders.staff.routes.test.ts  novo: a matriz B6
```

## Em paralelo com a `pedidos/acompanhamento`

- Não toque em `orders.public.*`, `orders.service.ts`, `orders.repository.ts` nem no `__tests__/fixtures.ts` do módulo: helper novo fica no próprio arquivo de teste.
- As duas não editam o mesmo arquivo de teste: os testes de Unidades abaixo são só desta, porque a rota pública da outra não tem `:unitId` nem `/staff`. O único arquivo em comum é o `app.ts`, em linhas diferentes: aqui, só o `register…`; lá, só o `app.use`.
- **A segunda a entrar na `main` faz rebase** sobre ela e roda de novo a verificação inteira antes do PR. O ROADMAP e o README da 006 vão na branch da outra; esta não os toca.

Molde: o módulo `units` (gabarito, decisão 42). Rotas só com contrato, permissão e chamada; o service sem HTTP, com o escopo de unidade antes de qualquer leitura (`inUnitScope`, como o `assertUnit` do `units.operation.service.ts`); o repositório só com `TenantTx`. Uma transação por caso de uso.

## Rotas

Sob `/api/staff`, que já tem `originGuard`, `session`, `tenantContext` e `no-store`. Os contratos já existem em `contracts/src/orders.ts`.

| Rota | Permissão na rota | Entrada | Saída |
|---|---|---|---|
| `GET /staff/units/:unitId/orders` | `orders.read` | query `StaffOrderListQuery` | `StaffOrderList` |
| `GET /staff/orders/:id` | `orders.read` | — | `StaffOrder` |
| `POST /staff/orders/:id/status` | `orders.advance` (a menor; o service confere a do destino) | `SetOrderStatusInput` | `StaffOrder` |
| `POST /staff/orders/:id/payment` | `orders.manage` | `SetPaymentStatusInput` | `StaffOrder` |

`:id` é validado como `z.uuid()`.

## Service

A ordem das recusas vale para as quatro rotas: **acesso à unidade primeiro**, e a permissão do papel, quando não depende do pedido, **antes de carregá-lo**.

### Lista (decisão 108)

- Unidade fora do escopo ou de outro tenant: `404`, antes de ler pedidos.
- **Sem `updatedSince`:** os abertos (fora de `FINAL_STATUSES`) e os encerrados com `finished_at > now() − 12 h`.
- **Com `updatedSince`:** `updated_at > updatedSince − 30 s`, abertos e encerrados.
- `cursor` = o `now()` do banco, lido na mesma transação (`select now()`), em ISO.
- Ordem: `created_at`, depois `number`. Os itens de todos os pedidos numa consulta só (`where order_id in (…)`, por `position`).

### Detalhe

Pedido de outro tenant, inexistente ou de unidade fora do escopo: `404`.

### Status (S1–S5)

Nesta ordem:

1. **S2, antes de carregar:** `ROLE_PERMISSIONS[ctx.role]` sem `permissionFor(to)`: `403 forbidden`. Depende só do papel e do destino.
2. Numa transação, o pedido lido `for update`. Inexistente, de outro tenant ou de unidade fora do escopo: `404`.
3. **S4:** `version` diferente: `409 version_conflict`.
4. **S1:** `to` fora de `nextStatuses(order)`: `422 order_transition_invalid`. O `nextStatuses` já deixa de fora o `pending → cancelled`, que é só do worker (decisão 112).
5. Grava: `status = to`, `version + 1`, `updated_at = now()`, e mais:
   - `accepted`: `accepted_at = now()`; com `minutes` (S5), troca `minutes_min` e `minutes_max`.
   - `rejected` e `cancelled`: `status_reason = reason` (o contrato já exige o motivo, S3) e `finished_at = now()`.
   - `completed`: `finished_at = now()`.
6. `order.status_changed` no outbox: `{ orderId, unitId, number, from, to }`.

Os checks da migration (`orders_finished_check`, `orders_accepted_check`, `orders_reason_check`) são a última barreira; o service não deve depender deles.

### Pagamento (S6, S7)

A permissão (`orders.manage`) já foi conferida na rota. Nesta ordem:

1. Numa transação, o pedido lido `for update`. Inexistente, de outro tenant ou fora do escopo: `404`.
2. **Já no estado pedido** (pago e `paid: true`, ou pendente e `paid: false`): devolve o pedido atual com `200`, **sem gravar e sem outbox**, antes de olhar o `version`.
3. `version` diferente: `409 version_conflict`.
4. `paid: true` grava `payment_status = 'paid'` e `paid_at = now()`; `false`, `pending` e `paid_at` nulo. `version + 1`, `updated_at = now()` e `order.payment_changed`: `{ orderId, unitId, number, paid }`.

Vale em qualquer status, inclusive cancelado (S7).

### Eventos

Os dois tipos novos vão em `orders.events.ts`, no molde dos que já existem. Nenhum handler: o worker marca como processado. Nunca levam telefone, nome ou endereço.

## `toStaffOrder`

O `StaffOrder` completo: os campos do `PublicOrder` **sem o corte** (o `pixPayload` vem sempre que gravado), mais `id`, `unitId`, `version`, `customer` (nome e telefone), `addressLine`, `addressDetails`, `notes`, `autoCancelAt`, `finishedAt`, `paidAt`, `updatedAt` e os itens com `kind`, `position`, `quantity`, `name`, `sizeName`, `unitPriceCents`, `totalCents`, `notes` e o `quote` do jsonb. Datas em ISO. Nos testes, toda resposta passa no `StaffOrder.parse`.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| B1 | Lista sem cursor, com pedidos abertos, um encerrado há 1 h, um há 13 h e um de outra unidade | Os abertos e o de 1 h, da unidade pedida; `cursor` em ISO |
| B2 | Lista com cursor, com um pedido cujo `updated_at` é 10 s antes do cursor (por SQL) · um 40 s antes | Vem · não vem |
| B3 | Aceitar com `version` certo · errado · a cozinha aceitando um pedido de outra unidade | `200` com `accepted_at` e `version` + 1 · `409` · `403` (a permissão vem antes de carregar) |
| B4 | `pending → preparing` · `completed → cancelled` · `ready` num pedido de entrega · `pending → cancelled` | `422 order_transition_invalid` nos quatro |
| B5 | Recusar sem motivo | `400` |
| B6 | Matriz papel × rota (molde do Z2 de `units.routes.test.ts`), com uma lista das rotas que cobre todas as de `/staff/orders` e `/staff/units/:unitId/orders` | A cozinha lê e avança (`preparing`), mas não aceita, não recusa, não cancela e não marca pago; o courier não lê |
| B7 | Atendente com escopo em U1, nas quatro rotas, com pedido ou unidade de U2 · dono de outro tenant | `404` em tudo, nada muda |
| B8 | Marcar como pago e desmarcar · marcar duas vezes, a segunda com o `version` antigo | `paid_at` gravado e limpo, um `order.payment_changed` em cada · a segunda devolve `200` com o pedido atual, sem gravar, sem evento e sem `409` |
| B9 | Aceitar com `minutes: { min: 50, max: 70 }` · cancelar um aceito com motivo · concluir | Prazo trocado · `status_reason` e `finished_at` · `finished_at` |
| B10 | Cada mudança de status | Um `order.status_changed` com `from` e `to`, sem dado pessoal |

Para criar os pedidos, use o `postOrder` e o `validOrder` do `fixtures.ts` do módulo; para o login por papel, o `signInMember` de `units/__tests__/fixtures.ts`. Para levar um pedido a um status sem passar pela rota (B4, B1), use SQL no teste.

### Testes que mudam

A rota nova `/staff/units/:unitId/orders` entra nos filtros de três testes de Unidades:

| Arquivo | Mudança |
|---|---|
| `apps/api/src/modules/units/__tests__/units.routes.test.ts` | O filtro da matriz Z2 tira as rotas terminadas em `/orders` (comentário: são do módulo de pedidos, cobertas pelo B6) |
| `apps/api/src/modules/units/__tests__/units.operation.routes.test.ts` | Nada, se o `OPERATION_SUFFIXES` não mudar. Confira |
| `apps/api/src/modules/units/__tests__/units.isolation.test.ts` | O `BY_ID` ganha `{ method: 'GET', path: '/staff/units/:unitId/orders' }`: o `404` fora do escopo e no outro tenant vale para ela também |

Se outro teste precisar mudar de asserção, pare e relate. Antes de começar, rode `grep -rn "registeredRoutes" apps/api/src --include=*.test.ts` e confira cada filtro.

## Fora do escopo

Tela do painel, alarme e `api-client` (`admin/painel-pedidos`), handler do cancelamento automático e `autoCancelMinutes` na configuração (`pedidos/cancelamento-automatico`), comanda (`pedidos/comanda`), `GET` público (`pedidos/acompanhamento`).

## Ao terminar

Relatório da etapa 5: B1 a B10, um a um. Commit local, sem push.
