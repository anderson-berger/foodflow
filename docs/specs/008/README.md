# Spec 008 — tarefas

Fonte da verdade: [`../008-cupons.md`](../008-cupons.md) (aprovada em 07/12/2026). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md). Estudo: [`estudo.md`](estudo.md).

Regra para quem executa: uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções da spec que ela cita. Se precisar inventar estrutura, pare e pergunte. Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Com migration, rode também `npm run lint:sql`. Nas tarefas que pedem, rode `npm run e2e`.

**Os arquivos das tarefas (`<modulo>-<nome>.md`)** vão na branch da tarefa anterior (decisão 98). O da primeira, `cupons/contratos`, vai no PR da spec.

## Plano

| Ordem | Tarefa (ID) | Módulo | Entrega | Depende de | Modelo | Revisão Opus | Critérios |
|---|---|---|---|---|---|---|---|
| 1 | [`cupons/contratos`](cupons-contratos.md) | cupons | `coupons.ts` em `contracts` (`CouponCode`, `CouponRule`, `couponDiscount`, `PublicCoupon`, entradas do admin), códigos de erro e `coupons.manage` na matriz | — | Sonnet | ✔ | V1, V3 (no Zod) |
| 2 | [`cupons/migration`](cupons-migration.md) | cupons | Tabela `coupons` com RLS e checks; `coupon_id`, `coupon_code` e `discount_cents` no `orders`; o check do total novo | 1 | Sonnet | ✔ | Seção 5 |
| 3 | [`cupons/api-admin`](cupons-api-admin.md) | cupons | Módulo `coupons` na API: listar com usos e situação, criar, editar, arquivar e divulgar; `api-client` | 1, 2 | Sonnet | | V2, V3, V12 (admin), V13 |
| 4 | [`pedidos/cupom`](pedidos-cupom.md) | pedidos | Prévia pública, conferência no `placeInTx` com o lock, `featuredCoupon` no `PublicStore`, desconto no `PublicOrder` e no `StaffOrder`; `api-client` | 3 | Sonnet | ✔ | 4.1, V4 a V11, V12 (loja) |
| 5 | [`admin/cupons`](admin-cupons.md) | admin | Menu Cupons: lista, formulário com a frase ao vivo, pausar, arquivar e divulgar | 3 | Sonnet | | Seção 8 |
| 6 | [`loja/cupom-checkout`](loja-cupom-checkout.md) | loja | Campo, chip, recusa, linha de desconto e total no checkout; o `422` no envio; a linha na página do pedido; o código no carrinho (`store-core`) | 4 | Sonnet | | Seção 9 |
| 7 | [`admin/desconto-pedido`](admin-desconto-pedido.md) | admin | A linha do cupom no detalhe do pedido do painel | 4 | Haiku ou Sonnet | | Seção 10 |
| 8 | [`loja/faixa-cupom`](loja-faixa-cupom.md) | loja | A faixa no topo do cardápio e o token AA | 6 | Sonnet | | V14 |
| 9 | [`cupons/aceite`](cupons-aceite.md) | cupons | E2E V15, `docs/domains/cupons.md` e o guia de demonstração | 5, 7, 8 | Sonnet | ✔ | V15 |

## Ordem e paralelismo

```
contratos ─ migration ─ api-admin ─┬─ pedidos/cupom ─┬─ loja/cupom-checkout ─ faixa-cupom ─┬─ aceite
                                   │                 └─ admin/desconto-pedido ─────────────┤
                                   └─ admin/cupons ────────────────────────────────────────┘
```

- Depois da `cupons/api-admin`, a `admin/cupons` corre junto com a `pedidos/cupom`: uma mexe no admin, a outra na API.
- Depois da `pedidos/cupom`, a `loja/cupom-checkout` e a `admin/desconto-pedido` correm juntas.
