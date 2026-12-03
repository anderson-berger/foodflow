# T08 — Loja: destaques, categorias, diálogo do produto e selos

> Spec [004](../004-catalogo-geral.md): seção 10.2, D6, D12 · Depende de: T07 · Modelo: Sonnet · Revisão Opus: não

## Objetivo

O cliente vê na página da loja:

- os destaques;
- as pizzas, como hoje;
- uma seção por categoria de produto.

Ele abre um produto, escolhe a variação e os adicionais e adiciona ao carrinho. O que está esgotado aparece com o selo "Esgotado hoje" e não pode ser escolhido, também no montador. O visual é o de hoje: Quasar e o `tokens.css`, sem a direção Balcão.

Toda regra vem do `store-core` (T07). As telas só ligam botões a ele (decisão 76).

## Arquivos

```
apps/loja/src/components/SoldOutBadge.vue                         novo: o selo "Esgotado hoje"
apps/loja/src/modules/products/components/FeaturedList.vue        novo
apps/loja/src/modules/products/components/ProductSection.vue      novo: uma categoria
apps/loja/src/modules/products/components/ProductCard.vue         novo
apps/loja/src/modules/products/components/ProductDialog.vue       novo
apps/loja/src/pages/StorePage.vue                                 a ordem nova das seções
apps/loja/src/modules/pizza-builder/components/FlavorMenuList.vue sabor esgotado
apps/loja/src/modules/pizza-builder/components/FlavorPicker.vue   sabor esgotado
apps/loja/src/modules/pizza-builder/components/OptionGroupPicker.vue   opção esgotada
apps/loja/src/css/tokens.css                                      + a cor do selo, se precisar
apps/loja/src/__tests__/StorePage.products.test.ts                novo
apps/loja/src/__tests__/ProductDialog.test.ts                     novo
apps/loja/src/__tests__/BuilderPage.soldout.test.ts               novo
e2e/tests/produtos.spec.ts                                        novo: E5
docs/domains/produtos.md                                          + a loja
docs/guides/demo-montador.md                                      + abrir um produto
```

Cores só no `tokens.css`, porque o lint `colors` recusa cor escrita num `.vue`.

## Página da loja (`StorePage.vue`)

A ordem, de cima para baixo:

1. `StoreHeader`, como hoje.
2. **Destaques:** `<section aria-labelledby>` com o `h2` "Destaques". Só aparece se `featuredItems(storefront.catalog, storefront.products)` não for vazio.
   - Sabor: um link para `/montar?sabor=<id>`, igual ao da lista de sabores.
   - Produto: um `ProductCard`.
3. **Pizzas:** o `BuilderBanner` e a `FlavorMenuList`, como hoje.
4. **Uma `ProductSection` por categoria** de `storefront.products`, na ordem: `<section aria-labelledby>` com o `h2` do nome da categoria e um `ProductCard` por produto.
5. **Unidades**, como hoje.

O `ProductDialog` fica na página, uma instância só, aberta com o id do produto tocado.

**`ProductCard`** é um `<button>` cujo nome acessível começa pelo nome do produto. Ele mostra:

- o nome e a descrição;
- o preço:
  - "a partir de R$ x" com mais de uma variação disponível;
  - "R$ x" com uma só;
  - nenhum preço quando o `productFromPriceCents` é `null`;
- o `SoldOutBadge`, quando o `isOrderable` é falso. Nesse caso o botão fica `disabled` e não abre o diálogo (D6).

**`FlavorMenuList`:** um sabor esgotado não é link. Ele vira um bloco com o mesmo visual, o `SoldOutBadge` e `aria-disabled="true"`.

## `ProductDialog.vue`

- Um `q-dialog`. Ao abrir, cria o `useProductBuilder` e o `useAddProduct` num `effectScope`, que é parado ao fechar, como o `BuilderPage` faz com o montador.
- **Cabeçalho:** o nome, a descrição e o botão fechar.
- **Variações**, só quando há mais de uma: um `role="radiogroup"` com o rótulo "Tamanho". Cada opção traz o nome e o preço ("2 L · R$ 14,00"). As esgotadas ficam desabilitadas e com o selo.
- **Grupos**, na ordem do produto, cada um com o nome e uma dica:
  - "Escolha 1" quando o mínimo e o máximo são 1;
  - "Opcional" quando o mínimo é 0;
  - "Escolha até N" quando o máximo é maior que 1.

  Com máximo 1, as opções são rádios; com mais, checkboxes. As opções esgotadas ficam desabilitadas e com o selo, e o preço aparece quando é maior que zero ("+ R$ 2,00").
