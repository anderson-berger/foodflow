# Domínio: cupons

O que o código faz **hoje**, depois da 008. O comportamento pedido está na [spec 008](../specs/008-cupons.md), e as decisões, no [`decisoes.md`](../decisoes.md) (130 a 137, 141 e 142). O que ficou fora da 008 está na [seção 13 da spec](../specs/008-cupons.md#13-fora-do-escopo).

## Onde fica cada parte

| Parte | Caminho | O que faz |
|---|---|---|
| Regra e contratos | `packages/contracts/src/coupons.ts` | `CouponRule`, `PublicCoupon`, as entradas do admin e a `couponDiscount`, a regra pura do desconto |
| Código do cupom | `packages/contracts/src/coupon-code.ts` | O `CouponCode` (de 3 a 20 letras e números, maiúsculas) |
| Erros | `packages/contracts/src/errors.ts` | `coupon_not_found`, `coupon_not_started`, `coupon_expired`, `coupon_exhausted`, `coupon_phone_limit`, `coupon_first_order_only`, `coupon_min_order` (todos `422`) e `coupon_code_taken` (`409`) |
| Permissão | `packages/contracts/src/authz.ts` | `coupons.manage`: só o dono e o gerente |
| Banco | `packages/db/migrations/20270102000001_coupons.sql` | A tabela `coupons` e as colunas novas do `orders` |
| Módulo da API | `apps/api/src/modules/coupons/` | `coupons.routes.ts` (admin), `coupons.public.routes.ts` (prévia), os serviços, o `coupons.rules.ts` (a conferência), o `coupons.situation.ts` e o repositório |
| Pedido | `apps/api/src/modules/orders/orders.service.ts` | O `placeInTx` chama o `applyCoupon` do módulo |
| Loja pública | `apps/api/src/modules/units/units.service.ts` | Põe o `featuredCoupon` no `PublicStore` |
| Cliente da API | `packages/api-client/src/coupons-staff.ts` e `packages/api-client/src/public.ts` | `listCoupons`, `createCoupon`, `updateCoupon`, `archiveCoupon` e `checkCoupon` |
| Admin | `apps/admin/src/modules/coupons/` | A tela **Promoções** (`pages/CouponsPage.vue`) e o formulário (`components/CouponDialog.vue`) |
| Loja | `apps/loja/src/modules/store/components/CouponBanner.vue`, `apps/loja/src/modules/checkout/components/CouponField.vue` | A faixa do cardápio e o campo do checkout |
| Núcleo da loja | `packages/store-core/src/cart/cart.ts`, `packages/store-core/src/cart/coupon-storage.ts`, `packages/store-core/src/checkout/useCheckout.ts`, `packages/store-core/src/checkout/coupon.ts` | `setCoupon`, o código salvo no aparelho, a prévia e a recusa, e os textos |
| Painel | `apps/admin/src/modules/orders/order-totals.ts` | A linha "Cupom ABC10" do detalhe do pedido |

## As rotas

Registradas no `apps/api/src/app.ts`.

| Rota | Quem | O que faz |
|---|---|---|
| `GET /staff/coupons` | `coupons.manage` | Lista os não arquivados, do mais novo ao mais velho, com `uses` e `situation` |
| `POST /staff/coupons` | `coupons.manage` | Cria. Com `featured`, tira o divulgado anterior na mesma transação |
| `PATCH /staff/coupons/:couponId` | `coupons.manage` | Edita, pausa, retoma ou divulga. Campo ausente fica como está. Versão velha dá `409` |
| `POST /staff/coupons/:couponId/archive` | `coupons.manage` | Arquiva, com `version`. Tira o `featured` |
| `POST /public/stores/by-host/:host/coupons/check` | visitante | A prévia. `no-store` e `storeOriginGuard`. Limite de 30 por hora por IP |

Na tela, o item **Promoções** do menu (seção Operação) vai para `/cupons` e só aparece com `coupons.manage`.

## A situação

`couponSituation` (`apps/api/src/modules/coupons/coupons.situation.ts`) devolve uma entre `active`, `paused`, `scheduled`, `expired` e `exhausted`. A ordem importa: pausado vence agendado, que vence expirado, que vence esgotado. A data de hoje é a do fuso do restaurante (`localDate`).

## O fluxo

1. **A faixa.** O `PublicStore` traz o `featuredCoupon` só se o cupom está ativo, divulgado, dentro das datas e com usos sobrando. Os limites por telefone e o "primeiro pedido" não entram, porque a faixa não sabe quem é o cliente. O toque na faixa chama `setCoupon`, que guarda o código no carrinho e no `localStorage` (`ff.coupon.v1`, por 24 h).
2. **A prévia.** Ao abrir o checkout, `useCheckout.open` aplica o código guardado. Digitar e tocar em **Aplicar** faz o mesmo. As duas chamam `coupons/check`, que confere sem trava, na ordem: o cupom existe (não arquivado e ativo), já começou, não expirou, não esgotou, o telefone não passou do limite e o telefone não tem pedido antes (se for só no primeiro). As duas últimas só rodam com o telefone. Com o telefone completo e diferente do conferido, a loja confere de novo.
3. **O desconto na tela.** A loja calcula com a mesma `couponDiscount` do `contracts`. O mínimo do cupom é conferido contra o subtotal antes do desconto.
4. **O envio.** O `placeInTx` do `orders` confere de novo, com a linha do cupom travada (`for update`), depois do `below_min_order` e antes do `order_total_changed`. Aí entra o mínimo do cupom (`coupon_min_order`). O total é `subtotal + taxa − desconto`, e o Pix e o `change_too_small` usam esse total.
5. **A recusa no envio.** Se a API responde `422` de cupom, a loja tira o cupom (do carrinho e do aparelho), mostra a mensagem e o aviso "O cupom não pôde ser usado. Confira o total.", e o cliente confirma o novo total. Recusa na prévia também tira o cupom. Falha de rede ou limite de tentativas deixa o cupom como está.
6. **O fim.** Com o pedido feito, a loja apaga o cupom guardado.
7. **A repetição do envio** devolve o pedido gravado: o `findRepeat` roda antes do `placeInTx`, então o cupom não é conferido de novo.

## Uso e devolução

Uso do cupom é pedido com ele que não foi recusado nem cancelado (decisão 136). Não há contador: `countUses` conta no `orders` na hora, ignorando os status `rejected` e `cancelled`. Por isso um pedido recusado ou cancelado, inclusive o cancelamento automático, devolve o uso sem nenhuma outra ação. O limite por telefone e o "só no primeiro pedido" usam a mesma regra de status.

## O que o pedido guarda

`coupon_id`, `coupon_code` e `discount_cents` (decisão 137). É o retrato do que valeu na hora: editar ou arquivar o cupom depois não muda o pedido. O banco garante que `coupon_id` e `coupon_code` andam juntos, que sem cupom o desconto é 0, que com cupom o desconto é maior que 0 e menor que o subtotal, e que `total = subtotal + taxa − desconto`.

O `PublicOrder` (página do pedido na loja) e o `StaffOrder` (detalhe do painel) trazem `couponCode` e `discountCents`. A loja mostra "Desconto (CÓDIGO)" e o painel mostra "Cupom CÓDIGO" com "− R$ valor".

## Regras do cupom

- É do tenant: vale em todas as unidades (decisão 134).
- Dois tipos: percentual (de 1 a 99, arredondado para baixo em centavos) e valor fixo (de 1 a 100 000 centavos, com pedido mínimo maior que o desconto). Entrega grátis não existe (decisão 130).
- Só um cupom fica divulgado por tenant: divulgar outro tira o anterior (decisão 142). O índice `coupons_featured_key` garante.
- Cupom não é apagado, só arquivado. O código é único entre os não arquivados, e arquivar libera o código (decisão 141). Código repetido dá `409` (`coupon_code_taken`).

## Testes

- API: `apps/api/src/modules/coupons/__tests__/` e `apps/api/src/modules/orders/__tests__/orders.coupon.test.ts`.
- Banco: `packages/db/__tests__/coupons.constraints.test.ts`.
- Contratos e núcleo: `packages/contracts/test/coupons.test.ts` e `packages/store-core/test/` (`cart.coupon.test.ts`, `useCheckout.coupon.test.ts`, `coupon.test.ts`).
- Admin e loja: `apps/admin/src/__tests__/` (`coupons.test.ts`, `coupon-form.test.ts`, `coupon-text.test.ts`) e `apps/loja/src/__tests__/` (`CheckoutPage.coupon.test.ts`, `StorePage.coupon.test.ts`).
- E2E: `e2e/tests/cupons.spec.ts` (E7). O cupom `E2E10` fica divulgado no forno-alto depois do teste, e os e2e seguintes passam com a faixa na loja.
