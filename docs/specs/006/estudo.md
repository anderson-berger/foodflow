# Spec 006 — Pedido · estudo do módulo

> Sessão de estudo (decisão 98), 03/12/2026. É a entrada da spec 006, não a spec.
> Conferido contra a `main` em `4c163d8`. Decisões já tomadas: 99, 100 e 101. As propostas A a K (seção 5) são confirmadas na spec.

## 1. Ressalva: H1

A H1 (o pedido precisa cair no Consumer?) segue em aberto. O núcleo do pedido existe nos dois cenários; se a resposta for "sim", entra uma integração por cima. A spec pode ser escrita, mas **só é aprovada depois da resposta da H1** (ROADMAP, Marco 0).

## 2. Como funciona (rascunho da seção da spec)

1. O cliente sai do carrinho para o checkout: nome, telefone, entrega ou retirada, bairro e endereço, forma de pagamento (troco, no dinheiro) e observação.
2. A loja envia **o que foi escolhido**, nunca o preço. O servidor recalcula itens, taxa e total.
3. Na mesma transação, o servidor confere: loja aberta, bairro atendido, pedido mínimo, forma de pagamento ligada e nada esgotado. Se algo falha, nada é gravado e o cliente vê o motivo.
4. O pedido é gravado com um retrato de nomes, preços, taxa e prazo (decisão 14). Mudar o cardápio depois não muda o pedido.
5. O cliente vai para a página do pedido, por um link secreto, que se atualiza sozinha. No Pix, ela mostra o "copia e cola" com o valor.
6. No admin, o pedido entra no painel com um alarme que só para quando alguém atende.
7. O atendente aceita (sai a comanda) ou recusa com motivo, e avança o status até concluir. No Pix, marca como pago. Pode cancelar um pedido aceito, com motivo.
8. Se o restaurante ligar o cancelamento automático, um pedido não atendido no prazo é cancelado sozinho.

## 3. O que já existe e o pedido reaproveita

| Peça | Onde | Uso no pedido |
|---|---|---|
| Preço da pizza e do produto | `quotePizza` (`pizza-pricing`) e `quoteProductPure` (`product-pricing`) | Recalcular cada item |
| Esgotado | Erros `*_sold_out` da cotação | Recusar o item que esgotou depois de entrar no carrinho (004, seção 15) |
| Estado de "aberta" | `opening-hours`, `unit_shifts`, `units.paused_until`, `tenants.time_zone` | Recusar com a loja fechada |
| Entrega, bairros, mínimo, pagamentos | `unit_settings`, `unit_neighborhoods` | Regras D3, D7, D8 e D10 (005, seção 14) |
| Pix | `pixPayload` (`packages/pix`) | "Copia e cola" com o valor do pedido (decisão 97) |
| Outbox | `outbox.append` | `order.created` e mudanças de status |
| Isolamento | RLS, `withTenant`, FKs compostas | As tabelas novas copiam `units` |

## 4. Lacunas no código

1. **O carrinho não guarda a entrada da pizza.** O item é `{ sizeName, quote }` (`packages/store-core/src/cart/cart.ts`), e o `PizzaQuote` não tem `sizeId`. O servidor não consegue recalcular a pizza. O produto escapa: o `ProductQuote` tem `productId` e `variantId`.
2. **A cotação lê o cardápio numa transação própria** (`quote()` em `pizza-catalog.service.ts` e `quoteProduct()` em `product-catalog.service.ts`). No pedido, o cardápio é lido na transação que grava; as funções puras servem, os serviços não.
3. **Primeiro `POST` público que grava.** A regra de origem está pendente desde a spec 000 (7.5) e a decisão 60. O `originGuard` usa a lista fixa `ALLOWED_ORIGINS`, que não cobre os endereços das lojas.
4. **A loja lê o estado de "aberta" uma vez por página, com cache de 10 s** (spec 002, 3.2). A garantia é do servidor: requisito obrigatório da 002 (5.1), com teste de rota e teste de concorrência.
5. **A sessão do admin vale 30 dias absolutos.** O painel fica aberto a noite toda; a expiração no meio do turno derruba o alarme sem aviso. O painel precisa detectar o `401` e avisar.
6. **Não há tabela de clientes** (decisão 17).

