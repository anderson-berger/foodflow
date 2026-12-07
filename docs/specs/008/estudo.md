# Spec 008 — Cupons · estudo do módulo

> Sessão de estudo (decisão 98), 07/12/2026. É a entrada da spec 008, não a spec.
> Conferido contra a `main` em `d86c428`. Decisões tomadas: 130 a 133 (seção 6). As propostas A a P (seção 5) são confirmadas na spec.

## 1. De onde vem

- **H3** (`produto-v1.md`, 6.2): percentual ou valor fixo, com pedido mínimo, validade, limite de usos e o primeiro pedido opcional.
- **Dor relatada:** "cupons difíceis de gerenciar". O piloto tem a tela no MenuDino, mas nenhum cupom cadastrado (6.1). A 008 precisa ser simples de cadastrar, não rica em opções.
- **Checkout** (`produto-v1.md`, item 3): o cupom entra no checkout, e o servidor recalcula tudo (decisão 14). A tabela da seção 4 pede "o motivo claro quando não vale".
- **Pendências de outras specs:** a 006 deixou o pedido sem `discount_cents` até a 008 (seção 15). A 003 deixou para a 008 a faixa de cupom e o ajuste do token dela (Páprica sobre Páprica clara, 4,0:1, reprova no AA).

## 2. Como funciona (rascunho da seção da spec)

1. No admin, o dono cria um cupom: código, desconto (percentual ou valor fixo), pedido mínimo, validade e limites de uso. Pode pausar e retomar.
2. No checkout da loja, o cliente digita o código. A loja pergunta ao servidor, que responde com o desconto ou com o motivo da recusa ("vale a partir de R$ 50", "expirou", "só no primeiro pedido").
3. O desconto aparece numa linha própria, e o total cai.
4. Ao enviar o pedido, o servidor confere o cupom de novo, na mesma transação do pedido. Se ele deixou de valer, nada é gravado, e o cliente vê o motivo.
5. O pedido guarda o código e o valor do desconto (retrato, decisão 14). O Pix e o troco usam o total com desconto.
6. Pedido recusado ou cancelado devolve o uso do cupom.
7. O painel, a comanda e a página do pedido mostram o desconto.

## 3. O que já existe e o cupom reaproveita

| Peça | Onde | Uso no cupom |
|---|---|---|
| Transação do checkout | `placeInTx` (`orders.service.ts`) | Conferir e gravar o cupom no mesmo tx |
| Total esperado | `expectedTotalCents` → `order_total_changed` | Já pega a divergência entre a tela e o servidor |
| Pedido mínimo da loja | `below_min_order`, comparado com o subtotal | Fica antes do desconto (proposta F) |
| Limite por IP e telefone | `throttle.reserveCharges` | Limitar tentativas de código (proposta M) |
| Pix e troco | `pixPayload`, `orders_change_check` | Passam a usar o total com desconto |
| Fuso do tenant | `tenantTimeZone` | Validade em datas locais |
| Permissões | `authz.ts` (`PERMISSIONS`) | Permissão nova para cupons |
| Componentes Balcão | `UiBadge`, tokens da 003 | Faixa de cupom e linha de desconto |

## 4. Lacunas no código

- Não há tabela de cupom, nem módulo `coupons` na API e no admin.
- `orders` não tem desconto. O check `orders_total_check` (`total = subtotal + taxa`) precisa mudar, e o `orders_change_check` segue válido com o total novo.
- O contrato `PlaceOrderInput` não tem código de cupom; `useCheckout` calcula o total sem desconto.
- O painel, a comanda e o acompanhamento não têm linha de desconto.
- O token do texto de cupom não passa no AA.

## 5. Propostas (A a P)

| # | Tema | Proposta |
|---|---|---|
| A | Escopo | Cupom do **tenant**, válido em todas as unidades. Restringir por unidade fica fora (o piloto tem uma) |
| B | Tipos | **Percentual** (1 a 100%) ou **valor fixo**. Um cupom por pedido |
| C | Base | O desconto incide **só no subtotal dos itens**, nunca na taxa. Limitado ao subtotal: o total nunca fica abaixo da taxa |
| D | Arredondamento | Percentual em centavos, **arredondado para baixo** (a loja nunca dá um centavo a mais) |
| E | Código | 3 a 20 caracteres, letras e números, sem diferença entre maiúscula e minúscula (guardado em maiúsculas). Único no tenant |
| F | Pedido mínimo | O mínimo do cupom e o mínimo da loja comparam com o **subtotal antes do desconto** |
| G | Validade | Data de início e de fim opcionais, inclusivas, no fuso do tenant. Mais um liga/desliga (pausar) |
| H | Limite total | Opcional. Conta os pedidos com o cupom que não foram recusados nem cancelados |
| I | Limite por telefone | Opcional (ex.: 1 uso por telefone). Mesma contagem, filtrada pelo telefone |
| J | Primeiro pedido | Opção do cupom: o telefone não tem pedido anterior no tenant, exceto os recusados e cancelados |
| K | Concorrência | No checkout, `select ... for update` na linha do cupom antes de contar os usos. Dois pedidos não estouram o limite. Índice em `orders (tenant_id, coupon_id)` |
| L | Retrato | `orders` ganha `coupon_id` (nulo), `coupon_code` e `discount_cents` (default 0). Check novo: `total = subtotal + taxa − desconto`, `0 ≤ desconto ≤ subtotal`. Cupom usado nunca é apagado, só arquivado |
| M | Prévia na loja | `POST /public/coupons/check` com código, subtotal e telefone. Responde a regra do cupom ou um código de motivo. Throttle por IP, contra quem tenta adivinhar códigos. "Não existe" e "pausado" dão a mesma resposta |
| N | Cálculo na loja | A função pura do desconto (`discountCents(regra, subtotal)`) fica compartilhada entre a API e a loja. Se o carrinho mudar, a loja recalcula sem nova chamada. O servidor continua sendo a fonte da verdade |
| O | Admin | Módulo `coupons`: lista com usos e situação (ativo, pausado, expirado, esgotado), formulário e pausar. Permissão nova `coupons.manage`, para owner e manager |
| P | Faixa na loja | Opção "divulgar na loja": o cupom aparece numa faixa no topo do cardápio, com o token ajustado para o AA. No máximo um cupom divulgado por vez |

