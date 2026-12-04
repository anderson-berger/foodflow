# `admin/painel-pedidos` — O painel de pedidos: lista, colunas e consulta periódica

> Spec [006](../006-pedido.md): seção 11.1 (rota, colunas, cartão, falhas e `order-board.ts`), 14.3 (M1); decisão 108 · Depende de: `pedidos/api-painel` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/admin-painel-pedidos` · Commit: `feat(admin): painel de pedidos com consulta periódica (admin/painel-pedidos)`
> Escrita contra a `main` em `ae73c29`, depois do merge da `pedidos/api-painel` (PR #77) e da `pedidos/acompanhamento` (PR #78).
> **Primeira de três** (ajuste 8 do [README](README.md)): esta mostra os pedidos; a `admin/acoes-pedido` abre o detalhe e muda o status; a `admin/alarme-pedidos` toca o alarme.

## Objetivo

A página `/pedidos` do admin: escolher a unidade, ver os pedidos em colunas por status e receber os novos sozinha, a cada 4 s, pelo cursor da API. Ainda sem detalhe, sem ações e sem som.

## Arquivos

```
packages/api-client/src/orders-staff.ts                      novo: as quatro rotas do painel
packages/api-client/src/index.ts                             registra o ordersStaffApi
packages/api-client/__tests__/endpoints.test.ts              quatro entradas novas na tabela ENDPOINTS
apps/admin/src/modules/orders/order-board.ts                 novo: regras puras
apps/admin/src/modules/orders/useOrderBoard.ts               novo: unidade, consulta periódica, falhas
apps/admin/src/modules/orders/pages/OrdersPage.vue           novo
apps/admin/src/modules/orders/components/OrderCard.vue       novo
apps/admin/src/modules/orders/routes.ts                      novo
apps/admin/src/router/routes.ts                              inclui ordersRoutes
apps/admin/src/layouts/MainLayout.vue                        "Pedidos", primeiro item do menu
apps/admin/src/__tests__/api-mock.ts                         os quatro nomes novos
apps/admin/src/__tests__/fixtures.ts                         staffOrder(overrides)
apps/admin/src/__tests__/order-board.test.ts                 novo
apps/admin/src/__tests__/order-board-polling.test.ts         novo
```

Molde: o módulo `catalog-availability` do admin. As regras ficam em `.ts` puro (como o `availability.ts`), o estado e as chamadas num composable (como o `useAvailability.ts`), e a página só desenha. O `api-client` segue o `units-operation.ts`.

## `api-client` (`orders-staff.ts`)

As quatro rotas da `pedidos/api-painel` entram já aqui, para as duas tarefas seguintes não mexerem no pacote. Os contratos estão em `contracts/src/orders.ts`.

| Função | Chamada | Schema da resposta |
|---|---|---|
| `listStaffOrders(unitId, updatedSince?)` | `GET /staff/units/:unitId/orders`, com `?updatedSince=<ISO>` só quando vier (use `URLSearchParams`) | `StaffOrderList` |
| `getStaffOrder(orderId)` | `GET /staff/orders/:id` | `StaffOrder` |
| `setOrderStatus(orderId, input: SetOrderStatusInput)` | `POST /staff/orders/:id/status` | `StaffOrder` |
| `setOrderPayment(orderId, input: SetPaymentStatusInput)` | `POST /staff/orders/:id/payment` | `StaffOrder` |

Ids com `encodeURIComponent`, como no `units-operation.ts`. No `endpoints.test.ts`, uma entrada por função, com uma fixture `staffOrder` que passa no `StaffOrder.parse`. A `listStaffOrders` entra duas vezes: com e sem `updatedSince`, conferindo a URL.

## Regras puras (`order-board.ts`)

Sem Vue, sem `api`, sem relógio do aparelho: o "agora" é sempre o `cursor` da última resposta (o `now()` do banco). Assim, os minutos não dependem do relógio do PC do balcão.

```ts
export type BoardColumn = 'new' | 'in_progress' | 'ready' | 'closed';

export const COLUMN_TITLES: Record<BoardColumn, string> = {
  new: 'Novos',
  in_progress: 'Em andamento',
  ready: 'Prontos e em entrega',
  closed: 'Encerrados',
};

/** Junta a resposta ao que já está na tela: por id, fica a versão maior (decisão 108). */
export function mergeOrders(current: StaffOrder[], incoming: StaffOrder[]): StaffOrder[];

/** Tira os encerrados com finishedAt antes de now − 12 h. Abertos nunca saem. */
export function pruneClosed(orders: StaffOrder[], now: string): StaffOrder[];

