# Spec 006 — Pedido

> Épico: Operação · Versão: v1 (03/12/2026) · Status: **aprovada** (PR #68; H1 assumida pela decisão 113)
> Gabarito: Spec 000 (Unidades), 004 e 005. Tudo que esta spec não diz segue a 000. **Se divergirem, vale a 000**, exceto nas decisões da seção 3.
> Entrada: [`006/estudo.md`](006/estudo.md). Roteiro: [`ROADMAP.md`](../ROADMAP.md), Marco 1, item 4. Escopo do produto: [`produto-v1.md`](../produto-v1.md), seção 4 (passos 3 a 7), 5.1 ("Checkout", "Acompanhamento"), 5.2 ("Painel de pedidos"), H2, H5, H7 e H9.
> Duas fatias: **006a** (pedido gravado: do carrinho à página do pedido) e **006b** (operação: painel, alarme, comanda e cancelamento automático). Tarefas em [`006/README.md`](006/README.md).

## 1. Objetivo

Fechar o Marco 1: um cliente finaliza o pedido na loja, o restaurante recebe no painel com alarme, aceita, imprime a comanda e avança o status, e o cliente acompanha por um link. O visual é o de hoje (o Balcão é da 003b/c).

## 2. Como funciona

1. No checkout, o cliente informa nome, telefone, entrega (bairro e endereço) ou retirada, forma de pagamento (troco, no dinheiro) e uma observação.
2. A loja envia **o que foi escolhido** em cada item, nunca o preço, e o total que mostrou.
3. O servidor, numa transação só, confere a loja aberta, o bairro, o pedido mínimo, a forma de pagamento e o esgotado, e recalcula itens, taxa e total. Se algo falha, nada é gravado e o cliente vê o motivo.
4. O pedido é gravado com um retrato de nomes, preços, taxa, prazo e Pix. Mudar o cardápio depois não muda o pedido.
5. O cliente vai para a página do pedido, por um link secreto, que se atualiza sozinha. No Pix, ela mostra o "copia e cola" com o valor.
6. O painel do admin consulta os pedidos a cada poucos segundos. Um pedido novo dispara um alarme, que só para quando ninguém mais está esperando resposta.
7. O atendente aceita (e imprime a comanda) ou recusa com motivo, e avança: em preparo, saiu para entrega ou pronto para retirada, concluído. Marca o Pix como pago. Pode cancelar um pedido aceito, com motivo.
8. Se a unidade ligou o cancelamento automático, um pedido sem resposta no prazo é cancelado sozinho.

## 3. Decisões

### 3.1 Já travadas no estudo

| # | Decisão |
|---|---|
| 99 | Um `status` do fluxo e um `payment_status` separado; o status de produção volta com o KDS. Ajusta a 14 |
| 100 | Cancelamento automático do pedido não atendido é configuração da unidade: desligado ou um prazo em minutos |
| 101 | O restaurante pode cancelar um pedido já aceito, com motivo obrigatório |

### 3.2 Aprovadas com esta spec

| # | Proposta | Por quê, em uma linha |
|---|---|---|
| 102 | O item do carrinho guarda a **entrada** (`PizzaItemInput` ou `ProductItemInput`) junto com a cotação, na chave **`ff.cart.v2`**. O `ff.cart.v1` é apagado sem migrar. Ajusta a 91 | O `PizzaQuote` não tem `sizeId`, então o servidor não recalcula a pizza. Não há cliente real para perder o carrinho |
| 103 | A loja envia `expectedTotalCents`. Se o total calculado for outro, `422 order_total_changed`, com os valores novos, e nada é gravado | Não cobrar mais, nem menos, em silêncio |
| 104 | **`POST` público que grava** (ADR-002): o `Origin` tem de ser o próprio endereço da loja; limite por IP e por telefone, no molde do `auth_throttle`; chave de idempotência gerada pela loja. Fecha a pendência da 000 (7.5) e da decisão 60 | Sem cookie não há CSRF. O risco é robô, pedido falso em massa e o mesmo pedido gravado duas vezes |
| 105 | **Loja fechada é conferida na transação que grava**, depois do advisory lock `unit-operation:<id>` e do `for update` na unidade. Cumpre a 002 (5.1) | Pausar passa pelo `for update`; turnos e configurações, pelo advisory lock. Os dois serializam com o pedido |
| 106 | **Número do pedido sequencial por unidade** (#1, #2…), por um contador travado na mesma transação. O UUID segue como id | É o número falado no balcão e escrito na comanda |
| 107 | **Acompanhamento por token aleatório** de 32 bytes; o banco guarda só o hash. A página mostra status, itens, valores, prazo e Pix; não mostra telefone, endereço nem sobrenome | Link encaminhado não expõe dado pessoal (LGPD); molde da sessão (spec 000) |
| 108 | **Painel por consulta periódica** (4 s), com cursor `updatedSince` e **sobreposição de 30 s** na leitura; o painel junta por `id` e `version`. Ajusta a 20 | O cursor puro perde linha de transação que comita fora de ordem. Pedidos ficam em dezenas por noite (H9) |
| 109 | **Sem tabela de clientes** na 006: o pedido grava nome e telefone normalizado, com índice. A 010 cria os clientes a partir dos pedidos | Mantém a 006 menor; 010 e 011 agrupam pelo telefone |
| 110 | **Unidade do pedido:** a loja usa a unidade que mostra (`primaryUnit`). Com mais de uma unidade **aberta**, o checkout mostra um seletor. Fecha a parte da 92 que era da 006 | O piloto tem uma unidade |
| 111 | **Comanda pelo navegador**, numa página com CSS de 80 mm e `window.print()`. Imprimir sem o diálogo é configuração do Chrome do balcão (`--kiosk-printing`), documentada no guia | Sem agente local nem driver. **Depende da H5** |
| 112 | **Cancelamento automático pelo outbox:** o pedido nasce com `auto_cancel_at` e, com o prazo ligado, um evento `order.auto_cancel_due` agendado para essa hora. O handler cancela se o pedido ainda está `pending` | Reusa o worker e o `bindTenant`, sem varredura entre tenants. O handler é idempotente |

**Ajuste de decisões anteriores:** 14 (pela 99), 20 (pela 108), 60 (pela 104), 91 (pela 102).

## 4. Glossário

| Termo | Significado |
|---|---|
| Checkout | A tela e a rota que transformam o carrinho em pedido |
| Retrato (snapshot) | Os nomes, preços e condições copiados para o pedido na hora em que ele foi gravado |
| Token de acompanhamento | O segredo no link da página do pedido. Quem tem o link vê o pedido |
| Pedido aberto | `pending`, `accepted`, `preparing`, `ready` ou `out_for_delivery` |
| Pedido encerrado | `completed`, `rejected` ou `cancelled` |

## 5. Quem faz o quê

| Parte | Responsabilidade |
|---|---|
| **Cliente** (loja) | Finaliza e acompanha. Não cancela pela loja na v1: liga para o restaurante |
| **Atendente, gerente e dono** (`orders.manage`) | Aceitam, recusam, cancelam, marcam como pago e avançam o status |
| **Cozinha** (`orders.advance`) | Vê o painel e avança o preparo (em preparo, pronto ou saiu para entrega) |
| **Dono e gerente** (`units.update`) | Ligam o cancelamento automático na unidade |
| **API** (`modules/orders`) | Recalcula, valida (P1–P14), grava o retrato, controla as transições (S1–S4) e emite os eventos |
| **`store-core`** | Regras do checkout sem visual: taxa, mínimo, opções disponíveis, montagem da entrada e textos de status |
| **Worker** | Cancela o pedido vencido (decisão 112) |

## 6. Regras de domínio

### 6.1 Checkout

| # | Regra |
|---|---|
| P1 | **Itens:** de 1 a 30 por pedido. Cada um é `{ kind: 'pizza', input: PizzaItemInput }` ou `{ kind: 'product', input: ProductItemInput }`, com `quantity` de 1 a 50 |
| P2 | **Recalculado no servidor:** cada item pelo `quotePizza` ou `quoteProduct`, com o cardápio lido **na transação do pedido**. Um erro de item (esgotado, removido, regra violada) devolve o código da cotação com `details.itemIndex` |
| P3 | **Loja aberta** (D3 da 005), com o `now()` do banco e o fuso do restaurante, depois das travas da decisão 105. Fechada ou pausada: `422 store_closed` |
| P4 | **Unidade** do tenant do host. Inexistente: `422 unit_not_found` |
| P5 | **Modo de atendimento:** `delivery` exige o modo de entrega diferente de `off`; `pickup` exige a retirada ligada. Senão, `422 fulfillment_unavailable` |
| P6 | **Taxa:** no modo `fixed`, a `delivery_fee_cents`; no `neighborhoods`, a do bairro enviado, que tem de ser ativo e da unidade (senão `422 neighborhood_not_found`); na retirada, 0 |
| P7 | **Endereço:** na entrega, `addressLine` de 5 a 200 caracteres e `addressDetails` (complemento e referência) até 200. Na retirada, os dois são proibidos (`400`) |
| P8 | **Pedido mínimo** (D8 da 005): o subtotal (soma dos itens, sem a taxa) ≥ `min_order_cents`. Senão, `422 below_min_order`, com `details.minOrderCents` |
| P9 | **Pagamento:** a forma tem de estar ligada na unidade. Senão, `422 payment_method_unavailable` |
| P10 | **Troco:** só no dinheiro. `changeForCents` nulo (sem troco) ou ≥ total. Menor: `422 change_too_small` |
| P11 | **Total** = subtotal + taxa. Diferente de `expectedTotalCents`: `422 order_total_changed` (decisão 103), com `details.totalCents` |
| P12 | **Cliente:** nome de 2 a 80 caracteres; telefone com 10 ou 11 dígitos depois de tirar o que não é número (o check de `units.phone`). Observação do pedido até 280 |
| P13 | **Pix:** com a forma `pix`, o pedido grava o `pixPayload` com o total e o `txid` `PED<número>` (até 25 caracteres, só letras e números) |
| P14 | **Idempotência:** `idempotencyKey` (UUID) único por tenant, enviado com o `trackingToken` que a loja gera (decisão 114). A mesma chave com o mesmo token devolve o pedido já gravado, com `200`, sem conferir mais nada e sem cobrar o limite; com outro token, `403`. Duas chamadas simultâneas com a mesma chave gravam um pedido só |

### 6.2 Status

| # | Regra |
|---|---|
| S1 | **Transições** (função pura `nextStatuses` em `contracts/src/orders.ts`): `pending → accepted \| rejected \| cancelled`; `accepted → preparing \| cancelled`; `preparing → out_for_delivery` (entrega) ou `ready` (retirada), ou `cancelled`; `out_for_delivery \| ready → completed \| cancelled`. Encerrado não muda mais. Outra transição: `422 order_transition_invalid` |
| S2 | **Quem:** aceitar, recusar, cancelar e concluir pedem `orders.manage`; `preparing`, `ready` e `out_for_delivery` pedem `orders.advance` (que o `orders.manage` também tem). `pending → cancelled` é só do worker (decisão 112) |
| S3 | **Motivo:** recusar e cancelar exigem `reason`, de 3 a 200 caracteres (`400` sem ele). O cancelamento automático grava "O restaurante não confirmou o pedido a tempo" |
| S4 | **Concorrência:** toda ação manda o `version`. Diferente: `409 version_conflict`, e o painel recarrega |
| S5 | **Aceitar** aceita um prazo novo (`minutes: { min, max }`, de 1 a 300, min ≤ max). Sem ele, vale o retrato do checkout |
| S6 | **Pagamento:** `payment_status` `pending` ou `paid`, independente do `status`. Marcar e desmarcar pedem `orders.manage` e o `version`. Vale para qualquer forma; o painel destaca o Pix pendente |
| S7 | **Pix pago e pedido cancelado:** permitido. O painel mostra "Pix pago · devolver ao cliente". O estorno é manual, fora do sistema |

### 6.3 Cancelamento automático (decisões 100 e 112)

| # | Regra |
|---|---|
| A1 | `unit_settings.auto_cancel_minutes`: nulo (desligado, o padrão) ou de 5 a 60 |
| A2 | O pedido grava `auto_cancel_at = created_at + prazo` quando o prazo está ligado. Mudar a configuração depois não muda pedidos já gravados |
| A3 | O handler de `order.auto_cancel_due` trava o pedido; se ele está `pending`, grava `cancelled` com o motivo de S3 e emite `order.status_changed`. Em outro status, não faz nada |
| A4 | O worker roda a cada 30 s no local (e na varredura agendada em stage e prod): o cancelamento pode atrasar até esse intervalo |

## 7. Banco (006a, `pedidos/migration`)

Uma migration, no molde da 005: RLS forçado, FK composta, `version` no que a equipe edita.

| Tabela ou coluna | O que é |
|---|---|
| `orders` | `id`, `tenant_id`, `unit_id` (FK composta, sem cascade), `number` (int), `channel` (`storefront`, `pos`, `whatsapp`, `ifood`; decisão 3; default `storefront`), `status`, `payment_status`, `fulfillment` (`delivery`, `pickup`), `payment_method` (`cash`, `pix`, `credit`, `debit`, `meal_voucher`), `change_for_cents`, `customer_name`, `customer_phone`, `neighborhood_id` (FK composta, nula), `neighborhood_name`, `address_line`, `address_details`, `notes`, `subtotal_cents`, `delivery_fee_cents`, `total_cents`, `minutes_min`, `minutes_max`, `pix_payload`, `status_reason`, `auto_cancel_at`, `accepted_at`, `finished_at`, `paid_at`, `tracking_token_hash` (bytea), `idempotency_key` (uuid), `version`, `created_at`, `updated_at` |
| Únicos e índices | `unique (tenant_id, id)`; `unique (tenant_id, unit_id, number)`; `unique (tenant_id, idempotency_key)`; `unique (tracking_token_hash)`; índice `(tenant_id, unit_id, updated_at)` (painel); índice `(tenant_id, customer_phone)` (010) |
| Checks | Os valores das listas acima; dinheiro ≥ 0; `total = subtotal + taxa`; endereço e bairro só na entrega; `change_for_cents` só no dinheiro; `pix_payload` só no Pix; `status_reason` obrigatório em `rejected` e `cancelled` |
| `order_items` | `id`, `tenant_id`, `order_id` (FK composta), `position` (0–29), `kind` (`pizza`, `product`), `quantity`, `name` (o `summary`, para a comanda), `size_name` (pizza), `unit_price_cents`, `total_cents`, `notes`, `input` (jsonb), `quote` (jsonb). `unique (tenant_id, order_id, position)` |
| `unit_order_counters` | PK `(tenant_id, unit_id)`, `last_number` int. Incrementado com `insert … on conflict do update … returning` na transação do pedido |
| `unit_settings.auto_cancel_minutes` | `integer`, nulo, check 5–60 |

Pedidos **não são apagados**: sem `delete` na API e sem cascade a partir de `units`. Retenção e anonimização (LGPD) são da prontidão para prod (Marco 3, item 13).

## 8. Contratos (`packages/contracts/src/orders.ts`)

```ts
OrderStatus = 'pending' | 'accepted' | 'preparing' | 'ready' | 'out_for_delivery'
            | 'completed' | 'rejected' | 'cancelled';
PaymentStatus = 'pending' | 'paid';
PaymentMethod = 'cash' | 'pix' | 'credit' | 'debit' | 'meal_voucher';

OrderItemInput = { kind: 'pizza'; input: PizzaItemInput } | { kind: 'product'; input: ProductItemInput };

PlaceOrderInput = {
  idempotencyKey: uuid;
  unitId: uuid;
  customer: { name: string; phone: string };
  fulfillment: { type: 'delivery'; neighborhoodId: uuid | null; addressLine: string; addressDetails?: string }
             | { type: 'pickup' };
  payment: { method: PaymentMethod; changeForCents?: number | null };
  notes?: string;
  items: OrderItemInput[];          // 1 a 30
  expectedTotalCents: number;
};
PlaceOrderResult = { number: number; trackingToken: string };   // 201, ou 200 na repetição (P14)

PublicOrder = {                     // GET do acompanhamento (decisão 107)
  number, status, paymentStatus, fulfillment: 'delivery' | 'pickup', neighborhoodName: string | null,
  items: { name, quantity, totalCents }[], subtotalCents, deliveryFeeCents, totalCents,
  paymentMethod, changeForCents, pixPayload: string | null,   // só com Pix pendente e pedido aberto
  minutes: { min, max }, statusReason: string | null, createdAt, acceptedAt,
  unit: { name, phone },            // para o cliente ligar
};

StaffOrder = PublicOrder sem o corte de dados + { id, unitId, version, customer, addressLine,
  addressDetails, notes, autoCancelAt, finishedAt, paidAt, items com o quote inteiro };
StaffOrderList = { orders: StaffOrder[]; cursor: string };   // cursor = now() do banco, ISO

SetOrderStatusInput = { version; to: OrderStatus; reason?: string; minutes?: { min; max } };
SetPaymentStatusInput = { version; paid: boolean };

nextStatuses(order: { status; fulfillment }): OrderStatus[];   // S1, pura
```

**Permissões novas** em `authz.ts`: `orders.read` (owner, manager, attendant, kitchen), `orders.advance` (owner, manager, attendant, kitchen), `orders.manage` (owner, manager, attendant). O courier continua sem nada.

**Erros novos:** `422` para `store_closed`, `unit_not_found`, `fulfillment_unavailable`, `neighborhood_not_found`, `payment_method_unavailable`, `below_min_order`, `change_too_small`, `order_total_changed` e `order_transition_invalid`. O limite usa o `429 too_many_attempts` que já existe.

## 9. API

### 9.1 Checkout (006a, `pedidos/api-checkout`)

`POST /api/public/stores/by-host/:host/orders`, módulo novo `apps/api/src/modules/orders`, registrado com `public: true`. Resposta `no-store`.

Ordem:

1. **Origem (decisão 104):** um middleware novo, `storeOriginGuard`, exige `Content-Type: application/json` e um `Origin` cujo hostname é igual ao `:host`. Senão, `403 forbidden`. O `:host` precisa existir em `tenant_domains` (o `resolvePublicTenant` já faz isso).
2. **Repetição (P14):** com a `idempotencyKey` já gravada no tenant, devolve o pedido com `200`.
3. **Limite:** cobra, antes de validar, as chaves `order_ip:<ip>` (20 por hora) e `order_phone:<sha256(tenantId|telefone)>` (10 por hora) no `auth_throttle`. O IP segue a regra da 000 (7.4), inclusive o `/64` do IPv6.
4. **Fuso** do restaurante, lido antes de abrir a transação (como o `setUnitPaused`).
5. **Transação:** advisory lock `unit-operation:<unitId>`, `for update` na unidade, `now()` do banco, P3 a P12 (P2 com o cardápio lido no `tx`), contador, `pixPayload`, inserção do pedido e dos itens, `order.created` no outbox e, com prazo, `order.auto_cancel_due` agendado para `auto_cancel_at`.
6. Grava o hash do `trackingToken` que a loja gerou (decisão 114) e devolve `201 { number, trackingToken }`.

**Módulos tocados:** `pizza-catalog` e `product-catalog` exportam, pelo `index.ts`, a leitura do catálogo público **a partir de um `tx`** (hoje ela abre a própria transação). `units` exporta uma função que, dado o `tx`, toma as travas e devolve o estado, as configurações, os bairros ativos e o nome e telefone da unidade. O `outbox.append` ganha o parâmetro opcional `notBefore`.

**Log:** só ids e o número. Telefone, nome, endereço e token nunca vão para o log.

### 9.2 Acompanhamento (006a, `pedidos/acompanhamento`)

`GET /api/public/stores/by-host/:host/orders/:token` → `PublicOrder`, `no-store`. Token de outro tenant ou inexistente: `404`. O hash é comparado no banco; o token não aparece em log.

### 9.3 Painel (006b, `pedidos/api-painel`)

Sob `/api/staff`, com o escopo de unidade da 000.

| Rota | Permissão | O que faz |
|---|---|---|
| `GET /units/:unitId/orders` | `orders.read` | Sem `updatedSince`: pedidos abertos e os encerrados nas últimas 12 h. Com `updatedSince`: os de `updated_at > updatedSince − 30 s`. Devolve `{ orders, cursor }` |
| `GET /orders/:id` | `orders.read` | Um `StaffOrder` (comanda e link direto) |
| `POST /orders/:id/status` | S2 | `SetOrderStatusInput`; S1, S3, S4, S5. Grava `accepted_at` ou `finished_at`. Emite `order.status_changed` |
| `POST /orders/:id/payment` | `orders.manage` | `SetPaymentStatusInput`; grava `paid_at`. Emite `order.payment_changed` |

Toda ação sobe o `version` e o `updated_at`. Pedido de outra unidade fora do escopo ou de outro tenant: `404`.

### 9.4 Cancelamento automático (006b, `pedidos/cancelamento-automatico`)

- `PUT /staff/units/:unitId/settings` aceita `autoCancelMinutes` (A1); `GET /operation` devolve o campo.
- Handler de `order.auto_cancel_due` (A3), registrado em `createHandlers`.

## 10. Loja

### 10.1 Carrinho (006a, `carrinho/entrada-no-item`)

- `CartItem` ganha `input`: o `PizzaItemInput` ou o `ProductItemInput` que gerou a cotação (decisão 102). O `useAddToCart` e o `useAddProduct` gravam o `input` enviado à cotação.
- A chave passa a `ff.cart.v2`. Ao carregar, o `ff.cart.v1` é apagado.

### 10.2 Checkout (006a, `loja/checkout`)

- **Rota `/checkout`**, aberta pelo "Finalizar pedido" da barra do carrinho. Carrinho vazio volta para `/`.
- **Campos:** nome, telefone (máscara), Entrega ou Retirada (só os ligados), bairro (no modo por bairro), endereço e complemento, forma de pagamento (só as ligadas), "Troco para" (dinheiro, com "Não preciso de troco"), observação.
- **Resumo:** itens, subtotal, taxa, total e prazo. Abaixo do mínimo: aviso e botão desligado.
- **Loja fechada:** o aviso da 005 e o botão desligado. A loja recarrega o estado ao abrir o checkout (pendência 3.2 da 002).
- **Unidade:** decisão 110.
- **Enviar:** a `idempotencyKey` nasce quando o cliente toca em "Fazer pedido" e é reaproveitada nas novas tentativas, até dar certo. Sucesso: esvazia o carrinho, guarda o pedido no aparelho e vai para `/pedido/:token`.
- **Erros:** `order_total_changed` atualiza os valores e pede nova confirmação; erro de item marca o item, com "Remover"; os demais mostram a mensagem do código. `429`: "Muitos pedidos seguidos. Tente em alguns minutos."
- **Dados do cliente no aparelho:** nome, telefone e o último endereço em `ff.customer.v1`, para preencher na próxima vez. Um link "Não sou eu" apaga.
- **`store-core`:** `checkout/` com funções puras (opções disponíveis, taxa, mínimo, validação do formulário, `toPlaceOrderInput`) e o composable `useCheckout`.

### 10.3 Página do pedido (006a, `pedidos/acompanhamento`)

- **Rota `/pedido/:token`.** Consulta a cada 15 s enquanto o pedido está aberto; encerrado, para.
- Mostra o número, uma linha do tempo do status, o prazo, os itens e valores, a forma de pagamento e o troco, o motivo quando recusado ou cancelado, e o telefone da unidade.
- **Pix pendente:** o "copia e cola" num campo só leitura, com "Copiar", e o texto "Depois de pagar, envie o comprovante pelo WhatsApp do restaurante" (H2).
- **Pedidos do aparelho:** `ff.orders.v1` guarda até 10 tokens com número e data. A página da loja mostra "Acompanhar pedido #N" enquanto houver um aberto.
- A página responde com `Referrer-Policy: no-referrer`, para o token não vazar em links externos.

## 11. Admin (006b)

### 11.1 Painel (`admin/painel-pedidos`)

- **Rota `/pedidos`**, primeiro item do menu, com `orders.read`. Seletor de unidade (as do escopo), lembrado no aparelho.
- **Colunas:** Novos (`pending`), Em andamento (`accepted`, `preparing`), Prontos e em entrega (`ready`, `out_for_delivery`) e Encerrados (recolhida, das últimas 12 h). No celular, abas no lugar das colunas.
- **Cartão:** número grande, minutos desde o pedido, primeiro nome, bairro ou "Retirada", total, forma de pagamento, selo "Pix pendente" e, com prazo, "cancela em N min".
- **Detalhe:** tudo do `StaffOrder`, com os itens por extenso (frações e adicionais), observações, os botões de `nextStatuses` que a permissão deixa, "Marcar como pago" e "Imprimir".
- **Recusar e cancelar:** diálogo com motivos prontos ("Fora da área", "Item em falta", "Loja fechando", "Cliente desistiu") e texto livre.
- **"Iniciar turno":** botão em tela cheia ao abrir o painel. Ele libera o áudio, pede a permissão de notificação e liga o bloqueio de tela (Wake Lock). Sem esse clique, o painel funciona sem som e mostra o aviso. A partir da decisão 190, é um cartão no topo da tela de Pedidos, e não tela cheia.
- **Alarme:** toca em loop enquanto houver pedido `pending`. A notificação do navegador sai a cada pedido novo, com o número.
- **Falhas:** três consultas seguidas sem resposta mostram "Sem conexão" em vermelho e tocam um som diferente. `401` para o alarme e mostra "Sessão expirada. Entre de novo."
- As regras ficam em `.ts` testável (`order-board.ts`: juntar pelo cursor, agrupar por coluna, deve tocar).

### 11.2 Comanda (`pedidos/comanda`, depende da H5)

- Rota `/pedidos/:id/comanda`, só a comanda, `@page { size: 80mm auto; margin: 0 }`, fonte monoespaçada, preto no branco.
- Conteúdo: nome da loja, número em destaque, data e hora, cliente e telefone, entrega com bairro, endereço e complemento ou "RETIRADA", itens com quantidade e cada fração e adicional numa linha, observações, subtotal, taxa, total, forma de pagamento e troco, "PIX PAGO" ou "PIX A CONFERIR".
- "Imprimir ao aceitar", ligado por aparelho: aceitar abre a comanda e chama `window.print()`.
- O guia de implantação ganha a configuração do Chrome do balcão (decisão 111).

### 11.3 Cancelamento automático na unidade

A aba **Entrega** ganha "Cancelar pedido sem resposta": Desligado, 5, 10, 15, 20, 30, 45 ou 60 minutos.

## 12. Segurança e privacidade

- O tenant vem do host (loja) ou da sessão (admin), nunca do corpo. `unitId` e `neighborhoodId` são conferidos no tenant, dentro do RLS.
- O isolamento das tabelas novas entra no teste genérico de FK por tenant da 002-T01, se já existir; senão, cada FK composta tem um teste de constraint na migration.
- O token só existe na resposta do checkout e na URL; o banco guarda o hash.
- Telefone, nome e endereço não vão para log nem para o payload dos eventos (os eventos levam ids, número e status).

## 13. Seed

Nenhum pedido no `dev:seed`. O forno-alto segue sempre aberto (005), com o cancelamento automático desligado. O guia de demonstração ganha o roteiro do pedido.

## 14. Critérios de aceite

### 14.1 Checkout (`pedidos/api-checkout`)

| # | Caso | Esperado |
|---|---|---|
| C1 | Pedido válido no forno-alto: uma pizza meio a meio e um refrigerante, bairro Jardim, Pix | `201`; total = itens + R$ 6,00; `pixPayload` com o total e o `txid` `PED1`; itens com `input` e `quote`; um `order.created` |
| C2 | Segundo pedido da mesma unidade · primeiro de outra unidade | `number` 2 · 1 |
| C3 | Unidade pausada · fora do turno | `422 store_closed`, nada gravado (requisito da 002, 5.1) |
| C4 | Sabor esgotado depois de entrar no carrinho | `422 flavor_sold_out` com `itemIndex`, nada gravado |
| C5 | Bairro inativo · de outra unidade · de outro tenant | `422 neighborhood_not_found` nos três |
| C6 | Abaixo do mínimo · retirada desligada · Pix desligado · troco menor que o total | `below_min_order` · `fulfillment_unavailable` · `payment_method_unavailable` · `change_too_small` |
| C7 | `expectedTotalCents` diferente | `422 order_total_changed` com o total certo |
| C8 | Mesma `idempotencyKey` duas vezes, em sequência e ao mesmo tempo | Um pedido só; a segunda resposta é `200` com o mesmo número |
| C9 | `Origin` de outra loja · ausente · `Content-Type` de formulário | `403` nos três |
| C10 | 11º pedido do mesmo telefone na hora · 21º do mesmo IP | `429` |
| C11 | Host de tenant suspenso | `404` |
| C12 | **Concorrência** (`orders.concurrency.test.ts`): pausar a unidade e gravar um pedido ao mesmo tempo, repetido | Nunca termina com a unidade pausada **e** um pedido gravado depois da pausa |
| C13 | **Concorrência:** 20 pedidos simultâneos na mesma unidade | Números de 1 a 20, sem repetição |
| C14 | Mudar o preço do sabor depois do pedido | O pedido antigo mantém o valor (retrato) |
| C15 | Log de um pedido | Sem telefone, nome, endereço ou token |

### 14.2 Carrinho, checkout e acompanhamento (006a)

| # | Caso | Esperado |
|---|---|---|
| K1 | `loadCart` com um `ff.cart.v1` salvo | `[]`, e a chave v1 apagada |
| K2 | Adicionar pizza e produto | O item salvo tem `input` igual ao enviado à cotação |
| L1 | `store-core`: opções com entrega por bairro e retirada ligada · só retirada | As duas · só retirada, já escolhida |
| L2 | `store-core`: `toPlaceOrderInput` do carrinho e do formulário | O `PlaceOrderInput` válido no Zod, com a entrada dos itens |
| L3 | Abaixo do mínimo · loja fechada | Botão desligado com o motivo |
| L4 | `order_total_changed` | Os valores mudam e o botão pede confirmação |
| L5 | Repetir o envio depois de uma falha de rede | A mesma `idempotencyKey` |
| T1 | `GET` do acompanhamento com o token | `PublicOrder` sem telefone, endereço e sobrenome |
| T2 | Token de outro tenant · inventado | `404` |
| T3 | Pix pago · pedido encerrado | `pixPayload` nulo |

### 14.3 Painel (006b)

| # | Caso | Esperado |
|---|---|---|
| B1 | Lista sem cursor | Abertos e encerrados das últimas 12 h, da unidade pedida |
| B2 | Lista com cursor, com um pedido gravado 10 s antes do cursor | O pedido vem (sobreposição de 30 s) |
| B3 | Aceitar com `version` certo · errado | `200` com `accepted_at` · `409` |
| B4 | Transições inválidas (`pending → preparing`, `completed → cancelled`, `ready` num pedido de entrega) | `422 order_transition_invalid` |
| B5 | Recusar sem motivo | `400` |
| B6 | Matriz papel × rota, no molde do Z2 | A cozinha avança o preparo, mas não aceita, não cancela e não marca pago; o courier não lê |
| B7 | Atendente com pedido de unidade fora do escopo | `404` |
| B8 | Marcar como pago e desmarcar | `paid_at` gravado e limpo; `order.payment_changed` |
| N1 | Prazo de 10 min; o worker roda depois de `auto_cancel_at` com o pedido `pending` | `cancelled`, com o motivo de S3 |
| N2 | O mesmo, com o pedido já aceito · evento processado duas vezes | Nada muda nos dois |
| N3 | `autoCancelMinutes` 4 · 61 | `400` |
| M1 | `order-board.ts`: juntar uma resposta com versões mais velhas | Fica a versão maior |
| M2 | `order-board.ts`: deve tocar com um `pending` · sem nenhum | Sim · não |
| M3 | Comanda de um pedido meio a meio com adicional na metade | Cada fração e o adicional com a metade, em linhas separadas |

### 14.4 Ponta a ponta

| # | Caso | Esperado |
|---|---|---|
| E7 | No forno-alto: montar uma pizza, adicionar um refrigerante, finalizar com entrega e Pix; no admin, o pedido aparece em Novos; aceitar, avançar até concluído e marcar como pago; a página do pedido mostra cada status | Verde. O som e a impressão não são conferidos no e2e |

### 14.5 A 006 termina quando

- C, K, L, T, B, N, M e E7 passam.
- O e2e do montador, o E5 e o E6 passam sem mudança.
- O `docs/domains/pedidos.md`, novo, descreve o pedido.
- O roteiro manual está no guia de demonstração: pedido no celular, alarme tocando, aceitar, comanda impressa (se a H5 confirmar), Pix pago no app do banco, link atualizando.

## 15. Fora do escopo

- Integração com o Consumer: fora, pela decisão 113 (seção 16).
- Cupom, frete grátis e cashback: specs 008 e 011. O pedido não tem `discount_cents` até lá.
- Cliente cancelar ou editar o pedido pela loja; o restaurante editar itens de um pedido.
- Pedido agendado (005, seção 15).
- KDS, entregador e status de produção separado (decisão 99).
- Mensagens automáticas por WhatsApp, SMS ou e-mail (H7).
- Clientes, histórico e "mais pedidos" automático: spec 010 (decisões 90 e 109).
- Gateway e confirmação automática do Pix (H2).
- Retenção e anonimização dos dados do cliente: Marco 3, item 13.

## 16. Em aberto

- **H1 (Consumer):** assumida como "não depende" (decisão 113), sem contato com o piloto ainda. Se a resposta vier "depende", esta spec continua valendo, e a escolha entre integrar e trocar de piloto é feita antes do Marco 2 (`produto-v1.md`, H1).
- **H5 (impressão):** se o piloto não imprime, a tarefa `pedidos/comanda` sai do Marco 1.
- **Limites da decisão 104** (20 por IP e 10 por telefone, por hora): conferir com o volume do piloto (H9) antes do stage.
