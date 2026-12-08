# `loja/faixa-cupom` — A faixa do cupom divulgado no cardápio

> Spec [008](../008-cupons.md): seções 9 (faixa e token), 12 (V14) e 14.1; decisões 133 e 142 · Depende de: `loja/cupom-checkout` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-faixa-cupom` · Commit: `feat(loja): faixa do cupom divulgado (loja/faixa-cupom)`
> Escrita contra a `main` em `83b07b8`.

## Objetivo

Quando a loja tem um cupom divulgado (`PublicStore.featuredCoupon`), o cardápio mostra uma faixa no fim do topo da loja. A faixa traz o código, a frase do desconto e "Toque para usar". O toque guarda o código no aparelho (`cart.setCoupon`), e o checkout aplica o cupom sozinho ao abrir. Isso já existe desde a `loja/cupom-checkout`.

A cor do texto da faixa passa no AA (V14). Para isso entra um token novo, mais escuro que a Páprica (pendência da 003, seção 6.1).

**Lugar (14.1 da spec).** Não deu para conferir o PDF Balcão nesta sessão: o ambiente não tem um leitor de PDF. Por isso vale o caminho que a própria 14.1 dá: a faixa fica abaixo do topo da loja, com o token ajustado. Se o PDF mostrar outro lugar, o ajuste fica para depois. Esta tarefa não decide isso.

## Arquivos

```
apps/loja/src/css/tokens.css                                 + --ff-paprika-strong
packages/store-core/src/checkout/coupon.ts                   + couponOffer (a frase)
packages/store-core/src/index.ts                             + export do couponOffer
apps/loja/src/modules/store/components/CouponBanner.vue      novo: a faixa
apps/loja/src/pages/StorePage.vue                            + a faixa no fim do store__top
packages/store-core/test/coupon.test.ts                      + F1 a F4
apps/loja/src/__tests__/ui/contrast.test.ts                  + o par da faixa (V14)
apps/loja/src/__tests__/StorePage.coupon.test.ts             novo: S1 a S4
```

**Moldes:**
- a frase: o `couponPhrase` de `apps/admin/src/modules/coupons/coupon-text.ts`. A loja não importa do admin, então a função é reescrita no `store-core`, mais curta;
- o componente: o `ClosedBanner.vue`, componente pequeno do topo;
- o teste da página: o `StorePage.test.ts`, com a montagem e o fixture do `PublicStore` (que já tem `featuredCoupon: null`).

## Token

No `tokens.css`, bloco "Sistema (Balcão)", logo depois de `--ff-paprika-soft`:

```css
  /* Texto sobre a Páprica clara: a Páprica dá 4,0:1 e reprova no AA (spec 008, V14). */
  --ff-paprika-strong: #aa3a19;
```

`#AA3A19` sobre `#FBE4D9` dá cerca de 5,2:1. O `tokens.css` continua sendo o único arquivo da loja com cor literal (`tools/lint/colors.ts`).

## A frase (`couponOffer`)

No `packages/store-core/src/checkout/coupon.ts`:

```ts
/** "10% em qualquer pedido", "R$ 15 em pedidos a partir de R$ 50, até 31/12, só no primeiro pedido". */
export function couponOffer(coupon: Pick<PublicCoupon, 'rule' | 'endsOn' | 'firstOrderOnly'>): string
```

- desconto: `${percent}%` ou o valor em reais;
- mínimo: `em pedidos a partir de X` se `minOrderCents > 0`; senão, `em qualquer pedido`;
- `endsOn` → `até DD/MM`;
- `firstOrderOnly` → `só no primeiro pedido`;
- partes juntadas com `, `.

O valor em reais usa o `formatCents` do `store-core`, sem o `,00` no fim (`R$ 15`, `R$ 15,50`). O espaço sem quebra (U+00A0) do `formatCents` fica: ele não quebra "R$ 15" no meio da linha. O `PublicCoupon` não traz `startsOn`: a faixa só aparece com o cupom já valendo (seção 7).

