# 025 — Endereço no checkout (`endereco/checkout`)

Status: concluída em 13/12/2026 (plano aprovado no mesmo dia). Segunda tarefa do [estudo 021](021-estudo-endereco-entrega.md); depende da 023 (PR #209). Decisão nova: 203. Branch `feat/025-endereco-checkout`.

## Objetivo

O cliente informa o endereço de entrega em campos (CEP, rua, número, complemento, bairro, cidade e UF), preenchidos a partir do CEP. Na entrega por bairro, o bairro do CEP já deixa marcada a área da loja. O pedido grava o endereço em campos e continua com o texto montado, para o painel.

## Como funciona

1. No checkout, com Entrega escolhida, o cliente digita o CEP. Ao completar 8 dígitos, a loja busca sozinha na rota `GET /public/cep/:cep`, a mesma da 023.
2. Rua, bairro, cidade e UF vêm preenchidos e podem ser corrigidos. O foco vai para o Número.
3. Quem não sabe o CEP toca em "Não sei o CEP" e digita à mão. Cidade e UF já vêm com as da loja, quando a loja tem endereço.
4. Na entrega por bairro, a loja compara o bairro do CEP com a lista da loja, sem acento e sem diferença de maiúscula. Se casar, a área já vem marcada, com o aviso "Sugerido pelo seu CEP". Se não casar, aparece "O CEP diz *X*, que não está na lista. Escolha o seu bairro", e nada fica marcado. A escolha continua do cliente, e a taxa continua sendo a da área escolhida (decisão 200).
5. Se o CEP falhar ou não existir, aparece um aviso e os campos ficam livres. O pedido nunca fica preso no CEP.
6. O servidor valida, grava os campos e monta o `address_line`. O complemento continua no `address_details`, como hoje. A taxa continua decidida pelo `neighborhoodId` (decisão 14).
7. O navegador lembra o endereço no novo formato `ff.customer.v2`. Do `v1` ele aproveita nome e telefone; o endereço antigo, que era só texto, é descartado.

## Decisões

- **Respeita:**
  - 198: `Address`, CEP pelo servidor, `address_line` montado.
  - 200: a lista fechada continua, e o CEP só sugere a área.
  - 14: o servidor recalcula tudo.
  - 107: o acompanhamento não mostra endereço.
  - 104: limite na rota pública.
- **Nova, 203** (o número é conferido na `main` e nas branches antes do commit): "No checkout, o CEP é opcional ('Não sei o CEP'), e cidade e UF vêm com as da loja. Rua, número, bairro, cidade e UF são obrigatórios. O complemento fica no `address_details`. O endereço lembrado no navegador passa ao formato `ff.customer.v2`, que aproveita nome e telefone do `v1`."

## Arquivos

**Banco:** a migration `packages/db/migrations/20270109000001_order_address.sql`. As versões já usadas vão até `20270108000001`; o número é conferido de novo nas branches.
- A tabela `orders` ganha as colunas `postal_code`, `street`, `street_number`, `district`, `city`, `state` e `city_ibge_code`, todas opcionais. Os CHECKs seguem os de `units` da 023.
- Um CHECK de completude: rua, número, bairro, cidade e UF vêm juntos ou ficam todos nulos. O CEP pode faltar.
- Na retirada, as colunas novas ficam nulas: o `orders_pickup_check` é estendido.
- Os pedidos antigos continuam só com o `address_line`. O `orders_delivery_address_check` não muda.
- Depois: `db:dump`, `db:types`, os casos novos em `packages/db/__tests__/orders.constraints.test.ts` e uma linha na tabela de `docs/database.md`.

**Contratos:**
- `packages/contracts/src/address.ts` ganha:
  - `DeliveryAddressInput`: CEP opcional; rua, número, bairro, cidade e UF obrigatórios; complemento opcional.
  - `normalizePlaceName(text)`: sem acento, sem diferença de maiúscula, com espaços aparados. É uma função pura, que só usa o próprio JavaScript.
- `packages/contracts/src/orders.ts`:
  - Na entrada de entrega, `addressLine` e `addressDetails` são trocados por `address: DeliveryAddressInput`.
  - O `StaffOrder` ganha `postalCode: string | null` e continua com `addressLine` e `addressDetails`.
  - O `PublicOrder` não muda (decisão 107).
- `PublicStore` (`units.ts:57`): a unidade expõe `city` e `state`, que vêm do endereço da 023 e podem ser nulos. Servem para pré-preencher o checkout.
- Os testes vão em `packages/contracts/test/orders.test.ts` e `address.test.ts`.

**API** (`apps/api/src/modules/orders/`):
- `orders.service.ts`, em `placeInTx`: grava as colunas novas, com `address_line = formatAddressLine` montado sem o complemento, e `address_details = complement`.
- `orders.staff.mapper.ts`: inclui o `postalCode`.
- O mapper público de unidades expõe `city` e `state`.
- Testes em `orders/__tests__/`: o endereço gravado em campos, o texto montado, a retirada sem endereço e a idempotência sem mudança.

**store-core** (`packages/store-core/src/checkout/`):
- `form.ts`: o `CheckoutForm` troca `address` e `details` por `postalCode`, `street`, `number`, `complement`, `district`, `city` e `state`. A validação vale por campo, com as mensagens e os caminhos de erro novos. `toPlaceOrderInput` monta o `address`.
- Novo `address-lookup.ts`, com regras puras:
  - `applyCep(form, result)`: preenche só o que veio no resultado do CEP.
  - `suggestNeighborhood(district, neighborhoods)`: devolve `{ id }` ou `{ unmatched: district }`. Compara com `normalizePlaceName` e ignora bairro inativo.
- `useCheckout.ts`: faz a busca quando o CEP fica completo, com estados `searching`, `not_found` e `unavailable`, e uma busca por CEP digitado. Pré-preenche cidade e UF com as da loja. Aplica a sugestão só se o cliente ainda não escolheu bairro.
- `customer-storage.ts`: chave `ff.customer.v2`, lê o `v1` (só nome e telefone) e apaga o `v1` depois de migrar.
- Testes: `test/checkout.test.ts`, `test/useCheckout.test.ts` e o novo `test/address-lookup.test.ts`. Inclui: sugestão com e sem acento, sem correspondência, bairro inativo, cliente que já escolheu, CEP fora do ar e migração do `v1`.

**Loja** (`apps/loja/src/modules/checkout/pages/CheckoutPage.vue`):
- O bloco de endereço passa a ter:
  - o CEP com `inputmode="numeric"` e a máscara `#####-###`;
  - o link "Não sei o CEP";
  - rua, os dois lado a lado número e complemento, bairro, e cidade com UF;
  - os `name` novos (`postalCode`, `street`, `number`, `complement`, `district`, `city`, `state`).
- A escolha de bairro (`UiChoice`, `name="neighborhood"`) continua. Acima dela fica o aviso da sugestão: tom verde quando o CEP casou, tom de atenção quando não casou.
- `apps/loja/src/__tests__/CheckoutPage.test.ts`: o `type('addressLine')` vira o preenchimento dos campos novos. Os casos novos são a sugestão marcada, sem correspondência e CEP fora do ar. A busca de CEP usa um fetch falso, no padrão do `OrderPage.test.ts`.

**Admin:** em `OrderDetailDialog.vue`, abaixo do endereço, entra "CEP 01310-100" quando houver. As fixtures do admin ganham o `postalCode`.

**Docs:**
- `docs/domains/pedidos.md` e `docs/domains/loja.md`: o endereço em campos e a sugestão de área.
- `docs/decisoes.md`: a decisão 203, na seção da spec 021.
- `docs/ROADMAP.md`:
  - a tarefa 2 da 021 fica concluída;
  - a 023 ganha o número do PR, que é pedido ao usuário depois do merge, por causa da regra de não abrir PR só de ROADMAP.

## Testes que mudam, só pela troca do campo

Antes de executar, um `grep -rn "addressLine\|addressDetails\|ff.customer.v1" apps packages --include=*.ts --include=*.vue` encontra os corpos montados nos testes. Os conhecidos:
- `packages/contracts/test/orders.test.ts`;
- `packages/store-core/test/checkout.test.ts`, com o `formFor` e o `ff.customer.v1`;
- `packages/store-core/test/useCheckout.test.ts`, com o `address: null` depois do envio;
- `packages/store-core/testing/store-fixture.ts`;
- `apps/loja/src/__tests__/CheckoutPage.test.ts`;
- os testes de pedidos da API que montam a entrega;
- `apps/admin/src/__tests__/fixtures.ts`.

Se uma asserção precisar mudar por outro motivo, a executora para e relata.

## Etapas (Sonnet, num worktree)

1. Migration, `db:dump`, `db:types`, teste de constraints e `lint:sql`. Os tipos são gerados num banco temporário, nunca no de dev.
2. Contratos e os testes deles.
3. API (pedidos e unidade pública) e os testes dela.
4. store-core: regras, `useCheckout`, `storage` e os testes deles.
5. Loja: `CheckoutPage` e os testes dela.
6. Admin: `OrderDetailDialog` e as fixtures.
7. Docs e a verificação completa.

## Critérios de aceite

- [ ] Um CEP de 8 dígitos preenche rua, bairro, cidade e UF, e o foco vai para o Número.
- [ ] Com o CEP do bairro igual ao da lista, ignorando acento e maiúscula, a área vem marcada com "Sugerido pelo seu CEP" e a taxa aparece.
- [ ] Sem correspondência, aparece o aviso, nada fica marcado e enviar sem escolher o bairro é barrado.
- [ ] A sugestão não troca um bairro que o cliente já escolheu.
- [ ] Com "Não sei o CEP" ou o CEP fora do ar, o pedido sai só com rua, número, bairro, cidade e UF. Cidade e UF já vêm com as da loja.
- [ ] O pedido grava as colunas, o `address_line` montado e o complemento no `address_details`. O painel mostra o endereço e o CEP. O acompanhamento continua sem endereço.
- [ ] A retirada não grava endereço; o CHECK garante isso.
- [ ] O cliente que voltar mantém nome e telefone do `v1` e o endereço do `v2`.
- [ ] Verificação completa e `lint:sql` passam.

## Como testar (na tela)

1. Aplique a migration nova no banco de dev e rode `npm run dev`. No admin, deixe a loja com entrega por bairro e um bairro da sua cidade cadastrado.
2. Na loja, monte um pedido, escolha Entrega e digite um CEP desse bairro. Confira os campos preenchidos e o bairro já marcado, com a taxa.
3. Digite um CEP de outro bairro. Confira o aviso e escolha o bairro na mão.
4. Toque em "Não sei o CEP", preencha à mão e envie. No admin, abra o pedido e confira o endereço e o CEP.
5. Volte à loja: o nome, o telefone e o endereço devem estar lembrados.
