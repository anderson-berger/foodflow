# `pedidos/cancelamento-automatico` — Prazo na unidade, handler do outbox e contagem no cartão

> Spec [006](../006-pedido.md): seções 6.3 (A1 a A4), 9.4, 11.1 (cartão) e 11.3 · Decisões 100 e 112 · Depende de: `admin/painel-pedidos` · Modelo: Sonnet · Revisão Opus: sim (handler do outbox, que muda status de pedido)
> Branch: `feat/pedidos-cancelamento-automatico` · Commit: `feat(pedidos): cancelamento automático do pedido sem resposta (pedidos/cancelamento-automatico)`
> Escrita contra a `feat/admin-alarme-pedidos` em `1e77734`, que vai para a `main` no mesmo PR deste arquivo.
> Corre depois da `admin/alarme-pedidos`: as duas mexem no painel (ajuste 8 do [README](README.md)).

## Objetivo

O dono ou o gerente escolhe, na aba Entrega da unidade, um prazo para o pedido sem resposta: desligado ou de 5 a 60 minutos. Com o prazo ligado, o pedido que continua em Novos quando o prazo vence é cancelado sozinho, com o motivo "O restaurante não confirmou o pedido a tempo". No painel, o cartão do pedido em Novos mostra "cancela em N min".

## O que já existe

- A coluna `unit_settings.auto_cancel_minutes` (check 5–60, nula) e `orders.auto_cancel_at` (`pedidos/migration`).
- O checkout grava `auto_cancel_at` e agenda o `order.auto_cancel_due` para essa hora (`orders.service.ts`, C17).
- O evento `orderAutoCancelDue` em `orders.events.ts`. O `StaffOrder` já traz `autoCancelAt`.
- Falta: o campo no contrato e no `PUT /settings`, o handler, a aba Entrega e o cartão.

## Arquivos

```
packages/contracts/src/operation.ts                           autoCancelMinutes no SettingsFields
packages/contracts/src/orders.ts                              AUTO_CANCEL_REASON
apps/api/src/modules/units/units.operation.repository.ts      tira autoCancelMinutes do Omit do SettingsValues
apps/api/src/modules/units/units.operation.mapper.ts          toSettingsValues e toUnitSettings
apps/api/src/modules/units/units.operation.seed.ts            autoCancelMinutes: null nas duas lojas
apps/api/src/modules/orders/orders.auto-cancel.ts             novo: o handler
apps/api/src/modules/orders/index.ts                          exporta o handler
apps/api/src/platform/outbox/handlers.ts                      registra o handler; createHandlers(logger, clock)
apps/api/src/worker.ts                                        createHandlers(logger, systemClock)
apps/api/src/local.ts                                         idem
apps/api/src/modules/orders/__tests__/orders.auto-cancel.test.ts   novo
apps/admin/src/modules/units/settings-form.ts                 o campo no formulário
apps/admin/src/modules/units/tabs/DeliveryTab.vue             o seletor
apps/admin/src/modules/orders/order-board.ts                  cancelInMinutes no cardView
apps/admin/src/modules/orders/components/OrderCard.vue        "cancela em N min"
docs/domains/unidades.md                                      a configuração nova
docs/domains/platform.md                                      o handler novo (linha "O único evento…")
```

Mais os testes da tabela "Testes que mudam".

## Contrato

```ts
// operation.ts, no SettingsFields (vale para UnitSettings e PutUnitSettingsInput)
autoCancelMinutes: z.number().int().min(5).max(60).nullable(),   // A1; null = desligado

// orders.ts
export const AUTO_CANCEL_REASON = 'O restaurante não confirmou o pedido a tempo'; // S3
```

O campo é obrigatório no `PUT` (o `PUT /settings` troca a linha inteira, como os outros campos). Sem linha de configurações, o `toUnitSettings` devolve `autoCancelMinutes: null`, e o `NO_SETTINGS` do admin também.

## API

