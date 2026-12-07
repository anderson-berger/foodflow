# Spec 008 — Cupons

> Épico: Loja · Versão: 1 (07/12/2026) · Status: **aprovada** ("Como funciona" e decisões 134 a 142 em 07/12/2026; 130 a 133 no estudo)
> Gabarito: Spec 000 (Unidades), 006 e 007. Tudo que esta spec não diz segue a 000.
> Roteiro: [`ROADMAP.md`](../ROADMAP.md), Marco 2, item 7. Escopo do produto: [`produto-v1.md`](../produto-v1.md), H3. Estudo: [`008/estudo.md`](008/estudo.md).
> Tarefas em [`008/README.md`](008/README.md).

## 1. Objetivo

O restaurante cria e divulga cupons sem pedir nada a nós, e o cliente usa o cupom no checkout. Fecha a H3 e uma das dores relatadas pelo dono do piloto ("cupons difíceis de gerenciar"). O cadastro é curto de propósito: o piloto tem a tela no MenuDino, mas nunca cadastrou um cupom.

## 2. Como funciona

1. No admin, o dono abre **Cupons** e cria um: código, desconto (percentual ou valor fixo), pedido mínimo, validade e limites de uso. Pode pausar, retomar e arquivar.
2. Se o dono marcar "divulgar na loja", o cupom aparece numa faixa no topo do cardápio. Tocar na faixa guarda o código para o checkout.
3. No checkout, o cliente digita o código e toca em "Aplicar". O servidor responde com a regra do cupom ou com o motivo da recusa.
4. O desconto aparece numa linha própria, e o total cai. O desconto vale só sobre os itens, nunca sobre a taxa de entrega.
5. Ao enviar o pedido, o servidor confere o cupom de novo, na mesma transação. Se ele deixou de valer, nada é gravado: a loja tira o cupom, mostra o motivo, e o cliente confirma o total novo.
6. O pedido guarda o código e o valor do desconto. O Pix e o troco usam o total com desconto.
7. Pedido recusado ou cancelado devolve o uso do cupom.
8. O painel e a página do pedido mostram o desconto.

## 3. Decisões

### 3.1 Já travadas

| # | Decisão |
|---|---|
| 14 | O servidor recalcula tudo antes de gravar; o pedido guarda um retrato |
| 113 | H1 assumida: o pedido não depende do Consumer |
| 130 | Sem cupom de entrega grátis: percentual ou valor fixo |
| 131 | Só cupom; preço riscado e selo de promoção ficam fora |
| 132 | Primeiro pedido e limite por telefone usam o telefone sem confirmação; risco aceito na v1 |
| 133 | A faixa de divulgação entra nesta spec, com o ajuste do token de cor |

### 3.2 Aprovadas com esta spec (07/12/2026)

| # | Decisão | Por quê | Alternativa descartada |
|---|---|---|---|
| 134 | **Cupom do tenant**, válido em todas as unidades | O piloto tem uma unidade; menos campos no cadastro | Cupom por unidade: mais um seletor que ninguém usa agora |
| 135 | **Desconto só no subtotal dos itens.** Percentual de 1 a 99%, arredondado para baixo em centavos. Valor fixo exige pedido mínimo maior que o desconto. Os mínimos do cupom e da loja comparam com o subtotal **antes** do desconto | O total nunca chega a zero, e o Pix nunca sai com R$ 0,00. O arredondamento nunca dá um centavo a mais | Desconto limitado ao subtotal, sem as duas travas: pedido de R$ 0, Pix inválido |
| 136 | **Uso = pedido com o cupom que não foi recusado nem cancelado.** A contagem sai do `orders`, na hora, com a linha do cupom travada (`for update`) | Recusar e cancelar devolvem o uso sem código extra no fluxo de status; o lock impede estourar o limite | Contador na linha do cupom: mais rápido, mas exige somar e subtrair em cada mudança de status |
| 137 | **Retrato no pedido:** `coupon_id`, `coupon_code` e `discount_cents` | Editar ou arquivar o cupom não muda pedido antigo (decisão 14) | Só o `coupon_id`: o pedido mudaria com o cupom |
| 138 | **Cupom no checkout, não no carrinho**, com uma prévia pública e a conferência final no envio | Primeiro pedido e limite por telefone precisam do telefone, que só existe no checkout. O `produto-v1.md` dizia "no carrinho"; esta decisão corrige | No carrinho: a regra de telefone só falharia no envio, com o cliente já no fim |
| 139 | **A regra pura do desconto fica em `packages/contracts`** (`couponDiscount`), usada pela API e pela loja | A loja recalcula sem nova chamada; a API e a loja nunca divergem na conta. O `contracts` já tem regra pura (`nextStatuses`) | Pacote novo: mais uma regra no depcruise para uma função |
| 140 | **Permissão nova `coupons.manage`**, para owner e manager. Ela também dá a leitura | Cupom mexe com dinheiro: quem edita o cardápio não precisa dar desconto. O atendente não vê a tela | `catalog.manage` (como a 122): mistura cardápio e desconto |
| 141 | **Cupom não é apagado, só arquivado.** O código é único entre os não arquivados | O pedido aponta para o cupom; arquivar libera o código para um cupom novo | Apagar: quebra a FK dos pedidos |
| 142 | **Um cupom divulgado por vez.** Divulgar outro tira o anterior, na mesma transação. A faixa só aparece se o cupom valer agora | Uma faixa só, sem carrossel | Vários divulgados: carrossel e espaço no topo |