## A faixa (`CouponBanner.vue`)

Prop: `coupon: PublicCoupon`. O componente usa o `useCartStore()`.

- Um `<button type="button">` ocupa a faixa inteira, com fundo `--ff-paprika-soft`, texto `--ff-paprika-strong`, `border-radius: var(--ff-radius-md)` e padding `var(--ff-space-3) var(--ff-space-4)`. Altura mínima de 44 px.
- O conteúdo: o código em negrito, a frase do `couponOffer` e, à direita, "Toque para usar".
- Toque → `cart.setCoupon(coupon.code)`.
- Com `cart.couponCode === coupon.code`, "Toque para usar" vira "Guardado para o checkout". Esse texto fica num `<span role="status">`, para o leitor de tela anunciar. Tocar de novo não muda nada.
- `aria-label` do botão: `Usar o cupom ${code}: ${frase}`.
- Foco: o anel padrão do Balcão (3 px em Tinta, 2 px de afastamento), como os outros controles.

No `StorePage.vue`, dentro do `.store__top`, depois do `</template>` do `v-if="main"`:

```vue
<CouponBanner v-if="storefront.store.featuredCoupon" :coupon="storefront.store.featuredCoupon" class="store__coupon" />
```

Com `.store__coupon { margin-top: var(--ff-space-4); }`, como o `ClosedBanner`.

A faixa não depende de a loja estar aberta: com a loja fechada, o cliente já pode guardar o código.

## Testes

### `coupon.test.ts` (store-core), junto do K1 a K3

| # | Caso | Esperado |
|---|---|---|
| F1 | percent 10, mínimo 0, sem fim, sem primeiro pedido | `'10% em qualquer pedido'` |
| F2 | fixed 1500, mínimo 5000 | `` `${reais(1500)} em pedidos a partir de ${reais(5000)}` ``, onde `reais` é o `formatCents` sem o `,00` |
| F3 | fixed 1550, mínimo 0 | começa com `formatCents(1550)` (com o `,50`) |
| F4 | percent 10, `endsOn: '2026-12-31'`, `firstOrderOnly: true` | `'10% em qualquer pedido, até 31/12, só no primeiro pedido'` |

### `contrast.test.ts`

Acrescente `['paprika-strong', 'paprika-soft']` à lista `TEXT` (V14).

### `StorePage.coupon.test.ts` (novo)

| # | Caso | Esperado |
|---|---|---|
| S1 | `featuredCoupon: null` | nenhuma faixa |
| S2 | `featuredCoupon` com `ABC10`, 10% | a faixa mostra `ABC10`, `10% em qualquer pedido` e "Toque para usar" |
| S3 | tocar na faixa | `cart.couponCode === 'ABC10'`, o `localStorage` com `ff.coupon.v1` tem o código, e o texto vira "Guardado para o checkout" |
| S4 | com `ABC10` já guardado no aparelho antes de montar | a faixa já abre com "Guardado para o checkout" |

### Testes que mudam

Nenhum, além do acréscimo no `contrast.test.ts`. O `StorePage.test.ts` e o `StorePage.operation.test.ts` usam `featuredCoupon: null` e não mudam. Se alguma asserção existente precisar mudar, pare e relate.

Rode `npm run e2e`: o cardápio sem cupom divulgado precisa continuar igual.

## Fora do escopo

- O e2e com cupom de ponta a ponta (V15, `cupons/aceite`).
- Vários cupons, carrossel ou fechar a faixa (decisão 142).
- Mudar a `ClosedBanner`, as abas ou o `FeaturedList`.

## Ao terminar

Relatório da etapa 5: F1 a F4, S1 a S4 e o par novo do contraste, um a um, e a saída do `npm run e2e`. Confira `git status --short --ignored`. Commit local, sem push.
