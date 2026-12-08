# `cupons/aceite` — O cupom de ponta a ponta e o fechamento da 008

> Spec [008](../008-cupons.md): seções 2, 12 (V15) e 14 · Depende de: `admin/cupons`, `admin/desconto-pedido`, `loja/faixa-cupom` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/cupons-aceite` · Commit: `test(cupons): cupom de ponta a ponta e domínio (cupons/aceite)`
> Escrita contra a `feat/loja-faixa-cupom` em `1a428a4`. Começa da `main` depois do merge dela.

## Objetivo

Fechar a 008 com três entregas:

1. o e2e V15: o dono cria e divulga o cupom no admin, o cliente toca na faixa, o checkout aplica o cupom, e o pedido chega ao painel com o desconto;
2. o `docs/domains/cupons.md`, que descreve o que o código faz hoje;
3. uma seção de cupons no roteiro de demonstração (`docs/guides/demo-montador.md`).

Esta tarefa não muda código de produção. Se o e2e só passar mudando um componente, uma rota ou um contrato, pare e relate.

## Arquivos

```
e2e/tests/cupons.spec.ts            novo: E7 (V15)
docs/domains/cupons.md              novo
docs/guides/demo-montador.md        + seção "Cupons (Forno Alto)" e uma linha em "O que ainda não existe"
```

**Moldes:**
- o e2e: o `smoke.spec.ts`, que já faz login no admin com `test.step` e abre a loja num contexto novo (`visitStore`); o `carrinho.spec.ts`, que monta a meio a meio de R$ 49,90 e vai ao checkout;
- o domínio: o `docs/domains/loja.md` (rotas, módulos, o que fica onde).

## O e2e (`cupons.spec.ts`)

Um teste, `E7: cupom divulgado no admin, aplicado na loja e visto no painel (V15)`, com um `test.step` por etapa. Ele usa o forno-alto do `dev:seed`: a Matriz fica aberta 24 h, com retirada e Pix.

| Etapa | O que faz | Confere |
|---|---|---|
| 1. Admin | Login como `dono@forno-alto.test`. Em **Cupons**, cria `E2E10`: percentual 10, sem mínimo, com "Divulgar na loja" ligado | A linha `E2E10` com o selo "Divulgado" |
| 2. Faixa | Contexto novo da loja (`http://forno-alto.loja.localhost:9002/`) | A faixa mostra `E2E10` e "10% em qualquer pedido". O toque troca "Toque para usar" por "Guardado para o checkout" |
| 3. Carrinho | Monta a meio a meio Calabresa + Margherita (R$ 49,90), como no `carrinho.spec.ts`, e vai para **Finalizar pedido** | Está em `/checkout` |
| 4. Checkout | O cupom entra sozinho ao abrir. Preenche nome e telefone, escolhe Retirada e Pix | O resumo tem "Desconto (E2E10)" com R$ 4,99, e o botão mostra "Fazer pedido · R$ 44,91" |
| 5. Envio | Toca em **Fazer pedido** | A página do pedido mostra a linha do desconto e o total de R$ 44,91 |
| 6. Painel | Na aba do admin, abre **Pedidos**. No diálogo de turno, toca em "Continuar sem som". Abre o pedido novo | O detalhe mostra "Cupom E2E10" e "− R$ 4,99" |

Notas:

- Use um telefone fixo que nenhum outro e2e use, por exemplo `(11) 98888-0707`.
- O "R$ 4,99" vem do arredondamento para baixo da decisão 135: 10% de 4 990 dá 499.
- O espaço depois do `R$` é sem quebra (U+00A0). Use regex com `\s`, como o `carrinho.spec.ts`.
- Antes de escrever os seletores, leia os componentes: `CouponDialog.vue` e `CouponsPage.vue` (admin), `CouponBanner.vue`, `CheckoutPage.vue`, `OrderSummary.vue` e a página do pedido (loja), `OrdersPage.vue`, `OrderCard.vue` e `OrderDetailDialog.vue` (admin). Use papéis e rótulos acessíveis, não classes CSS.
- O `smoke.spec.ts` cria a unidade Centro no forno-alto e roda depois deste arquivo, por ordem alfabética e com `workers: 1`. Se o checkout ou o painel pedirem uma escolha de unidade, escolha a Matriz pelo nome. Não dependa da ordem dos arquivos.
- Um cupom divulgado aparece em todos os e2e que rodam depois deste arquivo. Rode o `npm run e2e` inteiro e confira que os outros continuam passando. Se algum quebrar por causa da faixa, pare e relate: não arquive o cupom no fim do teste para esconder a quebra.

## O domínio (`docs/domains/cupons.md`)

Em português e com frases curtas, como o `loja.md`. Descreve o código como ele está, sem repetir a spec:

- **Onde fica cada parte:** o módulo `coupons` da API e as rotas (seção 7 da spec), a regra pura `couponDiscount` no `contracts`, a conferência no `placeInTx` do `orders`, a tela **Cupons** do admin, a faixa, o campo do checkout e o `setCoupon` do `store-core`, e a linha do desconto no painel.
- **O fluxo:** a prévia (`coupons/check`), a conferência no envio e o `422` que tira o cupom.
- **Uso e devolução:** a contagem sai do `orders`, e um pedido recusado ou cancelado devolve o uso (decisão 136).
- **O que o pedido guarda:** `coupon_id`, `coupon_code` e `discount_cents` (decisão 137).
- **Fora:** um link para a seção 13 da spec.

Cada afirmação tem que bater com o código. Na dúvida, abra o arquivo e confira.

## O roteiro (`demo-montador.md`)

Uma seção nova, `### Cupons (Forno Alto)`, depois de `### Aparência (Forno Alto)`. É um passo a passo curto, para mostrar ao vivo:

1. **Cupons** → **Novo cupom**: um código, 10%, "Divulgar na loja";
2. a faixa no cardápio, e o toque;
3. o desconto no checkout e no pedido;
4. a linha do cupom no painel.

Em "O que ainda não existe", uma linha nova: "Tem cupom de entrega grátis?". A resposta: não. A v1 tem só percentual e valor fixo (decisão 130).

## Testes

- `npm run e2e`: o E7 passa, e os 12 que já existiam continuam passando.
- Verificação de sempre: `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test`. O `format:check` também cobre os `.md`.

### Testes que mudam

Nenhum. Se um e2e existente quebrar, pare e relate.

## Fora do escopo

- Os casos V1 a V14 já têm testes de unidade e de API nas tarefas anteriores.
- O e2e com o cupom recusado no envio.
- Mudar o `README` do e2e ou a configuração do Playwright.

## Ao terminar

Relatório da etapa 5 com:

- as seis etapas do E7, uma a uma;
- a saída do `npm run e2e`;
- a lista das afirmações do `cupons.md`, cada uma com o arquivo que a confirma.

Confira `git status --short --ignored`. Faça um commit local, sem push.