/** Coluna de cada status (11.1). */
export function columnOf(status: OrderStatus): BoardColumn;

/** As quatro colunas, sempre presentes. Abertas: o mais antigo primeiro (createdAt, depois number).
 *  Encerrados: o finishedAt mais recente primeiro. */
export function groupByColumn(orders: StaffOrder[]): Record<BoardColumn, StaffOrder[]>;

export interface OrderCardView {
  number: number;          // "#12" fica para o template
  minutes: number;         // inteiros desde createdAt até now, nunca negativo
  firstName: string;       // primeira palavra do nome
  place: string;           // neighborhoodName; sem bairro: "Entrega"; retirada: "Retirada"
  totalCents: number;
  payment: string;         // "Dinheiro", "Pix", "Cartão de crédito", "Cartão de débito", "Vale-refeição"
  pixPending: boolean;     // paymentMethod 'pix' e paymentStatus 'pending'
}
export function cardView(order: StaffOrder, now: string): OrderCardView;
```

- `mergeOrders`: pedido novo entra; com o mesmo `id`, fica o de `version` maior (empate: o que já estava). A ordem da saída não importa: quem ordena é o `groupByColumn`.
- Os rótulos de pagamento são uma constante neste arquivo. O admin não importa o `store-core` (é da loja).
- "cancela em N min" no cartão é da `pedidos/cancelamento-automatico`. Não entra aqui.

## Estado (`useOrderBoard.ts`)

```ts
export const ORDERS_UNIT_KEY = 'ff.admin.orders-unit.v1';
export const POLL_MS = 4_000;
export const OFFLINE_AFTER = 3;
export const OFFLINE_MESSAGE = 'Sem conexão. Tentando de novo…';

export function useOrderBoard(): {
  units: Ref<Unit[]>;
  unitId: Ref<string | null>;
  orders: Ref<StaffOrder[]>;         // já com mergeOrders e pruneClosed
  now: Ref<string | null>;           // o cursor da última resposta
  columns: ComputedRef<Record<BoardColumn, StaffOrder[]>>;
  loading: Ref<boolean>;             // só a primeira carga da unidade
  error: Ref<string | null>;         // erro da lista de unidades ou da primeira carga
  offline: Ref<boolean>;             // OFFLINE_AFTER falhas seguidas
  start(): Promise<void>;            // carrega as unidades, escolhe a unidade e começa a consultar
  stop(): void;
  selectUnit(id: string): void;
};
```

1. **Unidade:** `start` chama `api.listUnits()` (já vem só o escopo). Usa a do `localStorage[ORDERS_UNIT_KEY]` se ela estiver na lista; senão, a primeira. Sem unidade nenhuma: `unitId` nulo, nada é consultado, e a página mostra "Nenhuma unidade disponível.". `selectUnit` grava a chave, zera `orders`, o cursor e as falhas, e faz uma carga nova. O `localStorage` é lido com `try`, como em `store-core/src/cart/storage.ts`: sem ele, o painel funciona sem lembrar.
2. **Consulta:** a primeira sem `updatedSince`, que substitui `orders`; as seguintes com o `cursor` anterior, juntadas por `mergeOrders`. Depois de cada resposta, `pruneClosed(orders, cursor)` e `now = cursor`.
3. **Ritmo:** `setTimeout` de `POLL_MS` **depois** que a resposta chega (com ou sem erro), nunca `setInterval`: uma consulta lenta não empilha outra. Resposta de uma unidade que já não é a escolhida é descartada.
4. **Falhas:** qualquer erro, menos `401`, conta uma falha. Na `OFFLINE_AFTER`-ésima seguida, `offline = true`; a próxima resposta boa zera o contador e volta a `false`. Os pedidos na tela ficam como estão.
5. **`401`:** para de consultar. O `createSessionErrorHandler` do boot já limpa a sessão e leva ao login. A mensagem "Sessão expirada" e o fim do alarme são da `admin/alarme-pedidos`.
6. **`stop`:** limpa o timer. A página chama `start` no `onMounted` e `stop` no `onUnmounted`.

## Página (`OrdersPage.vue` e `OrderCard.vue`)

- **Rota** `pedidos`, com `meta: { permission: 'orders.read' }`, em `modules/orders/routes.ts`. O redirecionamento da raiz continua em `/unidades`.
- **Menu:** "Pedidos", ícone `receipt_long`, **primeiro** item do drawer, com `v-if="session.can('orders.read')"`.
- **Topo:** título "Pedidos" e o `q-select` da unidade. Com uma unidade só, o nome no lugar do seletor.
- **`offline`:** um `q-banner` vermelho (`bg-negative text-white`, `role="alert"`) com o `OFFLINE_MESSAGE`, acima das colunas.
- **Colunas** (tela `md` ou maior, pelo `useQuasar().screen`): Novos, Em andamento, Prontos e em entrega, lado a lado, com a contagem no título. Encerrados num `q-expansion-item` fechado, abaixo.
- **Celular** (menor que `md`): `q-tabs` com as quatro colunas e a contagem; um `q-tab-panel` por coluna.
- **Cartão** (`OrderCard.vue`, recebe o `OrderCardView`): número grande (`#12`), "há N min", primeiro nome, lugar, total em reais (o `formatCents` do `pizza-catalog/money.ts` do admin), forma de pagamento e o selo "Pix pendente" (`q-badge color="orange"`). Sem clique nesta tarefa.
- **Vazio:** cada coluna sem pedido mostra "Nenhum pedido.".

