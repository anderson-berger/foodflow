# `loja/checkout` — O checkout no Balcão

> Spec [003](../003-loja-standard.md) v2: seções 7.1 e 7.2 · Decisão 127 · Depende de: `loja/componentes-camadas` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-checkout` · Commit: `feat(loja): checkout no Balcão (loja/checkout)`
> Escrita contra a `main` em `6451801` (PR #108). Mexe só em `modules/checkout/` e em dois componentes de `ui/`: pode correr junto com as trilhas da loja e do montador.

## Objetivo

Refazer a página `/checkout` no Balcão: campos em `UiField` e `UiTextArea`, Entrega / Retirada em `UiSegmented`, bairro e pagamento em `UiChoice`, o resumo e o botão de pedir. No desktop, o resumo vai para a coluna da direita. A regra continua toda no `useCheckout`: nenhuma mudança no `store-core`.

## Arquivos

```
apps/loja/src/modules/checkout/pages/CheckoutPage.vue       refeito
apps/loja/src/modules/checkout/components/OrderSummary.vue  refeito
apps/loja/src/ui/UiField.vue                                prop nova: name
apps/loja/src/ui/UiTextArea.vue                             prop nova: name
apps/loja/src/ui/UiChoice.vue                               prop nova: value
apps/loja/src/__tests__/ui/UiFields.test.ts                 os testes do name
apps/loja/src/__tests__/ui/UiChoice.test.ts                 o teste do value
apps/loja/src/__tests__/CheckoutPage.test.ts                ver "Testes que mudam"
```

As regras da `loja/componentes-base` valem aqui. Nos dois arquivos de `modules/checkout/`, nenhum `q-*` nem `--ff-color-*`.

**Props novas.** `UiField` e `UiTextArea` ganham `name?: string`, posto no `input`/`textarea`. `UiChoice` ganha `value?: string`, posto no `input`. Um teste para cada, nos arquivos de teste de cada componente.

## A página

```
<header>  UiIconButton "Voltar" (router.push('/'))  <h1> Finalizar pedido </h1>  </header>
<UiAlert kind="info"> aviso de fechada </UiAlert>                (o ClosedBanner da loja/topo-loja, se já estiver na main)
<div class="checkout__grid">
  <form novalidate @submit.prevent="submit">
    <section aria-labelledby="who-title">     <h2> Seus dados </h2>
      Unidade (select nativo no visual do UiField, name="unit")   só com mais de uma unidade aberta
      UiField Nome (name="name", autocomplete="name")
      UiField Telefone (name="phone", type="tel", autocomplete="tel")
      "Não sou eu" (UiButton tertiary)                            só com cliente salvo
    </section>
    <section aria-labelledby="how-title">     <h2> Entrega </h2>
      UiSegmented label="Como receber" (Entrega · Retirada)       só com as duas formas; com uma, o texto dela
      bairro: UiChoice type="radio" name="neighborhood" :value="id" × bairros, com a taxa no price
      UiField Endereço (name="addressLine") · UiField Complemento e referência (name="addressDetails")
    </section>
    <section aria-labelledby="pay-title">     <h2> Pagamento </h2>
      UiChoice type="radio" name="paymentMethod" × formas
      dinheiro: UiField Troco para (name="changeFor", inputmode="decimal") · UiChoice checkbox "Não preciso de troco"
    </section>
    UiTextArea Observação (name="notes", maxlength 280)
    UiAlert kind="info" (notice) · UiAlert kind="error" (message, errors.items)
    UiButton type="submit" block  Fazer pedido / Confirmar pedido      celular: no rodapé fixo
    <p role="status"> disabledReason </p>
  </form>
  <OrderSummary />                             desktop: coluna da direita, sticky
