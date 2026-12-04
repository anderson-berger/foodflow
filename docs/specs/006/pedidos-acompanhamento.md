# `pedidos/acompanhamento` — O cliente acompanha o pedido pelo link

> Spec [006](../006-pedido.md): seções 9.2, 10.3 e 14.2 (T1–T3); decisões 107, 114 e **116** (token fora da URL) · Depende de: `loja/checkout` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/pedidos-acompanhamento` · Commit: `feat(pedidos): acompanhamento do pedido pelo link (pedidos/acompanhamento)`
> Escrita contra a `main` em `174fadd`, depois do merge da `loja/checkout` (PR #76). Corre junto com a `pedidos/api-painel` (ver "Em paralelo").

## Objetivo

O `GET` público devolve o pedido pelo token, e a página `/pedido` troca a provisória da `loja/checkout`. Ela se atualiza sozinha, mostra o Pix para copiar e o motivo de uma recusa. A página da loja ganha "Acompanhar pedido #N" enquanto houver um pedido aberto no aparelho. Fecha a fatia 006a, menos o e2e E7, que é da `pedidos/aceite`.

## O token fora da URL (decisão 116, que ajusta a 107)

A spec previa o token no caminho (`/pedido/:token` e `…/orders/:token`). Ele sai do caminho, porque o caminho vai para logs, histórico de proxy e o `Referer`:

- **Na loja:** no fragmento, `/pedido#<token>`. O navegador não manda o fragmento ao servidor nem no `Referer`. Por isso a página **não** precisa da meta de referrer.
- **Na API:** no header `X-Order-Token` do `GET`. O caminho não tem segredo.
- **Log:** nenhum header vai para o log (hoje o `request-id.ts` não grava headers; continua assim). O mascaramento do caminho entra como defesa extra.
- O CloudFront precisa repassar o `X-Order-Token` à API (política de origem). Isso fica registrado para o Marco 2, item de infraestrutura.

## Arquivos

```
apps/api/src/modules/orders/orders.public.routes.ts      GET …/orders/track
apps/api/src/modules/orders/orders.service.ts            getPublicOrder
apps/api/src/modules/orders/orders.repository.ts         findPublicByTokenHash
apps/api/src/modules/orders/orders.public.mapper.ts      novo: toPublicOrder
apps/api/src/app.ts                                      no-store na rota nova
apps/api/src/platform/http/middlewares/request-id.ts     loggedPath
apps/api/src/modules/orders/__tests__/orders.tracking.test.ts   novo
packages/api-client/src/http.ts                          RequestOptions ganha headers
packages/api-client/src/public.ts                        getPublicOrder
packages/store-core/src/order/order-status.ts            novo: textos e linha do tempo
packages/store-core/src/order/useOrderTracking.ts        novo
packages/store-core/src/order/useOpenOrder.ts            novo: o "Acompanhar pedido #N"
packages/store-core/src/checkout/orders-storage.ts       forgetOrder
packages/store-core/src/index.ts                         exporta o que a loja usa
apps/loja/src/modules/orders/pages/OrderPage.vue         novo
apps/loja/src/modules/checkout/pages/OrderPlacedPage.vue apagado
apps/loja/src/modules/checkout/pages/CheckoutPage.vue    vai para /pedido#<token>
apps/loja/src/router/routes.ts                           /pedido no lugar de /pedido/:token
apps/loja/src/pages/StorePage.vue                        o link "Acompanhar pedido #N"
packages/store-core/test/order-status.test.ts            novo
packages/store-core/test/useOrderTracking.test.ts        novo
apps/loja/src/__tests__/OrderPage.test.ts                novo
```

## Em paralelo com a `pedidos/api-painel`

- Não toque em `orders.staff.*`, `orders.events.ts`, `index.ts` do módulo nem no `__tests__/fixtures.ts`: helper novo fica no próprio arquivo de teste.
- As duas não editam o mesmo arquivo de teste. O único arquivo em comum é o `app.ts`, em linhas diferentes: aqui, só o `app.use`; lá, só o `register…`.
- **A segunda a entrar na `main` faz rebase** sobre ela e roda de novo a verificação inteira antes do PR.

## API

### Rota

`GET /api/public/stores/by-host/:host/orders/track`, `public: true`, params `PublicHostParams`. O token vem do header `X-Order-Token`, conferido no service com `TrackingToken.safeParse`: ausente ou fora do formato, `400 validation_failed`, sem o valor nos `details`. No `app.ts`, junto da linha que já existe:

