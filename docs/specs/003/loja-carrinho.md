# `loja/carrinho` — O carrinho no Balcão: barra, sheet e coluna fixa

> Spec [003](../003-loja-standard.md) v2: seções 6.6, 7.1 e 7.2 · Decisão 127 · Depende de: `carrinho/quantidade`, `loja/cardapio`, `loja/montador-adicionais` · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/loja-carrinho` · Commit: `feat(loja): carrinho no Balcão (loja/carrinho)`
> Escrita contra a `main` em `6451801` (PR #108). Na etapa 3, confira o `StorePage.vue` e o `BuilderPage.vue` como a `loja/cardapio` e a `loja/montador-adicionais` os deixaram: esta tarefa põe a terceira coluna nos dois.

## Objetivo

Trocar o `CartBar` pelo carrinho do Balcão. **Celular:** a `UiCartBar` no rodapé, que abre o carrinho em sheet. **Desktop:** uma coluna fixa de 360 px à direita, na loja e no montador, sempre aberta. Nos dois: alterar a quantidade (com a recotação do `useCartQuantity`), remover com "Desfazer" no `UiToast`, e o vazio "Sua sacola está vazia".

## Arquivos

```
apps/loja/src/modules/cart/components/CartPanel.vue     novo: a lista, os totais e "Finalizar pedido" (o conteúdo)
apps/loja/src/modules/cart/components/CartLine.vue      novo: um item, com quantidade e remover
apps/loja/src/modules/cart/components/CartDock.vue      novo: decide barra + sheet (celular) ou coluna (desktop)
apps/loja/src/modules/pizza-builder/components/CartBar.vue  apagado
apps/loja/src/pages/StorePage.vue                       a coluna do carrinho; o CartBar sai
apps/loja/src/modules/pizza-builder/pages/BuilderPage.vue   a coluna do carrinho
apps/loja/src/App.vue                                   o UiToastHost, se ainda não estiver
apps/loja/src/__tests__/CartPanel.test.ts               novo
apps/loja/src/__tests__/StorePage.test.ts               ver "Testes que mudam"
apps/loja/src/__tests__/ProductDialog.test.ts           ver "Testes que mudam"
e2e/tests/carrinho.spec.ts                              novo: o fluxo de desktop (spec, 7.3)
```

O módulo novo `modules/cart/` segue o [`guides/novo-modulo.md`](../../guides/novo-modulo.md) no que vale para a loja; confira no `.dependency-cruiser` se a loja tem regra por módulo e, se tiver, acrescente o `cart` como os outros.

## Celular e desktop

`CartDock` usa `useQuasar().screen.lt.md` (o mesmo corte do `UiLayer`, 1024 px):

| | Celular (< 1024 px) | Desktop (≥ 1024 px) |
|---|---|---|
| Com itens | `<footer class="fixed-bottom">` com a `UiCartBar` (`count`, `totalCents`); tocar abre o `UiLayer` "Sua sacola" com o `CartPanel` | `<aside aria-labelledby="cart-title">` com o `h2` "Sua sacola" e o `CartPanel`, `position: sticky; top: 72px`, altura máxima `calc(100vh - 96px)` com a lista rolando |
| Sem itens | Nada (nem barra, nem rodapé) | O `aside` com o vazio |
| Onde | Fora do contêiner da página | Terceira coluna do grid: na loja, `1fr 360px`; no montador, `360px 1fr 360px` |

Na loja, o corpo da `loja/cardapio` (até 816 px, centrado, com a grade de 2 colunas) passa a ficar alinhado à esquerda, ao lado da coluna (1200 − 360 − 24 = 816).

O `<footer>` mantém a classe `fixed-bottom` e não tem outro `button` além do da `UiCartBar`. A página reserva o espaço dele (`padding-bottom` de 80 px) só no celular e com itens. **No montador, no celular, a barra do carrinho não aparece:** o rodapé do montador já é a ação principal (spec, 7.1, "uma ação principal por tela").

## O `CartPanel`

```
<ul aria-label="Itens da sacola">
  <CartLine v-for item />
