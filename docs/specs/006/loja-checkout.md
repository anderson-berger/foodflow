# `loja/checkout` — A página que faz o pedido

> Spec [006](../006-pedido.md): seção 10.2, regras 6.1 (P1–P14), critérios 14.2 (L1–L5); decisões 102 a 104, 110 e 114 · Depende de: `carrinho/entrada-no-item` e `pedidos/api-checkout` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-checkout` · Commit: `feat(loja): checkout faz o pedido (loja/checkout)`
> Escrita contra a `main` em `a5da510`, depois do merge da `pedidos/api-checkout` (PR #75).

## Objetivo

O cliente toca em "Finalizar pedido" na barra do carrinho, preenche a página `/checkout` e o pedido é gravado. As regras ficam no `store-core`, sem visual; a loja só desenha.

## Arquivos

```
packages/api-client/src/public.ts                        placeOrder
packages/store-core/src/checkout/options.ts              novo: opções, taxa, total, mínimo
packages/store-core/src/checkout/form.ts                 novo: formulário, validação, toPlaceOrderInput
packages/store-core/src/checkout/customer-storage.ts     novo: ff.customer.v1
packages/store-core/src/checkout/orders-storage.ts       novo: ff.orders.v1
packages/store-core/src/checkout/attempt.ts              novo: idempotencyKey e trackingToken
packages/store-core/src/checkout/useCheckout.ts          novo
packages/store-core/src/cart/cart.ts                     updateQuote e clear
packages/store-core/src/index.ts                         exporta o que a loja usa
apps/loja/src/modules/checkout/pages/CheckoutPage.vue    novo
apps/loja/src/modules/checkout/components/…              novos, se a página passar de ~200 linhas
apps/loja/src/modules/checkout/pages/OrderPlacedPage.vue novo, provisória
apps/loja/src/router/routes.ts                           /checkout e /pedido/:token
apps/loja/src/modules/pizza-builder/components/CartBar.vue  botão "Finalizar pedido"
packages/store-core/test/checkout.*.test.ts              novos
apps/loja/src/__tests__/CheckoutPage.test.ts             novo
```

Moldes: `useAddProduct.ts` (composable que chama a API), `cart/storage.ts` (nada no `localStorage` lança; Zod ao ler).

## `api-client`

```ts
placeOrder: (host: string, input: z.input<typeof PlaceOrderInput>) =>
  request(`${storePath(host)}/orders`, PlaceOrderResult, { method: 'POST', body: input }),