- `units.operation.mapper.ts`: `toSettingsValues` grava `autoCancelMinutes: input.autoCancelMinutes`; `toUnitSettings` devolve `row.autoCancelMinutes`.
- Tire o `autoCancelMinutes` do `Omit` do `SettingsValues` e apague o comentário de cima dele ("A coluna autoCancelMinutes é da tarefa…").
- O `units.ordering.ts` já lê a coluna: não muda.
- Seed: `autoCancelMinutes: null` no forno-alto e no nonna-verde (seção 13: o forno-alto segue com o cancelamento desligado).

### Handler (`orders.auto-cancel.ts`)

```ts
import type { Clock } from '../../platform/clock.js';
import type { TenantTx } from '../../platform/db/with-tenant.js';
import type { OutboxEventRow } from '../../platform/outbox/outbox.repo.js';

/** A3. Idempotente: pedido que já saiu de pending (ou não existe) fica como está. */
export function autoCancelDue(clock: Clock): (tx: TenantTx, event: OutboxEventRow) => Promise<void>;
```

1. Lê o `orderId` do `payload` e trava o pedido com `ordersStaffRepo.findForUpdate(tx, orderId)`.
2. Pedido inexistente ou com `status` diferente de `pending`: retorna sem gravar nada (N2).
3. Senão, no mesmo `tx`: `repo.update(tx, id, order.version, { status: 'cancelled', statusReason: AUTO_CANCEL_REASON, finishedAt: <dbNow> })`, com o `repo.dbNow(tx)` como no `setOrderStatus`, e `outbox.append(tx, orderStatusChanged(order, 'pending', 'cancelled'), clock)`.

Não importe o tipo `OutboxHandler` de `handlers.ts`: o `handlers.ts` passa a importar o módulo `orders`, e a volta formaria um ciclo. O tipo acima, escrito por extenso, é compatível com ele.

No `handlers.ts`:

```ts
export function createHandlers(logger: Logger, clock: Clock): HandlerRegistry {
  return new Map([
    ['unit.status_changed', [logEvent(logger)]],
    ['order.auto_cancel_due', [autoCancelDue(clock)]],
  ]);
}
```

O import vem de `../../modules/orders/index.js` (nunca de um arquivo interno do módulo). O `worker.ts` e o `local.ts` passam o `systemClock` que já têm.

O worker já entrega o evento só depois do `next_attempt_at` (= `auto_cancel_at`). O handler não confere a hora de novo.

## Admin

### Aba Entrega

- `SettingsForm` ganha `autoCancelMinutes: number | null`. O `toSettingsForm` copia; o `toPutSettings` manda como está; o `NO_SETTINGS` tem `null`.
- `DeliveryTab.vue`: um `q-select` "Cancelar pedido sem resposta", com `emit-value` e `map-options`, abaixo dos tempos e antes do Salvar. Opções: "Desligado" (`null`), 5, 10, 15, 20, 30, 45 e 60 ("5 min" etc.). Uma linha de ajuda: "Pedido que ficar em Novos esse tempo é cancelado sozinho.".
- Exporte as opções do `settings-form.ts` (`AUTO_CANCEL_OPTIONS`), no molde do `PIX_KEY_TYPES`.

### Cartão

- `OrderCardView` ganha `cancelInMinutes: number | null`: só com `status` `pending` e `autoCancelAt` não nulo; `Math.max(0, Math.ceil((Date.parse(autoCancelAt) − Date.parse(now)) / 60_000))`. Senão, `null`. O `now` é o mesmo que o `cardView` já recebe (o cursor da API): nada de relógio do aparelho.
- `OrderCard.vue`: com `cancelInMinutes` não nulo, um `q-badge` vermelho "cancela em N min" ao lado do "Pix pendente".
- O pedido cancelado pelo worker some de Novos na próxima consulta do painel e vai para Encerrados. O alarme para sozinho, pela regra da `admin/alarme-pedidos` (só toca com `pending`).

## Critérios