## 4. Regras do cupom

| # | Regra |
|---|---|
| C1 | **Código:** 3 a 20 caracteres, letras sem acento e números. O servidor tira espaços e põe em maiúsculas antes de gravar e de procurar. Único no tenant entre os não arquivados (141): outro igual dá `409 coupon_code_taken` |
| C2 | **Desconto:** `percent` (1 a 99) ou `fixed` (1 a 100 000 centavos). Só um dos dois campos é preenchido |
| C3 | **Pedido mínimo:** 0 a 10 000 000 centavos. No `fixed`, maior que o desconto (135) |
| C4 | **Validade:** `startsOn` e `endsOn`, datas opcionais e inclusivas, no fuso do tenant. `startsOn ≤ endsOn` |
| C5 | **Limite total** (`maxUses`) e **por telefone** (`maxUsesPerPhone`): opcionais, de 1 a 100 000 |
| C6 | **Primeiro pedido** (`firstOrderOnly`): vale se o telefone não tem pedido no tenant, exceto os recusados e cancelados |
| C7 | **Ativo:** liga e desliga. Pausado se comporta como inexistente para o cliente |
| C8 | **Conta do desconto** (`couponDiscount`): `percent` → `floor(subtotal × percent / 100)`; `fixed` → o valor. Subtotal abaixo do mínimo → `coupon_min_order` |
| C9 | **Edição:** tudo pode mudar, com `version` (409 com versão velha). Vale só para os pedidos seguintes (137) |
| C10 | **Situação**, calculada para o admin: `archived`, `paused`, `scheduled` (antes do início), `expired` (depois do fim), `exhausted` (usos = `maxUses`) ou `active` |

### 4.1 Ordem da conferência e motivos

O servidor confere nesta ordem e para no primeiro que falha. A mensagem é a que a loja mostra.

| # | Conferência | Código (422) | Mensagem |
|---|---|---|---|
| 1 | Existe, não arquivado e ativo | `coupon_not_found` | Cupom inválido |
| 2 | Hoje ≥ `startsOn` | `coupon_not_started` | Este cupom vale a partir de dd/mm |
| 3 | Hoje ≤ `endsOn` | `coupon_expired` | Este cupom expirou |
| 4 | Usos < `maxUses` | `coupon_exhausted` | Este cupom esgotou |
| 5 | Usos do telefone < `maxUsesPerPhone` | `coupon_phone_limit` | Você já usou este cupom |
| 6 | `firstOrderOnly` e o telefone sem pedido (C6) | `coupon_first_order_only` | Este cupom vale só no primeiro pedido |
| 7 | Subtotal ≥ mínimo (C8) | `coupon_min_order` | Este cupom vale para pedidos a partir de R$ X |

A prévia (seção 7) confere de 1 a 6; a 5 e a 6 só com o telefone. A 7 é da `couponDiscount`, na loja e no envio. O envio confere de 1 a 7, com o lock da decisão 136 antes da 4.

## 5. Banco

| Tabela ou coluna | O que guarda |
|---|---|
| `coupons` (nova) | `id`, `tenant_id`, `code` (check `^[A-Z0-9]{3,20}$`), `kind` (`percent`, `fixed`), `percent`, `amount_cents`, `min_order_cents` (default 0), `starts_on`, `ends_on` (date, nulas), `max_uses`, `max_uses_per_phone` (nulas), `first_order_only`, `active`, `featured` (boolean), `archived_at`, `version`, `created_at`, `updated_at`. Checks de C2 a C5; `featured` só sem `archived_at`. `unique (tenant_id, id)`. Índices únicos parciais: `(tenant_id, code) where archived_at is null` e `(tenant_id) where featured`. RLS por tenant |
| `orders.coupon_id` | Nula. FK `(tenant_id, coupon_id)` → `coupons` |
| `orders.coupon_code` | Nula. O código no momento do pedido. Check: nula se e só se `coupon_id` for nulo |
| `orders.discount_cents` | `not null default 0`. Check: `0` sem cupom; com cupom, `0 < desconto < subtotal` |
| `orders_total_check` | Troca para `total_cents = subtotal_cents + delivery_fee_cents - discount_cents` |
| Índice | `orders (tenant_id, coupon_id) where coupon_id is not null`, para contar os usos. O de telefone já existe (`orders_customer_phone_idx`) |

