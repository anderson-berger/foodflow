# `loja/produto` — O produto simples em camada

> Spec [003](../003-loja-standard.md) v2: seções 6.6, 7.2 e 8 · Decisão 127 · Depende de: `carrinho/quantidade`, `loja/componentes-camadas` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-produto` · Commit: `feat(loja): produto simples em camada (loja/produto)`
> Escrita contra a `main` em `6451801` (PR #108). Não mexe no `StorePage.vue`: pode correr junto com a `loja/topo-loja` e a `loja/cardapio`.

## Objetivo

Refazer o `ProductDialog` sobre o `UiLayer`: foto, nome, descrição, variações e adicionais em `UiChoice`, quantidade em `UiQuantity` e a `UiActionBar` com "Adicionar · n" e o preço vivo. A regra continua no `useProductBuilder` e no `useAddProduct`; a quantidade já existe neles (`carrinho/quantidade`).

## Arquivos

```
apps/loja/src/modules/products/components/ProductDialog.vue   refeito sobre o UiLayer
apps/loja/src/__tests__/ProductDialog.test.ts                 ver "Testes que mudam" e os casos novos
e2e/tests/produtos.spec.ts                                    o voltar do navegador fecha a camada (caso novo)
```

As regras da `loja/componentes-base` valem aqui. No `ProductDialog.vue`, nenhum `q-*` nem `--ff-color-*`. A interface do componente não muda (`productId`, `close`): o `StorePage.vue` não muda.

## A estrutura

```
<UiLayer :model-value="productId !== null" :title="product.name" @update:model-value="!$event && emit('close')">
  foto (img alt="" com width/height, 4:3, raio lg) ou o fundo da categoria com a inicial
  <p> descrição </p>
  <fieldset> <legend> Tamanho </legend> UiChoice type="radio" × variações </fieldset>    (só com 2 ou mais)
  <fieldset> <legend> grupo </legend> <p> dica </p> UiChoice × itens </fieldset>          (um por grupo)
  <UiQuantity v-model="quantity" label="Quantidade" />
  <template #footer>
    <UiAlert kind="error"> mensagem do useAddProduct </UiAlert>                          (só com mensagem)
    <UiActionBar label="Adicionar" :count="quantity" :cents="total" … @click="add" />
  </template>