- **Rodapé:** o botão "Adicionar" com o total (`result.quote.totalCents` quando `ok`), desabilitado sem `result.ok` ou com `status === 'sending'`. A mensagem do `useAddProduct` aparece com `role="alert"`.
- Com o desfecho `added`, o diálogo fecha.

## Montador

- `FlavorPicker`: o botão "Adicionar <sabor>" fica `disabled` quando o `builder.canAddFlavor(id)` é falso por esgotado, com o `SoldOutBadge`. Os outros motivos de bloqueio que já existem (pizza cheia, categoria travada) não mudam.
- `OptionGroupPicker`: uma opção com `soldOut` fica desabilitada e com o selo.

## Critérios de aceite

Os critérios L1 a L6 e E5 estão na [seção 14.3 da spec](../004-catalogo-geral.md). Os testes de tela seguem o molde do `StorePage.test.ts`: `fakeApi`, `mountPage` e os helpers. O catálogo de produtos vem do `DEMO_PRODUCT_CATALOG` (T07), pela rota `'/products/catalog'`.

**`StorePage.products.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| L1 | Calabresa e Coca-Cola em destaque, e o catálogo de produtos completo | Os `h2` em ordem: "Destaques", "Pizzas", "Pizzas doces", as categorias do catálogo, "Nossas unidades" |
| L2 | Coca-Cola com as duas variações esgotadas | O cartão tem o selo e está `disabled`, e clicar não abre o diálogo |
| L3 | Pudim (variação única) | O cartão mostra "R$ 12,00", sem "a partir de" |
| L5 | Calabresa esgotada | Na lista de pizzas, sem link para o montador, com o selo. No destaque, também sem link |
| L6 | Rota `/products/catalog` padrão (catálogo vazio) e nenhum destaque | Os `h2` são os de hoje, sem "Destaques" e sem categoria |

**`ProductDialog.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| L3b | Abrir o Pudim | Sem o grupo de rádio "Tamanho" |
| L4 | Abrir o X-Bacon | "Adicionar" desabilitado. Depois de escolher "Ao ponto", habilitado com "R$ 32,00" |
| L4b | Coca-Cola: escolher "2 L" e adicionar, com o servidor devolvendo o mesmo preço | O diálogo fecha, e a barra do carrinho mostra 1 item e R$ 14,00 |
| L4c | Servidor responde `422 variant_sold_out` | O diálogo continua aberto, com a mensagem "O cardápio mudou. Revise sua pizza." (a mensagem atual do `store-core`) e `role="alert"` |
| L4d | Opção esgotada | O controle dela está desabilitado e tem o selo |

**`BuilderPage.soldout.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| L7 | Calabresa esgotada no montador | O botão "Adicionar Calabresa" está desabilitado e tem o selo |
| L8 | Opção de borda esgotada | Desabilitada, com o selo |

**E5** (`e2e/tests/produtos.spec.ts`, molde do `montador.spec.ts`, com o cardápio do `dev:seed`):

1. Abrir a loja forno-alto.
2. Na região "Refrigerantes", tocar "Coca-Cola" e escolher o "2 L".
3. Tocar "Adicionar" e esperar o diálogo fechar.
4. Montar a meio a meio do E2 (Calabresa e Margherita) e adicionar.
5. A barra do carrinho mostra `2` e `R$ 63,90`.

Use `getByRole('region', { name: 'Refrigerantes' })`, porque a Coca-Cola também aparece em Destaques.

**Mais:**

- Todos os testes atuais passam sem mudança, inclusive o E2, o E3 e o E4.
- `npm run e2e` verde.
- Lint de cores e de marca verdes.

## Mensagem do diálogo

O `useAddProduct` reusa as mensagens do montador, e a de `catalog-changed` fala em "sua pizza". Num produto, isso soa estranho. **Não mude o `store-core` nesta tarefa.** Registre no relatório para a condutora decidir. A T10 pode trocar por uma mensagem neutra.

## Fora do escopo

- Visual Balcão, bottom sheet, abas de categoria fixas no topo: 003b e 003c.
- Quantidade no diálogo e edição do carrinho.
- Fotos de produto: spec 007.

## Ao terminar

Relatório da etapa 5: L1 a L8 (com os casos b, c e d), um a um, a saída do e2e, o que a mensagem de `catalog-changed` mostra num produto e qualquer desvio, com o motivo. Commit local, sem push.