</ul>
<dl> Subtotal · R$ … </dl>                    (taxa e total são do checkout)
<UiButton block> Finalizar pedido </UiButton>
```

**`CartLine`:** o `summary` do item em 700; o tamanho (pizza) e as opções em Pequeno `ink-2`; o `UiPrice` do total do item; a `UiQuantity` (`label` "Quantidade de <summary>", 1 a `MAX_ITEM_QUANTITY`); e o `UiButton` `tertiary` "Remover".

- **Quantidade:** `useCartQuantity().change(id, n)`. Enquanto `pending` tem o id, a linha fica com `aria-busy="true"` e a `UiQuantity` desabilitada. Se `errors` tem o id, a mensagem aparece numa `UiAlert kind="error"` dentro da linha. A quantidade mostrada é sempre a do carrinho: ela volta sozinha quando a recotação falha (o núcleo já faz).
- **Remover:** `const removed = cart.remove(id)`; depois, `toast.show({ message: '<summary> removido', actionLabel: 'Desfazer', onAction: () => cart.restore(removed.item, removed.index) })`. O foco vai para o próximo "Remover" da lista, ou para o "Finalizar pedido" se não houver; com a lista vazia, para o título.
- **Vazio:** `UiEmpty` com `icon` `symRoundedShoppingBag`, `:level="3"`, título "Sua sacola está vazia", texto "Escolha uma pizza ou um produto do cardápio." Sem ação.
- **Finalizar pedido:** fecha a sheet (se aberta) e só então `router.push('/checkout')` (regra dos riscos da 003). No celular, esvaziar a sacola com a sheet aberta fecha a sheet; o toast com "Desfazer" continua.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| K1 | Celular, sem itens | Sem `footer` |
| K2 | Celular, um item | `footer.fixed-bottom` com "1", "Ver carrinho" e "R$ 49,90" |
| K3 | Tocar na barra | `role="dialog"` "Sua sacola" com o item, a quantidade e "Finalizar pedido" |
| K4 | Mais um na quantidade | `change(id, 2)` chamado; a linha `aria-busy` até a cotação; depois, o total novo na linha, no subtotal e na barra |
| K5 | A cotação falha | A quantidade volta a 1 e o erro aparece na linha |
| K6 | Remover | O item sai; `role="status"` com "… removido" e "Desfazer"; o foco vai para o próximo "Remover" |
| K7 | Desfazer | O item volta na mesma posição |
| K8 | Remover o único item no celular | A sheet fecha, a barra some, o toast fica |
| K9 | Desktop, sem itens · com itens | `complementary` "Sua sacola" com "Sua sacola está vazia" · com o item e "Finalizar pedido"; nenhum `footer` |
| K10 | Desktop, montador | A coluna da sacola à direita, ao lado do resumo e dos passos |
| K11 | Celular, montador | Sem a barra do carrinho; o rodapé é o do montador |
| K12 | "Finalizar pedido" na sheet | A sheet fecha e a rota vai para `/checkout`; o voltar do navegador volta à loja, sem reabrir a sheet |
| K13 | e2e de desktop (1280 × 800): loja → montador → Calabresa e Margherita → Adicionar → o item aparece na coluna → "Finalizar pedido" → `/checkout` | Passa |
| K14 | `grep -rn "q-\|\-\-ff-color-" apps/loja/src/modules/cart/` | Nada |
| K15 | Prints: barra e sheet em 360 px; coluna em 1280 px na loja e no montador, com 0 e com 3 itens; o toast com "Desfazer" | Conferidos pelo usuário na etapa 5 |
| K16 | `npm test` e `npm run e2e` | Passam, só com as mudanças de "Testes que mudam" |

Nos testes, o corte de largura é o do `UiLayer.test.ts`: `Screen.lt.md = true` (celular) ou `false` (desktop) no `beforeEach`, com o valor original de volta no `afterEach`.

### Testes que mudam

| Arquivo | Mudança | Por quê |
|---|---|---|
| `StorePage.test.ts` (bloco "carrinho") | `beforeEach` com `Screen.lt.md = true` | A barra só existe no celular |
| `StorePage.test.ts` | "a barra mostra o total": `all('span', bar()[0])` → as três partes da `UiCartBar` (`count`, rótulo, total), lidas pelo texto; os valores continuam `'1'`, `'Ver carrinho'`, `'R$ 49,90'` | A `UiCartBar` agrupa o contador e o rótulo num `span` |
| `StorePage.test.ts` | O "Remover" continua um `button` com esse texto; a lista é aberta pela barra, como hoje | — |
| `ProductDialog.test.ts` | `beforeEach` com `Screen.lt.md = true`; `text(get('footer'))` continua `'1Ver carrinhoR$ 14,00'` (se a `UiCartBar` mudar os espaços, compare sem espaços) | Idem |

Se qualquer outro teste precisar mudar de asserção, pare e relate.

## Revisão Opus

Foco: o foco depois de remover e desfazer; a sheet que fecha antes de navegar; o `aria-busy` e o erro da recotação; o layout de 3 colunas do montador em 1024 px (a largura mínima do desktop: 360 + 360 + o meio).

## Fora do escopo

- Taxa de entrega, pedido mínimo e total (`loja/checkout`).
- Editar uma pizza do carrinho no montador.
- Cupom (spec 008).

## Ao terminar

Relatório da etapa 5: K1 a K16, um a um. Prints do K15 com o Playwright contra o `npm run dev -w @foodflow/loja`: diga onde estão. Commit local, sem push.