| # | Caso | Esperado |
|---|---|---|
| N1 | Prazo de 10 min, pedido `pending`; o handler roda com o `order.auto_cancel_due` dele | `cancelled`, `status_reason` = `AUTO_CANCEL_REASON`, `finished_at` gravado, `version` + 1 e um `order.status_changed` `pending → cancelled` |
| N2 | O mesmo, com o pedido já `accepted` · o handler rodando duas vezes com o pedido `pending` | Nada muda (nem `version`, nem evento novo) · um só `cancelled` e um só `order.status_changed` |
| N3 | `PUT /settings` com `autoCancelMinutes` 4 · 61 · 2,5 | `400` nos três |
| N4 | `PUT /settings` com 15 · depois com `null`; `GET /operation` | `15` · `null`; a coluna acompanha |
| N5 | `createHandlers(logger, clock)` | Tem `order.auto_cancel_due` com um handler; `unit.status_changed` continua |
| N6 | `cardView` de um `pending` com `autoCancelAt` 9 min e 10 s depois do `now` · do mesmo pedido já `accepted` · sem `autoCancelAt` · com o prazo vencido | `10` · `null` · `null` · `0` |
| N7 | `toSettingsForm` → `toPutSettings` com 30 · com `null` | O `autoCancelMinutes` volta igual |

No N1 e no N2, chame o handler direto, dentro do `inTenant` do `orders/__tests__/fixtures.ts`, com o evento lido do banco (como o `eventsOfType` do C17). Para ligar o prazo, use o mesmo `updateTable('unitSettings')` do C17. Não rode o `runSweep` nem o `runWorker` nesse teste: eles pegam eventos de outros testes do mesmo banco.

**Validação manual:**

1. `npm run dev`. No admin, forno-alto, aba Entrega: "Cancelar pedido sem resposta" em 5 min. Salvar e recarregar: continua 5 min.
2. Fazer um pedido na loja. No painel, o cartão em Novos mostra "cancela em 5 min", e o número desce a cada consulta.
3. Esperar o prazo (até 30 s a mais, A4): o pedido vai para Encerrados, o alarme para, e o detalhe mostra o motivo. A página do pedido na loja mostra "Pedido cancelado".
4. Voltar a aba Entrega para "Desligado" e fazer outro pedido: o cartão não mostra a contagem.

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| `apps/api/src/modules/units/__tests__/units.operation.test.ts` | O `toEqual` do O14 ganha `autoCancelMinutes: null`; os corpos de `PUT /settings` ganham o campo |
| `apps/api/src/modules/units/__tests__/fixtures.ts` | O corpo padrão de `PUT /settings` ganha `autoCancelMinutes: null` |
| `apps/api/src/modules/units/__tests__/units.isolation.test.ts` | Corpos de `PUT /settings`, se montados no próprio teste |
| `packages/contracts/test/operation.test.ts` | Entradas válidas ganham o campo; N3 pode entrar aqui |
| `packages/api-client/__tests__/endpoints.test.ts` | Os objetos de `UnitSettings` e `PutUnitSettingsInput` ganham o campo |
| `apps/admin/src/__tests__/unit-operation.test.ts` | Formulários e `UnitSettings` de exemplo ganham o campo |
| `apps/admin/src/__tests__/api-mock.ts` | Idem, se monta configurações |
| `apps/admin/src/__tests__/order-board.test.ts` | Ganha o N6; as asserções do M6 não mudam |
| `apps/api/src/platform/outbox/__tests__/sweep.test.ts` e `worker-loop.test.ts` | `createHandlers(logger)` passa a `createHandlers(logger, clock)`, com o `clock` que o teste já tem. Nenhuma asserção muda |
| `apps/api/src/cli/__tests__/dev-seed.test.ts` | Só se o retrato das configurações tiver os campos; as contagens não mudam |

Em todos, a mudança é **acrescentar o campo** ou o argumento. Nenhum e2e muda: nenhum grava configurações pelo admin (`grep` em `e2e/tests`). Se outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- Cancelamento pela equipe de um pedido `pending` (S2: `pending → cancelled` é só do worker); não mexa no `setOrderStatus`.
- Avisar o cliente além da página do pedido. Reprocessar evento `dead`.
- Mudar o prazo dos pedidos já gravados (A2).
- A varredura agendada de stage e prod (A4): é do deploy, no Marco 2.

## Ao terminar

Relatório da etapa 5: N1 a N7, um a um, e o roteiro manual (que fica para o usuário). Commit local, sem push.