A migration troca um check do `orders`. Em stage e prod ainda não há pedidos: o `constraint-missing-not-valid` do squawk vai com `squawk-ignore` justificado, como nas migrations da 004 e da 005.

## 6. Contratos

```ts
// packages/contracts/src/coupons.ts
export const CouponCode = z.string().transform(normalize).pipe(z.string().regex(/^[A-Z0-9]{3,20}$/));
export const CouponRule = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('percent'), percent: z.number().int().min(1).max(99), minOrderCents }),
  z.object({ kind: z.literal('fixed'), amountCents: z.number().int().min(1).max(100_000), minOrderCents }),
]).refine(/* no fixed, minOrderCents > amountCents (135) */);

/** C8. Pura: a API e a loja usam a mesma. */
export function couponDiscount(rule: CouponRule, subtotalCents: number):
  { ok: true; discountCents: number } | { ok: false; reason: 'coupon_min_order' };

export const PublicCoupon = z.object({ code: z.string(), rule: CouponRule, firstOrderOnly: z.boolean(), endsOn: z.iso.date().nullable() });
export const CheckCouponInput = z.object({ code: CouponCode, phone: CustomerPhone.optional() });

export const StaffCoupon = z.object({ id, code, rule, startsOn, endsOn, maxUses, maxUsesPerPhone,
  firstOrderOnly, active, featured, uses: z.number().int(), situation: CouponSituation, version });
export const CreateCouponInput = /* StaffCoupon sem id, uses, situation e version */;
export const UpdateCouponInput = CreateCouponInput.partial().extend({ version: inputVersion });
```

- `PlaceOrderInput` ganha `couponCode: CouponCode.optional()`.
- `PublicOrder` e `StaffOrder` ganham `couponCode: string | null` e `discountCents`.
- `PublicStore` ganha `featuredCoupon: PublicCoupon | null` (142).
- `errors.ts` ganha os códigos da seção 4.1 e o `coupon_code_taken` (409).
- `authz.ts` ganha `coupons.manage` (140).

## 7. API

| Rota | Permissão | O que faz |
|---|---|---|
| `GET /staff/coupons` | `coupons.manage` | Lista dos não arquivados, com `uses` e `situation` (C10) |
| `POST /staff/coupons` | `coupons.manage` | Cria (C1 a C5). Com `featured`, tira o divulgado anterior (142) |
| `PATCH /staff/coupons/:id` | `coupons.manage` | Edita, pausa, retoma ou divulga (C9). `409` com `version` velho |
| `POST /staff/coupons/:id/archive` | `coupons.manage` | Arquiva, com `version`. Tira o `featured` |
| `POST /public/stores/by-host/:host/coupons/check` | pública | `CheckCouponInput` → `200 PublicCoupon` ou `422` com o motivo (4.1, de 1 a 6). Throttle por IP: 30 por hora |
| `POST /public/stores/by-host/:host/orders` | pública | Com `couponCode`, a conferência de 1 a 7 entra no `placeInTx`, depois do `below_min_order` e antes do `expectedTotalCents` |

- A regra de cupom fica num módulo novo, `coupons`, na API. O `orders` usa o serviço pelo `index.ts` do módulo (regra `module-internals-are-private`).
- No envio, o total é `subtotal + taxa − desconto`. O Pix e o `change_too_small` usam esse total.
- A repetição do envio (P14 da 006) não confere o cupom de novo: devolve o pedido gravado.
- `PublicStore`: o `featuredCoupon` sai só se o cupom passa de 1 a 4. Os limites por telefone não entram, porque a faixa não sabe quem é o cliente.

## 8. Admin

- Menu **Cupons**, visível com `coupons.manage`.
- **Lista:** código, desconto ("10%" ou "R$ 15,00"), mínimo, validade, usos ("3 de 50" ou "3"), situação e um selo "Divulgado".
- **Formulário:** código, tipo e valor, pedido mínimo, início e fim, limite total, limite por telefone, "só no primeiro pedido" e "divulgar na loja". O formulário mostra, ao vivo, a frase que o cliente vai ler ("10% em pedidos a partir de R$ 50, até 31/12").
- **Ações:** pausar e retomar, arquivar (com confirmação).
- A frase e a validação do formulário ficam em `.ts` testável, como o `product-form.ts`.

## 9. Loja

