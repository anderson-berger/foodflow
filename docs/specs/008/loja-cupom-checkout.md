# `loja/cupom-checkout` — Cupom no checkout da loja

> Spec [008](../008-cupons.md): seções 4.1, 9 (checkout, resumo, envio, página do pedido) e 11; decisões 135, 138 e 139 · Depende de: `pedidos/cupom` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-cupom-checkout` · Commit: `feat(loja): cupom no checkout (loja/cupom-checkout)`
> Escrita contra a branch `feat/pedidos-cupom` (`8e91c98`). Confira a `main` antes de começar: a `pedidos/cupom` precisa estar nela.
> Pode correr junto com a `admin/desconto-pedido`: uma mexe na loja e no `store-core`, a outra no admin. Só esta roda e2e.

## Objetivo

O cliente aplica um cupom no checkout:
- um campo "Cupom" com "Aplicar"; aplicado, vira um chip com o código e "Remover";
- a recusa aparece abaixo do campo, com a mensagem de 4.1;
- o resumo ganha a linha "Desconto (CÓDIGO) − R$ X", e o total desconta;
- no envio, um `422` de cupom tira o cupom, mostra o motivo e recalcula o total, e o cliente confirma de novo;
- a página do pedido mostra a mesma linha de desconto.

O código fica guardado no aparelho, para a faixa (`loja/faixa-cupom`) guardar e o checkout aplicar ao abrir. A faixa em si não é desta tarefa.

## Arquivos

```
packages/store-core/src/cart/coupon-storage.ts        novo: o código salvo no aparelho
packages/store-core/src/cart/cart.ts                  + couponCode, setCoupon, clearCoupon
packages/store-core/src/checkout/coupon.ts            novo: mensagens da recusa, puro
packages/store-core/src/checkout/options.ts           totalCents com o desconto (parâmetro opcional)
packages/store-core/src/checkout/form.ts              toPlaceOrderInput e validateForm com o cupom (parâmetro opcional)
packages/store-core/src/checkout/useCheckout.ts       estado e ações do cupom
packages/store-core/test/coupon.test.ts               novo (K1 a K3)
packages/store-core/test/cart.coupon.test.ts          novo (K4 a K6)
packages/store-core/test/useCheckout.coupon.test.ts   novo (K7 a K16)
apps/loja/src/modules/checkout/components/CouponField.vue   novo
apps/loja/src/modules/checkout/components/OrderSummary.vue  + linha de desconto
apps/loja/src/modules/checkout/pages/CheckoutPage.vue       liga o campo e o resumo
apps/loja/src/modules/orders/pages/OrderPage.vue            + linha de desconto
apps/loja/src/__tests__/CheckoutPage.coupon.test.ts         novo (L1 a L5)
apps/loja/src/__tests__/OrderPage.test.ts                   + L6
```

**Molde:**
- `cart/storage.ts` para guardar no aparelho, com o mesmo TTL e o mesmo cuidado sem `localStorage`;
- `useCheckout.test.ts` e `CheckoutPage.test.ts` para os testes, onde só o `fetch` é falso (`fakeApi` e `apiError` dos `helpers`);
- os componentes `UiField`, `UiButton`, `UiChip` e `UiAlert` para a tela. Nada de `q-*` novo.

## O código no aparelho

`coupon-storage.ts`: chave própria, `ff.coupon.v1`, com `{ savedAt, code }` e o mesmo `CART_TTL_MS` do carrinho. Use uma chave separada, e não o `SavedCart`, porque o cupom pode existir com o carrinho vazio: a faixa é tocada antes de escolher a pizza. Funções `loadCoupon(now?)`, `saveCoupon(code, now?)` e `forgetCoupon()`. Nada lança: sem `localStorage`, o código fica só na memória.

No `cart.ts`: `couponCode` (`shallowRef<string | null>`, lido do `loadCoupon()`), `setCoupon(code)` e `clearCoupon()`. O `clear()` do carrinho **não** mexe no cupom. Quem tira o cupom depois do pedido é o `useCheckout`.

## Mensagens (`checkout/coupon.ts`)

```ts
/** A mensagem da recusa de cupom (4.1), ou null se o erro não é de cupom. */
export function couponMessage(error: ApiError): string | null;
```

| Código | Mensagem |
|---|---|
| `coupon_not_found`, `coupon_expired`, `coupon_exhausted`, `coupon_phone_limit`, `coupon_first_order_only` | A do `ERRORS` |
| `coupon_not_started` | `Este cupom vale a partir de dd/mm`, com a data do `details[0].issue` (`YYYY-MM-DD`). Sem `issue`, a do `ERRORS` |
| `coupon_min_order` | `Este cupom vale para pedidos a partir de R$ X`, com o `issue` em centavos e o `formatCents`. Sem `issue`, a do `ERRORS` |
| Outro código | `null` |

O mesmo texto do mínimo serve para a conta da loja (abaixo): exporte também `minOrderMessage(minOrderCents)`.

## `useCheckout`

Estado novo:

```ts
couponInput: string            // o que o cliente digita; ref própria, fora do CheckoutForm
coupon: PublicCoupon | null    // o aplicado, como a prévia devolveu
couponError: string | null     // abaixo do campo
couponStatus: 'idle' | 'checking'
discountCents: number          // computed: 0 sem cupom ou abaixo do mínimo
```

**Conta (decisão 139).** `couponDiscount(coupon.rule, subtotalCents)` do `@foodflow/contracts`:
- `ok` → `discountCents` é o valor;
- `coupon_min_order` → `discountCents` é 0, o cupom continua aplicado (chip), e o `couponError` mostra o `minOrderMessage`. Se o carrinho crescer, a conta volta sozinha (é `computed`).

O `totalCents` passa a ser `subtotal + taxa − discountCents`. No `options.ts`, o `totalCents` ganha um terceiro parâmetro opcional, `discountCents = 0`, para as chamadas que já existem não mudarem.

**`applyCoupon(code = couponInput)`:**
1. `CouponCode.safeParse(code)` falhou → `couponError = ERRORS.coupon_not_found.message`, sem chamar a API (poupa o throttle).
2. `checkCoupon(host, { code, phone })`, com o `phone` só se o telefone do formulário tem 10 ou 11 dígitos.
3. `200` → `coupon = resposta`, `cart.setCoupon(resposta.code)`, `couponInput = ''`, `couponError = null`.
4. `422` de cupom → `coupon = null`, `cart.clearCoupon()`, `couponError = couponMessage(erro)`.
5. `429` → `couponError = 'Muitas tentativas. Tente em alguns minutos.'`; outro erro → a mensagem de rede (`NETWORK`). O cupom anterior, se havia, continua.

**`removeCoupon()`:** `coupon = null`, `cart.clearCoupon()`, `couponError = null`.

**Ao abrir (`open`):** depois de carregar a loja, se `cart.couponCode` existe e nada está aplicado, chama `applyCoupon(cart.couponCode)`. Se a prévia recusar, o código sai do aparelho e a mensagem aparece no campo.

**Telefone (seção 9):** com cupom aplicado, quando o telefone do formulário passa a ter 10 ou 11 dígitos diferentes do último conferido, confere de novo (`applyCoupon(coupon.code)`). Recusa → o cupom sai, com a mensagem. Não confere a cada tecla: só quando o número fica completo.

**Envio:**
- `toPlaceOrderInput` ganha um último parâmetro opcional, `coupon?: { code: string; discountCents: number }`. Com ele, o corpo leva `couponCode` e o `expectedTotalCents` desconta. O `validateForm` ganha um último parâmetro opcional, `discountCents = 0`, e o troco compara com o total com desconto.
- O cupom vai no envio só se `discountCents > 0`. Abaixo do mínimo, o pedido vai sem cupom, e o resumo já mostra o total sem desconto.
- No `fail`, um erro com `couponMessage` não nulo: `coupon = null`, `cart.clearCoupon()`, `couponError = a mensagem`, `notice = 'O cupom não pôde ser usado. Confira o total.'`. Nada é reenviado sozinho. Isso vem antes do teste de `itemIndexOf`.
- Pedido gravado → `cart.clearCoupon()` junto com o `cart.clear()`.

Exponha no retorno: `couponInput` (gravável), `coupon`, `couponError`, `couponStatus`, `discountCents`, `applyCoupon` e `removeCoupon`.

## Tela

**`CouponField.vue`**, dentro da caixa do resumo, abaixo dos itens e acima dos totais:
- sem cupom: `UiField` "Cupom" (`autocomplete="off"`, `maxlength` 30) e `UiButton` "Aplicar", desabilitado com o campo vazio ou durante a conferência; Enter no campo aplica;
- com cupom: um chip com o código e um `UiButton` terciário "Remover" (`aria-label="Remover o cupom ABC10"`);
- o `couponError` aparece como `error` do `UiField` ou, com chip, num `UiAlert` abaixo dele.

**`OrderSummary.vue`:** props novas, `discountCents` e `couponCode` (nulo sem cupom). Entre a taxa e o total, com `discountCents > 0`: `<dt>Desconto ({{ couponCode }})</dt><dd>− <UiPrice :cents="discountCents" /></dd>`.

**`OrderPage.vue`:** a mesma linha entre a taxa e o total, com `order.discountCents > 0`, usando `order.couponCode`.

## Testes

**`store-core`**, só o `fetch` é falso:

| # | Caso | Esperado |
|---|---|---|
| K1 | `couponMessage` com `coupon_not_started` e `issue` `2027-01-31` · sem `issue` | `Este cupom vale a partir de 31/01` · a do `ERRORS` |
| K2 | `couponMessage` com `coupon_min_order` e `issue` `5000` · `coupon_expired` | `Este cupom vale para pedidos a partir de R$ 50,00` (o espaço depois do `R$` é o U+00A0 do `formatCents`: compare com `formatCents(5000)`) · `Este cupom expirou` |
| K3 | `couponMessage` com `order_total_changed` | `null` |
| K4 | `setCoupon('ABC10')`, recarrega o store | `couponCode` é `ABC10` |
| K5 | Salvo há mais de 24 h · JSON quebrado · sem `localStorage` | `null`, sem lançar |
| K6 | `cart.clear()` com cupom | O cupom continua |
| K7 | `applyCoupon` certo, com telefone completo · com telefone pela metade | O corpo leva `code` e `phone` · leva só `code`; `coupon` preenchido e salvo no aparelho |
| K8 | `applyCoupon('a')` | Nenhuma chamada; `couponError` é `Cupom inválido` |
| K9 | `applyCoupon` com `422 coupon_expired` | `coupon` nulo, nada salvo, `couponError` é `Este cupom expirou` |
| K10 | Cupom de 10% com subtotal 6 000 e taxa 500 | `discountCents` 600; `totalCents` 5 900 |
| K11 | `fixed` 1 500 com mínimo 4 000 e subtotal 3 000 | `discountCents` 0; `couponError` com o mínimo; o envio vai sem `couponCode` |
| K12 | Envio com cupom | O corpo leva `couponCode` e `expectedTotalCents` com o desconto |
| K13 | Envio com `422 coupon_exhausted` | Cupom fora (memória e aparelho), `couponError` e `notice` preenchidos; só uma chamada ao `placeOrder` |
| K14 | Pedido gravado | O cupom sai do aparelho |
| K15 | `open` com código salvo · com código salvo que a prévia recusa | Aplica sozinho · o código sai do aparelho e a mensagem aparece |
| K16 | Cupom aplicado; o telefone muda para outro número completo | Uma nova prévia com o telefone novo; recusa tira o cupom |

**Loja** (`CheckoutPage.coupon.test.ts`, no molde do `CheckoutPage.test.ts`):

| # | Caso | Esperado |
|---|---|---|
| L1 | Digitar `abc10` e tocar em Aplicar | O chip `ABC10` aparece, com "Remover"; o resumo mostra `Desconto (ABC10)` e o total com desconto |
| L2 | Remover | O campo volta; a linha de desconto some; o total volta |
| L3 | Prévia com `422 coupon_not_found` | `Cupom inválido` abaixo do campo; nada de chip |
| L4 | Envio com `422 coupon_expired` | O chip some, a mensagem aparece, o botão vira "Confirmar pedido" e nada é reenviado |
| L5 | Abrir o checkout com o código salvo | O chip aparece sem tocar em nada |
| L6 | (`OrderPage.test.ts`) Pedido com `couponCode: 'ABC10'` e `discountCents: 600` · sem cupom | A linha `Desconto (ABC10)` com o valor · nenhuma linha de desconto |

### Testes que mudam

- `apps/loja/src/__tests__/OrderPage.test.ts`: o L6 novo. Nada do que já existe muda.
- Os testes do `CheckoutPage.test.ts` e do `useCheckout.test.ts` que contam chamadas ao `fetch` ou comparam o corpo do `placeOrder` inteiro continuam valendo: sem cupom salvo, o `open` não chama a prévia, e o corpo não ganha `couponCode`. Se algum quebrar, pare e relate.
- O `index.test.ts` do `store-core` não muda: nada novo sai do `index.ts`.

Rode `npm run e2e`: o fluxo de pedido sem cupom precisa continuar igual. Qualquer asserção que precise mudar: pare e relate.

## Fora do escopo

- A faixa no topo do cardápio e o toque que guarda o código (`loja/faixa-cupom`). Esta tarefa só deixa o `setCoupon` pronto.
- A linha no painel (`admin/desconto-pedido`).
- O e2e de ponta a ponta com cupom (V15, `cupons/aceite`).

## Ao terminar

Relatório da etapa 5: K1 a K16 e L1 a L6, um a um, e a saída do `npm run e2e`. Confira `git status --short --ignored`. Commit local, sem push.