## Critérios

| # | Caso | Esperado |
|---|---|---|
| M1 | `mergeOrders` com uma resposta que traz um pedido em `version` 3 (na tela, 2), outro em `version` 1 (na tela, 2) e um pedido novo | Fica a 3, fica a 2, o novo entra |
| M4 | `groupByColumn` com um pedido de cada um dos oito status | `pending` em Novos; `accepted` e `preparing` em Em andamento; `ready` e `out_for_delivery` em Prontos; os três finais em Encerrados. Abertos do mais antigo ao mais novo; encerrados do mais recente ao mais antigo |
| M5 | `pruneClosed` com um encerrado há 11 h, um há 13 h e um aberto de 20 h atrás | Sai só o de 13 h |
| M6 | `cardView`: "Maria Souza" · retirada · entrega sem bairro · Pix pendente · Pix pago · criado 7 min e 59 s antes do `now` | "Maria" · "Retirada" · "Entrega" · `pixPending` true · false · `minutes` 7 |
| M7 | Consulta (timers falsos): `start` e dois avanços de 4 s | 1ª chamada sem `updatedSince`; 2ª com o `cursor` da 1ª; 3ª com o da 2ª; um pedido que mudou de status na 2ª muda de coluna |
| M8 | Duas falhas · três falhas · três falhas e uma resposta boa | `offline` false · true · false |
| M9 | `401` na consulta | Depois de avançar 20 s, nenhuma chamada nova |
| M10 | Unidade lembrada na lista · lembrada fora da lista · `selectUnit` | Usa a lembrada · usa a primeira · grava a chave, zera os pedidos e chama sem `updatedSince` |
| M11 | Resposta da unidade antiga chega depois do `selectUnit` | Descartada |
| M12 | `stop` (a página desmontada) | Nenhuma chamada nova depois de avançar 20 s |
| M13 | `endpoints.test.ts` | As quatro funções na tabela; `listStaffOrders` com e sem `updatedSince` |

Nos testes do composable, `vi.useFakeTimers()` e o `api-mock`, no molde do `availability.test.ts`. Para esperar as promessas entre os avanços, use `vi.advanceTimersByTimeAsync`.

**Validação manual:** `npm run dev`, entrar como dono do forno-alto, abrir `/pedidos`, fazer um pedido na loja e ver o cartão em Novos em até 4 s. Mudar o status por `curl` ou SQL e ver o cartão mudar de coluna. Parar a API e ver o aviso "Sem conexão" depois de cerca de 12 s; subir de novo e ver o aviso sumir. Repetir no celular (DevTools), com as abas.

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| `packages/api-client/__tests__/endpoints.test.ts` | Entradas novas na `ENDPOINTS` (o teste "a tabela cobre todas as funções do cliente" exige). Nenhuma asserção muda |
| `apps/admin/src/__tests__/api-mock.ts` | Os quatro nomes novos na lista |
| `apps/admin/src/__tests__/fixtures.ts` | `staffOrder(overrides)` novo |

Nenhum e2e muda: o redirecionamento da raiz continua em `/unidades`, e o smoke procura a unidade pelo texto. Se outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- Clique no cartão, detalhe, botões de status, "Marcar como pago", diálogo de motivo e conflito de versão: `admin/acoes-pedido`.
- "Iniciar turno", alarme, notificação do navegador, Wake Lock, som do "Sem conexão" e a mensagem "Sessão expirada": `admin/alarme-pedidos`.
- "cancela em N min" no cartão: `pedidos/cancelamento-automatico`. "Imprimir": `pedidos/comanda`.
- Abrir o admin direto em `/pedidos`. Mudar a API.

## Ao terminar

Relatório da etapa 5: M1 e M4 a M13, um a um, e a validação manual. Commit local, sem push.