```

`200` (repetição) e `201` têm o mesmo corpo. O `Origin` quem manda é o navegador.

## `store-core/checkout`

### Opções e valores (`options.ts`), funções puras sobre a unidade de `PublicStore`

Espelham o servidor, para a tela não oferecer o que ele recusa:

| O quê | Regra |
|---|---|
| Entrega disponível | `delivery.mode !== 'off'` e `delivery.minutes`; no `fixed`, `feeCents` não nulo; no `neighborhoods`, ao menos um bairro |
| Retirada disponível | `pickup.enabled` e `pickup.minutes` |
| Com uma só disponível | Já vem escolhida |
| Formas de pagamento | As ligadas. **A unidade usa `mealVoucher`; o contrato do pedido usa `meal_voucher`** |
| Taxa | `fixed`: `feeCents`; bairro: a do escolhido (sem bairro, ainda não há taxa); retirada: 0 |
| Total | `cart.totalCents` + taxa |
| Mínimo | Falta quando o **subtotal** (sem a taxa) < `minOrderCents` |

### Formulário (`form.ts`)

Campos: nome, telefone, entrega ou retirada, bairro, endereço, complemento e referência (um campo só, `addressDetails`), forma de pagamento, "Troco para" ou "Não preciso de troco", observação.

`toPlaceOrderInput(form, cartItems, attempt, unit)`:

- cada item vira `{ kind, input: item.input }`, na ordem do carrinho; **nunca** o preço;
- retirada vai como `{ type: 'pickup' }`, sem nenhum campo de endereço (o schema é estrito);
- `neighborhoodId` nulo no modo `fixed`;
- `changeForCents` só no dinheiro; nulo com "Não preciso de troco";
- `expectedTotalCents` = o total mostrado;
- observação e complemento vazios não são enviados.

A validação usa o `PlaceOrderInput.safeParse` e devolve uma mensagem por campo. Além do Zod: bairro obrigatório no modo por bairro, troco ≥ total (P10), no máximo 30 itens (P1). O valor do troco é digitado em reais ("100" ou "100,00") e vira centavos numa função pura.

### A tentativa (`attempt.ts`; P14 e decisão 114)

- `idempotencyKey`: `crypto.randomUUID()`. `trackingToken`: 32 bytes de `crypto.getRandomValues`, em base64url sem preenchimento (passa no `TrackingToken`).
- Nascem juntos no primeiro "Fazer pedido" e são reaproveitados até dar certo. Depois do sucesso, são descartados.
- Ficam numa store do Pinia, para sobreviver a sair de `/checkout` e voltar. Não vão para o `localStorage`.

Limite aceito: se a resposta se perde e a página é recarregada, o próximo envio é um pedido novo. E se o primeiro envio gravou, a repetição devolve **aquele** pedido, mesmo que o cliente tenha mexido no formulário.

### `useCheckout`

Junta storefront, carrinho, formulário e tentativa. Expõe a unidade, as opções, os valores, os erros por campo, o motivo do botão desligado, o estado do envio e `submit()`.

- **Ao abrir:** `storefront.load()` e depois `reloadStore()` (pendência 3.2 da 002).
- **Unidade (decisão 110):** `primaryUnit`. Com mais de uma **aberta**, há um seletor. Trocar de unidade limpa o bairro e o que ela não oferece.
- **Botão desligado, com o motivo:** loja fechada, abaixo do mínimo ("Pedido mínimo R$ 20,00"), carrinho com mais de 30 itens e envio em andamento.
- **Sucesso, nesta ordem:** grava `ff.orders.v1` e `ff.customer.v1`, descarta a tentativa, esvazia o carrinho e devolve o token para a página navegar. O carrinho vazio do sucesso **não** pode disparar a volta para `/`.

### Erros do envio

| Resposta | O que acontece |
|---|---|
| `order_total_changed` | `reloadStore()`, nova cotação de cada item (`quotePizza` / `quoteProduct` com o `input`), `cart.updateQuote`. Aviso "Os valores mudaram. Confira o total." e o botão passa a "Confirmar pedido". Não reenvia sozinho |
| Erro de item (`details` com `path` `items.<i>`) | Marca o item `i` com a mensagem do código e o botão "Remover" |
| `store_closed` | `reloadStore()` e a mensagem do código |
| `below_min_order`, `neighborhood_not_found`, `fulfillment_unavailable`, `payment_method_unavailable`, `unit_not_found` | `reloadStore()` e a mensagem do código |
| `429` | "Muitos pedidos seguidos. Tente em alguns minutos." |
| Outro `ApiError` | A mensagem do código |
| Falha de rede (não é `ApiError`) | "Não foi possível enviar. Tente de novo." A tentativa continua a mesma |

Se a nova cotação de um item der erro `422`, o item é marcado como no erro de item.

### O que fica no aparelho

| Chave | Conteúdo |
|---|---|
| `ff.customer.v1` | Nome, telefone e o último endereço (bairro, endereço, complemento). Preenche o formulário na próxima vez. "Não sou eu" apaga a chave e limpa os campos. Um pedido de retirada não apaga o endereço salvo |
| `ff.orders.v1` | Até 10 `{ token, number, createdAt }`, o mais novo primeiro. Quem lê é a `pedidos/acompanhamento` |

## Loja

- **`/checkout`:** campos acima, resumo (itens, subtotal, taxa, total e prazo do modo escolhido), aviso de loja fechada (`ClosedBanner`) e o botão "Fazer pedido". Voltar leva a `/`. Carrinho vazio ao abrir volta para `/`. Loja não encontrada e erro de carga como na `StorePage`.
- Telefone com máscara na tela; o contrato já tira o que não é número.
- Cores só pelos tokens de `tokens.css`. O visual é o de hoje.
- **`CartBar`:** o texto "O pedido online chega na próxima etapa" sai e entra o botão "Finalizar pedido", que fecha o diálogo e vai para `/checkout`.
- **`/pedido/:token` (provisória):** "Pedido #N recebido" (número lido do `ff.orders.v1` pelo token) e "Voltar à loja". Token que não está no aparelho: volta para `/`. A `pedidos/acompanhamento` troca esta página pela de verdade. Sem ela, a rota `/:pathMatch(.*)*` mandaria o cliente para a loja sem confirmação nenhuma.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| L1 | Opções com entrega por bairro e retirada ligada · só retirada | As duas · só retirada, já escolhida |
| L2 | `toPlaceOrderInput` com pizza e produto, na entrega e na retirada | Passa no `PlaceOrderInput`, com o `input` dos itens e sem preço |
| L3 | Abaixo do mínimo · loja fechada | Botão desligado com o motivo, e nenhum `POST` |
| L4 | `order_total_changed` | Os itens são cotados de novo, os valores mudam e o botão pede confirmação; só o segundo toque envia |
| L5 | Repetir o envio depois de uma falha de rede | A mesma `idempotencyKey` e o mesmo `trackingToken` |
| L6 | Pedido que dá certo | Carrinho vazio, `ff.orders.v1` e `ff.customer.v1` gravados, vai para `/pedido/:token` com o número; o pedido seguinte usa chave nova |
| L7 | `flavor_sold_out` em `items.0` | O primeiro item marcado; "Remover" tira só ele |
| L8 | `429` | A mensagem de muitos pedidos |
| L9 | `/checkout` com o carrinho vazio | Volta para `/` |
| L10 | Reabrir o checkout depois de um pedido · "Não sou eu" | Campos preenchidos · campos vazios e chave apagada |
| L11 | Vale-refeição ligado na unidade e escolhido | Vai `meal_voucher` |
| L12 | Duas unidades abertas · uma aberta | Com seletor · sem |

L1, L2, L5 e L11 são testes do `store-core`; os demais, da página, com o `fakeApi`.

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| `apps/loja/src/__tests__/StorePage.test.ts` | As três asserções do texto "O pedido online chega na próxima etapa" passam a conferir o botão "Finalizar pedido" |

Se outro teste precisar mudar de asserção, pare e relate.

## Verificação

Os comandos do README e `npm run e2e` (o montador, o E5 e o E6 passam sem mudança; o E7 é da `pedidos/aceite`).

**Manual, obrigatória** (os testes usam `fetch` falso e não exercem o `storeOriginGuard`): com o `dev:seed` e a stack local, em `forno-alto.loja.localhost:9002`, fazer um pedido de entrega com Pix e um de retirada com dinheiro e troco. Os dois devolvem número e ficam gravados em `orders`.

## Fora do escopo

Página de acompanhamento e "Acompanhar pedido #N" na loja (`pedidos/acompanhamento`), quantidade e edição de item no carrinho, cupom, busca de CEP, e2e novo, qualquer mudança na API ou nos contratos.

## Ao terminar

Relatório da etapa 5: L1 a L12, um a um, o resultado do `npm run e2e` e o da validação manual. Commit local, sem push.