```ts
app.use('/public/stores/by-host/:host/orders/track', noStore);
```

O `storeOriginGuard` (que já cobre `…/orders`, mas não `…/orders/track`) não entra: ele só olha escrita.

### `getPublicOrder(host, token)`

1. `resolvePublicTenant(host)`: `404` para host inexistente ou tenant suspenso.
2. `withTenant`: `ordersRepo.findPublicByTokenHash(tx, hashToken(token))`. Sem pedido: `404 not_found`. O hash é comparado no banco, pelo índice único; o token de outro tenant não aparece, por causa do RLS e do `tenant_id`.
3. Os itens, por `position`, numa consulta só, e o nome e o telefone da unidade (join com `units`).
4. `toPublicOrder`, em `orders.public.mapper.ts`.

### `toPublicOrder` (o contrato `PublicOrder` já existe em `contracts/src/orders.ts`)

| Campo | De onde |
|---|---|
| `items` | `name`, `size_name`, `quantity` e `total_cents` de `order_items`. Nada do `input` nem do `quote` |
| `minutes` | `{ min: minutes_min, max: minutes_max }` |
| `pixPayload` | O gravado **só** com `payment_status = 'pending'` e o pedido aberto (fora de `FINAL_STATUSES`); senão, `null` |
| Datas | `toISOString()` |
| `unit` | `{ name, phone }` da unidade |

Nada de telefone, nome ou endereço do cliente: o contrato não tem esses campos, e o mapper não os lê.

### Log (defesa extra)

No `request-id.ts`, o `route: c.req.path` passa por uma função pura do mesmo arquivo:

```ts
/** Um segmento depois de /orders/ nunca vai para o log (spec 006, 9.2; decisão 116). */
export const loggedPath = (path: string): string =>
  path.replace(/(\/public\/stores\/by-host\/[^/]+\/orders\/)(?!track$)[^/]+$/, '$1:token');
```

## Loja

### `api-client`

- `RequestOptions` ganha `headers?: Record<string, string>`, somados aos que o `request` já monta (vale no `GET` também).
- `getPublicOrder: (host, token) => request(\`${storePath(host)}/orders/track\`, PublicOrder, { headers: { 'x-order-token': token } })`.

### `store-core/order`

**`order-status.ts`** (puro):

| Status | Texto |
|---|---|
| `pending` | Aguardando o restaurante |
| `accepted` | Pedido confirmado |
| `preparing` | Em preparo |
| `out_for_delivery` | Saiu para entrega |
| `ready` | Pronto para retirada |
| `completed` | Entregue (entrega) · Retirado (retirada) |
| `rejected` | Pedido recusado |
| `cancelled` | Pedido cancelado |

`timeline(order)` devolve os passos do modo: entrega `pending → accepted → preparing → out_for_delivery → completed`; retirada com `ready` no lugar de `out_for_delivery`. Cada passo com `state: 'done' | 'current' | 'next'`. Recusado ou cancelado: os passos feitos até ali e o encerramento como último, `current`. Use o `acceptedAt` para saber se passou do `accepted`. `isOpen(status)` = fora de `FINAL_STATUSES`.

**`useOrderTracking(token)`:**

- Busca ao montar e a cada **15 s** enquanto o pedido está aberto. Encerrado, para. O intervalo some no `onScopeDispose`.
- Estados: `loading`, `ready`, `not-found` (`404` ou `400`), `error` (falha antes da primeira resposta, com "Tentar de novo").
- Falha numa atualização, com o pedido já na tela: mantém o que tem, mostra "Sem conexão. Tentando de novo." e segue consultando.

**`useOpenOrder()`**, para a página da loja, com o mesmo `getPublicOrder`:

- Lê o `ff.orders.v1` e pega **só o mais novo**; com menos de 24 h, faz um `GET`.
- Aberto: devolve `{ token, number }`. Encerrado (entregue, retirado, recusado ou cancelado): nada, e o atalho some.
- `404`: tira o token do aparelho (`forgetOrder`, novo no `orders-storage.ts`).
- Falha de rede: nada, sem mensagem. Um `GET` por abertura da página, sem repetir.

### Página `/pedido`