## 5. Propostas (A a K)

| # | Assunto | Proposta | Por quê |
|---|---|---|---|
| A | Carrinho | O item guarda a entrada junto com a cotação, na chave `ff.cart.v2`; o `v1` é descartado | Não há cliente real. Recuperar o `sizeId` pelo nome seria frágil |
| B | Preço mudou | A loja envia o total mostrado; se o servidor calcular outro, `422 order_total_changed` com os valores novos | Não cobrar mais em silêncio |
| C | Status | Decisão 99 | — |
| D | `POST` público (ADR) | `Origin` igual ao endereço da loja (conferido em `tenant_domains`); limite por IP e por telefone, no molde do `auth_throttle`; chave de idempotência gerada pela loja | Sem cookie não há CSRF. O risco é robô e pedido duplicado |
| E | Loja fechada ao gravar | `for update` na unidade e o advisory lock `unit-operation:<id>` na transação do pedido | Pausar e editar turnos passam por essas travas (002, 5.1) |
| F | Número do pedido | Sequencial por unidade, com contador travado na mesma transação | É o número falado no balcão; o UUID segue como id |
| G | Acompanhamento | Token aleatório no link; mostra status, itens, total e Pix, sem telefone e endereço completos; consulta a cada 10 a 15 s | Link encaminhado não expõe dado pessoal (LGPD) |
| H | Painel | Consulta a cada 3 a 5 s com `updated_since` (decisão 20); botão "Iniciar turno" libera som, notificação e bloqueio de tela | O navegador só toca som depois de um clique; conexão aberta complica o Lambda |
| I | Clientes | Sem tabela na 006; telefone normalizado e indexado no pedido; a 010 cria os clientes | 006 menor; 010 e 011 agrupam pelo telefone |
| J | Unidade | O checkout usa a unidade que a loja mostra; seletor simples com mais de uma aberta | O piloto tem uma; a decisão 92 jogou a escolha para cá |
| K | Comanda | `window.print()` com CSS de 80 mm; impressão sem diálogo depende de configurar o Chrome do balcão | Depende da H5 |

## 6. Decidido no estudo

| # | Decisão |
|---|---|
| 99 | Um `status` do fluxo (`pending → accepted → preparing → ready` ou `out_for_delivery` `→ completed`, mais `rejected` e `cancelled`) e um `payment_status` separado (`pending`, `paid`). O status de produção da decisão 14 volta com o KDS |
| 100 | Cancelamento automático do pedido não atendido é **configuração da unidade**: desligado ou um prazo em minutos. Desligado, só o alarme continua |
| 101 | O restaurante pode cancelar um pedido já aceito, com motivo obrigatório |

### 6.1 Pontos para a spec

- **Decisão 100:** padrão (proposta: desligado), faixa do prazo (proposta: 5 a 60 min) e quem cancela (a varredura do worker, com relógio do banco). Mensagem ao cliente: "O restaurante não confirmou o pedido".
- **Pix pago e cancelamento (100 e 101):** o cliente pode ter pago antes de o pedido ser cancelado. Sem gateway, o estorno é manual; a página do pedido orienta a falar com o restaurante, e o painel destaca "Pix pago" num pedido cancelado.
- **Permissões novas** `orders.*`: ler, operar (aceitar, recusar, avançar, cancelar) e marcar como pago. Proposta: owner, manager e attendant operam; kitchen lê e avança o preparo.

## 7. Divisão sugerida

**006a — Pedido gravado:** `pedidos/migration`, `carrinho/entrada-no-item`, `pedidos/api-checkout` (revisão Opus), `loja/checkout`, `pedidos/acompanhamento`.

**006b — Operação:** `pedidos/api-painel`, `admin/painel-pedidos`, `pedidos/comanda` (depende da H5), `pedidos/aceite-e2e`.

Ao fim da 006a dá para fazer e acompanhar um pedido, sem o painel.

## 8. Pendências

- H1 (Consumer), antes de aprovar a spec; H5 (impressão), antes da `pedidos/comanda`. Com o usuário.
- Confirmar A a K na spec.