</UiLayer>
```

- O título da camada é o nome do produto: o `UiLayer` já o põe como título do `role="dialog"` (`h2`).
- **Foto:** `<img alt="">` com `width="640" height="480"`, `object-fit: cover`, largura total. Sem foto, o mesmo bloco com `background: var(--ff-photo-<tom>)` e a inicial do nome em `--ff-font-display` 48 px, `aria-hidden`. O tom é o mesmo do card do produto na lista (o rodízio por categoria da `loja/cardapio`): passe-o do `StorePage` ao `ProductDialog` junto com o `productId`, ou repita a regra num helper do `modules/products/` usado pelos dois.
- **Variações:** `UiChoice type="radio"`, `name="variant"`, `label` = nome da variação, `price` = `formatCents(priceCents)`, `soldOut`. `@change` → `builder.selectVariant(id)`.
- **Grupo de escolha única:** `UiChoice type="radio"`, `name` = id do grupo. Grupo opcional: um primeiro `UiChoice` "Nenhuma opção", marcado quando nada está escolhido, que limpa o grupo (a função `clear` de hoje).
- **Grupo de várias escolhas:** `UiChoice type="checkbox"` com `limitReached` = grupo cheio (o `isFull` de hoje).
- **Preço do item no `UiChoice`:** `+ R$ 4,00` quando maior que zero (o `priceOf` de hoje); sem preço quando zero.
- **Dica do grupo:** o `hintOf` de hoje, em Pequeno `ink-2`, logo abaixo da `legend`.
- **Quantidade:** `UiQuantity` de 1 a `MAX_ITEM_QUANTITY`, `v-model` ligado a `builder.quantity` / `builder.setQuantity`.
- **Barra:** `UiActionBar` com `label="Adicionar"`, `count` = quantidade, `cents` = `result.quote.totalCents` (já multiplicado pela quantidade), `disabled` quando não há cotação válida, `disabledReason` = a primeira dica de grupo obrigatório não cumprido ("Escolha 1 em Ponto da carne"), `loading` durante o envio.
- Ao adicionar com sucesso, a camada fecha (`emit('close')`) e a regra dos riscos da 003 vale: nada navega com a camada aberta.

**Celular:** sheet (o padrão do `UiLayer` abaixo de 1024 px). **Desktop:** `modal` de 560 px. O corpo rola; a barra fica fixa no rodapé da camada.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| P1 | Abrir a Coca-Cola | `role="dialog"` com o nome "Coca-Cola"; `fieldset` "Tamanho" com dois rádios ("Lata 350 ml", "2 L") e os preços |
| P2 | Pudim (variação única) | Sem o `fieldset` "Tamanho"; "Calda extra" e "Opcional" |
| P3 | X-Bacon antes do ponto | Botão "Adicionar" com `aria-disabled` (ou `disabled`) e o motivo escrito; depois de "Ao ponto", habilitado com "R$ 32,00" |
| P4 | Opção esgotada | O rádio desabilitado e "Esgotado" no cartão |
| P5 | Grupo de várias escolhas cheio | Os outros checkboxes desabilitados e "Limite atingido" |
| P6 | Quantidade 3 na Coca-Cola 2 L | A barra mostra "Adicionar · 3" e R$ 42,00; o item vai ao carrinho com `quantity: 3` |
| P7 | O servidor confirma | A camada fecha e a barra do carrinho conta o item |
| P8 | O cardápio mudou (422) | `role="alert"` com "O cardápio mudou. Revise o produto." dentro da camada |
| P9 | Esc · botão Fechar · voltar do navegador | Fecham a camada sem adicionar |
| P10 | e2e: abrir a Coca-Cola e voltar do navegador | A camada fecha e a página continua a da loja (`heading` "Forno Alto" visível) |
| P11 | `grep -n "q-\|\-\-ff-color-" apps/loja/src/modules/products/components/ProductDialog.vue` | Nada |
| P12 | Prints da camada da Coca-Cola e do X-Bacon em 360 px e 1280 px | Conferidos pelo usuário na etapa 5 |
| P13 | `npm test` e `npm run e2e` | Passam, só com as mudanças de "Testes que mudam" |

### Testes que mudam

| Arquivo | Mudança | Por quê |
|---|---|---|
| `ProductDialog.test.ts` | `radio(name)`: de `[role="radio"]` para o `label` que contém um `input[type="radio"]` e começa com o nome; "marcado" e "desabilitado" passam a ler o `input` (`checked`, `disabled`) | O `UiChoice` usa o `input` nativo, sem `role` |
| `ProductDialog.test.ts` | "a Coca-Cola mostra o tamanho": de `'Lata 350 ml · R$ 6,00'` para o nome e o preço lidos separados (`'Lata 350 ml'` e `'R$ 6,00'` no mesmo cartão) | O preço sai do rótulo e vai para a nota do `UiChoice` |
| `ProductDialog.test.ts` | L4d: "Esgotado hoje" → "Esgotado" | É o texto do `UiChoice` (spec, 6.4) |
| `ProductDialog.test.ts` | `addButton()` e `text(addButton())`: o texto passa a ser o da `UiActionBar` ("Adicionar" e o preço, em partes); confira com `toContain` | A barra separa o rótulo e o preço |
| `ProductDialog.test.ts` | `get('h2', dialog())` → o título do `UiLayer` | O `h2` é do `UiLayer` |
| `e2e/tests/produtos.spec.ts` | `dialog.getByRole('radio', { name: /^2 L/ })` continua: o `input` dentro do `label` tem o nome acessível do rótulo. Se o nome passar a incluir o preço, mude só o regex | — |

Se qualquer outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- **Observação do item.** A spec (7.2) põe a observação na camada, mas o núcleo não a guarda, e o admin e a comanda não a mostram: o texto do cliente se perderia. Fica para uma tarefa própria, depois da `pedidos/comanda` (ver o README, "Ajustes").
- O card do produto na lista (`loja/cardapio`).
- O carrinho (`loja/carrinho`).

## Ao terminar

Relatório da etapa 5: P1 a P13, um a um. Prints do P12 com o Playwright contra o `npm run dev -w @foodflow/loja`: diga onde estão. Commit local, sem push.