- O token sai de `route.hash` (sem o `#`). Sem token: "Pedido não encontrado". O `scrollBehavior` do router não usa o hash; não mude isso, porque `#<token>` não é um seletor válido.
- Número em destaque, a linha do tempo, o prazo ("Previsão: 40–50 min"), os itens com tamanho e valor, subtotal, taxa, total, a forma de pagamento e o troco, e o motivo quando recusado ou cancelado.
- **Pix pendente** (`pixPayload` não nulo): o "copia e cola" num campo só leitura, o botão "Copiar" (`navigator.clipboard.writeText`; "Copiado" por 2 s; sem a API, o campo fica selecionado) e o texto "Depois de pagar, envie o comprovante pelo WhatsApp do restaurante" (H2).
- O telefone da unidade com link `tel:`, como na página da loja, e "Voltar à loja".
- `not-found`: "Pedido não encontrado" e "Voltar à loja".
- Cores só pelos tokens. O visual é o de hoje.

No checkout, o sucesso passa a ir para `/pedido#<token>`.

### Página da loja

Com o `useOpenOrder` devolvendo um pedido, um link "Acompanhar pedido #N" para `/pedido#<token>`, logo abaixo da barra de condições.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| T1 | `GET` com o token de um pedido de entrega | `200`, passa no `PublicOrder`; o corpo não tem o telefone, o nome, o sobrenome nem o endereço do cliente (procure as strings no JSON) |
| T2 | Token de outro tenant · inventado no formato · fora do formato · sem o header | `404` · `404` · `400` · `400` |
| T3 | Pix pago · pedido encerrado (os dois gravados por SQL no teste) | `pixPayload` nulo nos dois; Pix pendente e aberto: o payload |
| T4 | Log do `GET` (`captureLogger`) · `loggedPath` | Nenhuma linha com o token · `…/orders/<x>` vira `…/orders/:token`, e `…/orders/track` fica igual |
| T5 | Resposta `200` e `404` | `cache-control: no-store` nas duas |
| T6 | `timeline` de entrega em preparo · retirada pronta · cancelado depois de aceito · recusado | Os passos e os estados certos |
| T7 | Página com o pedido aberto; o servidor muda o status; 15 s depois (relógio falso) | O status novo na tela; encerrado, nenhuma chamada a mais |
| T8 | Página com Pix pendente | O payload no campo, "Copiar" chama a área de transferência, o texto do WhatsApp |
| T9 | Página de um pedido recusado · token com `404` · sem fragmento | O motivo · "Pedido não encontrado" · "Pedido não encontrado", sem chamada |
| T10 | A chamada da página | Vai para `…/orders/track`, com o token no header `x-order-token` e não na URL |
| T11 | Loja com um pedido aberto no aparelho · entregue · cancelado · `404` | O link "Acompanhar pedido #N" · sem link · sem link · sem link, e o token sai do `ff.orders.v1` |

Os testes da API ficam em `orders.tracking.test.ts`, com o `postOrder` e o `validOrder` do `fixtures.ts` para criar o pedido.

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| `apps/api/test/routes.test.ts` | `MIDDLEWARE_PATHS` ganha `'/api/public/stores/by-host/:host/orders/track'` |
| `apps/loja/src/__tests__/CheckoutPage.test.ts` | O L6 espera a rota `/pedido` com o hash do token, ganha a rota falsa do `GET` e confere o número na página nova, em vez do `h1` "Pedido #12 recebido". O teste "token que não está no aparelho volta para a loja" sai: a página de verdade abre qualquer token (o T9 cobre o `404`) |
| `packages/store-core/test/index.test.ts` | A lista de exports ganha os nomes novos |
| `packages/api-client/__tests__/endpoints.test.ts` | A tabela e o teste do host codificado ganham o `getPublicOrder`; a tabela confere o header |

Nenhum teste de Unidades varre rotas públicas: a rota nova não entra neles. Se outro teste precisar mudar de asserção, pare e relate.

## Verificação

Os comandos do README e `npm run e2e` (montador, E5 e E6 sem mudança). Manual, com a stack local: fazer um pedido com Pix, conferir que a barra de endereço mostra `/pedido#…`, mudar o status por SQL (`update orders set status = 'accepted', accepted_at = now(), version = version + 1 …`) e ver a página mudar em até 15 s. No log da API, a linha do `GET` não tem o token.

## Fora do escopo

Painel e mudança de status pela API (`pedidos/api-painel`), cancelar pelo cliente, notificação, e2e E7 (`pedidos/aceite`), lista de pedidos antigos na loja, configuração do CloudFront.

## Ao terminar

Relatório da etapa 5: T1 a T11, um a um, o resultado do `npm run e2e` e o da validação manual. Commit local, sem push.