</div>
```

- **Erros dos campos:** cada `errors.<campo>` vai no `error` do `UiField`/`UiTextArea`; os dos grupos (`fulfillment`, `neighborhoodId`, `paymentMethod`) numa linha com `role="alert"` logo abaixo do grupo, com o ícone de erro, como o `UiField` faz.
- **Bairro:** a taxa de cada bairro no `price` do `UiChoice` ("R$ 6,00" ou "Grátis"). Mais de 8 bairros: a lista fica numa caixa de até 336 px de altura com rolagem, e o bairro escolhido aparece numa linha acima dela ("Bairro: Centro · R$ 6,00"), para não se perder.
- **Celular:** o botão de pedir fica num rodapé fixo (como o do montador), com o total à direita dentro do botão ("Fazer pedido · R$ 55,90"); o resumo fica no fim do formulário, antes do rodapé.
- **Desktop (≥ 1024 px):** grade `1fr 400px`, 32 px de vão; o `OrderSummary` na direita, `position: sticky; top: 24px`; o botão de pedir no fim do formulário (sem rodapé fixo).

## O resumo

`OrderSummary` continua `<section class="summary" aria-labelledby="summary-title">` com o `h2` "Resumo", e cada item continua `li.summary__item`: os testes os acham assim.

- Item: `summary` em 700, tamanho em Pequeno `ink-2`, `UiPrice` à direita. Com erro: `UiAlert kind="error"` com o texto e, no slot `action`, o `UiButton` `tertiary` "Remover".
- Totais em `<dl>`: Subtotal, Taxa de entrega ("A definir", "Grátis" ou o valor), Total em H3 com `UiPrice size="lg"`. O prazo em Pequeno, como hoje.
- Superfície `surface`, raio `lg`, borda `line`, 16 px de respiro (24 no desktop).

## Critérios

| # | Caso | Esperado |
|---|---|---|
| F1 | Abrir com um item | `h1` "Finalizar pedido"; as três seções com os `h2`; o resumo com o item e o total |
| F2 | Loja com entrega e retirada | `radiogroup` "Como receber" com "Entrega" e "Retirada"; escolher Retirada esconde bairro e endereço |
| F3 | Entrega por bairro | Os bairros como rádios `name="neighborhood"`, com a taxa; escolher um atualiza a taxa e o total do resumo |
| F4 | Dinheiro | Aparecem "Troco para" e "Não preciso de troco"; marcar o segundo esconde o primeiro |
| F5 | Enviar com campos vazios | O erro de cada campo no campo, com `aria-invalid` |
| F6 | Item que mudou no cardápio | O `role="alert"` do item no resumo com "Remover" |
| F7 | Pedido feito | Vai para `/pedido#<token>` |
| F8 | Loja fechada | O aviso de fechada e o botão desabilitado com o motivo em `role="status"` |
| F9 | `UiField` com `name` · `UiChoice` com `value` | O `input` tem o `name` · o `value` |
| F10 | `grep -n "q-\|\-\-ff-color-" apps/loja/src/modules/checkout/**/*.vue` | Nada |
| F11 | Prints em 360 px e 1280 px: entrega por bairro com dinheiro, retirada com Pix, e com erros | Conferidos pelo usuário na etapa 5 |
| F12 | `npm test` e `npm run e2e` | Passam, só com as mudanças de "Testes que mudam" |

### Testes que mudam

| Arquivo | Mudança | Por quê |
|---|---|---|
| `CheckoutPage.test.ts` | `choose('neighborhood', id)`: de `select[name=…]` com `change` para clicar no `input[name="neighborhood"][value="<id>"]` | O bairro vira `UiChoice` (spec, 7.2) |
| `CheckoutPage.test.ts` | `labelled('[role="radio"]', 'Entrega')` e `'Dinheiro'`: de `[role="radio"]` para o `label` que contém um `input[type="radio"]` | O `UiSegmented` e o `UiChoice` usam o `input` nativo |
| `CheckoutPage.test.ts` | `type(name, value)`: se o evento `input` não chegar ao `v-model` do `UiField`, troque para `dispatchEvent(new Event('input', { bubbles: true }))` | O campo é outro |
| `CheckoutPage.test.ts` | `get('input[readonly]')`: se o caso conferir um campo só de leitura que deixe de existir, pare e relate | — |

O `select[name="unit"]` continua `select` nativo: os testes dele não mudam. Se qualquer outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- Regras do checkout, campos novos, cupom (spec 008).
- A página do pedido (`loja/acompanhamento`).
- A coluna do carrinho (`loja/carrinho`): no checkout, a coluna da direita é o resumo.

## Ao terminar

Relatório da etapa 5: F1 a F12, um a um. Prints do F11 com o Playwright contra o `npm run dev -w @foodflow/loja`: diga onde estão. Commit local, sem push.