- **Faixa de cupom** no topo do cardápio, abaixo do topo da loja, com o `featuredCoupon`: código, a frase do desconto e "Toque para usar". Tocar guarda o código no carrinho (`store-core`), e o checkout aplica sozinho ao abrir.
- **Token:** o texto da faixa passa no AA (4,5:1) sobre o fundo dela. O ajuste sai do teste de contraste da 007 (pendência da 003, seção 11).
- **Checkout:** campo "Cupom" com "Aplicar", na caixa do resumo. Aplicado, vira um chip com o código e "Remover". A recusa aparece abaixo do campo, com a mensagem de 4.1.
- Com o telefone preenchido, a prévia vai com ele. Se o telefone mudar depois de aplicar, a loja confere de novo.
- **Resumo:** linha "Desconto (CÓDIGO) − R$ X" entre a taxa e o total. O total vem de `subtotal + taxa − couponDiscount(...)`.
- **No envio:** um `422` de cupom tira o cupom, mostra o motivo e recalcula o total. O cliente confirma de novo; nada é reenviado sozinho.
- **Página do pedido:** a linha de desconto, igual à do resumo.

## 10. Painel

- No detalhe do pedido, a linha "Cupom CÓDIGO − R$ X" entre a taxa e o total.
- A comanda (`pedidos/comanda`, bloqueada pela H5) leva a mesma linha quando for feita. A tarefa dela cita esta seção.

## 11. Segurança

- O código vem do cliente e é procurado só dentro do tenant (RLS). Nada do cupom vai para HTML sem escape.
- A prévia tem throttle por IP (seção 7). "Não existe", "arquivado" e "pausado" dão a mesma resposta (`coupon_not_found`), para não dizer o que existe.
- O desconto nunca vem do cliente: a loja manda o código, e o servidor calcula (decisão 14). O `expectedTotalCents` só confirma que a tela mostrou o mesmo valor.
- O telefone sem confirmação (132) é o risco aceito: alguém pode repetir um cupom de primeiro pedido com outro número. O limite total segura o estrago.
- A matriz de papéis ganha `coupons.manage`. Atendente, cozinha e entregador recebem `403` nas rotas `/staff/coupons`.

## 12. Critérios de aceite

| # | Caso | Esperado |
|---|---|---|
| V1 | `couponDiscount`: 10% de 1 999 · 99% de 101 · `fixed` 1 500 com mínimo 4 000 e subtotal 3 999 | 199 · 99 · `coupon_min_order` |
| V2 | Criar com código " abc10 " · outro "ABC10" ativo · depois de arquivar o primeiro | Grava "ABC10" · `409 coupon_code_taken` · grava |
| V3 | Criar `fixed` 2 000 com mínimo 2 000 · `percent` 100 | `400` nos dois |
| V4 | Prévia: pausado, arquivado e inexistente | `422 coupon_not_found` nos três |
| V5 | Prévia antes do início · depois do fim, perto da meia-noite no fuso do tenant | `coupon_not_started` · `coupon_expired`, pela data local |
| V6 | Pedido com cupom de 10% no Pix | `discount_cents` gravado; `total = subtotal + taxa − desconto`; o Pix com o total novo; `coupon_code` no retrato |
| V7 | `maxUses` 1 e dois envios ao mesmo tempo | Um grava; o outro recebe `coupon_exhausted` |
| V8 | Pedido com cupom recusado · cancelado | O uso volta: um pedido novo com o mesmo cupom grava |
| V9 | `firstOrderOnly` com telefone que já tem um pedido concluído · só um recusado | `coupon_first_order_only` · grava |
| V10 | Cupom pausado entre a prévia e o envio | `422 coupon_not_found`; nada gravado; o número do pedido não é gasto |
| V11 | Editar o percentual depois de um pedido | O pedido antigo mantém o desconto |
| V12 | Divulgar o cupom B com o A divulgado · A expirado e divulgado | Só B divulgado · `featuredCoupon` nulo |
| V13 | Matriz papel × rota | `403` para atendente, cozinha e entregador em `/staff/coupons` |
| V14 | Token da faixa | Texto ≥ 4,5:1 sobre o fundo |
| V15 | Ponta a ponta (e2e) | Criar e divulgar no admin; tocar na faixa; o checkout aplica; o pedido chega ao painel com o desconto |

## 13. Fora do escopo

- Entrega grátis (130), promoção de produto e preço riscado (131).
- Cupom por unidade (134), por categoria ou por produto.
- Teto de desconto no percentual ("até R$ 20").
- Mais de um cupom por pedido. Como o cupom convive com o cashback fica para a 011.
- Confirmar o telefone por código (132): pode vir com a 011.
- Relatório de cupons: a 010 pode somar `discount_cents` por código.
- Cupom gerado automaticamente ou enviado ao cliente.

## 14. Em aberto

1. **Lugar da faixa no PDF Balcão:** o PDF mostra a faixa? Se mostrar, ela segue o PDF; se não, fica abaixo do topo da loja, com o `UiBadge` e o token ajustado. Proposta: o Opus confere o PDF ao escrever a tarefa da faixa.