### 5.1 Motivos de recusa (texto para o cliente)

| Código | Mensagem |
|---|---|
| `coupon_not_found` | Cupom inválido |
| `coupon_not_started` | Este cupom vale a partir de dd/mm |
| `coupon_expired` | Este cupom expirou |
| `coupon_min_order` | Este cupom vale para pedidos a partir de R$ X |
| `coupon_exhausted` | Este cupom esgotou |
| `coupon_phone_limit` | Você já usou este cupom |
| `coupon_first_order_only` | Este cupom vale só no primeiro pedido |

No envio do pedido, os mesmos códigos voltam do `placeOrder`, e a loja tira o cupom e mostra o motivo.

## 6. Decidido no estudo

| # | Decisão |
|---|---|
| 130 | Entrega grátis fica fora. Os tipos são percentual e valor fixo |
| 131 | A 008 é só cupom. Preço riscado e selo de promoção viram item futuro |
| 132 | Primeiro pedido e limite por telefone usam o telefone sem confirmação. O risco fica aceito na v1; o OTP da 011 pode ser ligado ao cupom depois |
| 133 | A faixa de divulgação entra na 008 (proposta P e tarefa 7) |

### 6.1 Pontos para a spec

- Confirmar as propostas A a O, uma a uma, no "Como funciona" e nas regras.
- **Permissão (O):** a decisão 122 pôs a aparência sob `catalog.manage`, sem permissão nova. Cupom mexe com dinheiro, por isso a proposta é `coupons.manage`. A spec decide entre as duas.
- **Onde fica a função pura (N):** `packages/contracts` ou um pacote novo, como o `product-pricing`. O depcruise decide o que a loja pode importar.

## 7. Riscos

- **Dinheiro:** erro de arredondamento ou de base muda o valor do Pix. A função pura (N) é testada com casos limite (100%, desconto maior que o subtotal, centavos ímpares).
- **Limite estourado em corrida:** coberto pelo lock (K), com teste de concorrência como o `orders.concurrency.test.ts`.
- **Mudança no `orders`:** a migration troca um check numa tabela com dados. Em stage e prod ainda não há pedidos, mas o `lint:sql` vai pedir `not valid` + `validate`, ou um `squawk-ignore` justificado, como nas migrations 004 e 005.
- **Cupom editado depois de usado:** o pedido guarda o retrato (L). Editar o desconto de um cupom usado é permitido e vale só para os pedidos seguintes.

## 8. Divisão sugerida

| Ordem | Tarefa | Módulo | Depende de |
|---|---|---|---|
| 1 | `cupons/regra` — migration (`coupons` e colunas do `orders`), função pura do desconto, testes | cupons | — |
| 2 | `cupons/api-admin` — CRUD, pausar, arquivar e permissão | cupons | 1 |
| 3 | `admin/cupons` — lista e formulário | admin | 2 |
| 4 | `pedidos/cupom` — prévia pública, conferência no `placeInTx`, lock e motivos | pedidos | 1 |
| 5 | `loja/cupom-checkout` — campo, motivo, linha de desconto, total | loja | 4 |
| 6 | `pedidos/desconto-visivel` — desconto no painel, na comanda e no acompanhamento | admin, loja | 4 |
| 7 | `loja/faixa-cupom` — faixa e token (decisão 133) | loja | 2, 5 |
| 8 | `cupons/aceite` — roteiro de ponta a ponta | — | todas |

As trilhas 2→3 e 4→5 podem correr em paralelo depois da 1.

## 9. Pendências

- A spec 008 foi escrita a partir deste estudo: [`../008-cupons.md`](../008-cupons.md).
- A H1 segue assumida (decisão 113). Ela não muda o cupom: se o pedido for para o Consumer, o desconto vai junto.
