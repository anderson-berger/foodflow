# T09 — Montador, passo 1: tamanho e sabores

> Spec 001: seção 10, 001c, itens 2, 3 e 5 · Depende de: T07, T08 · Revisão Opus: não

## Objetivo

A página `/montar` mostra a página 2 do mockup: topo, resumo, as duas abas de passo, os tamanhos, as abas Salgadas e Doces com o contador por sabor e o rodapé com o "Continuar".

## Arquivos

```
apps/loja/src/modules/pizza-builder/pages/BuilderPage.vue               substitui o esqueleto da T07
apps/loja/src/modules/pizza-builder/components/SizePicker.vue
apps/loja/src/modules/pizza-builder/components/FlavorPicker.vue        abas + linhas com contador
apps/loja/src/modules/pizza-builder/components/RemoveFractionsDialog.vue
apps/loja/src/modules/pizza-builder/components/BuilderFooter.vue       breakdown + botão; recebe label e evento
apps/loja/src/__tests__/BuilderPage.step1.test.ts
```

## Página

- Usa `useStorefrontStore().load()` (não refaz se a `/` já carregou) e cria o `usePizzaBuilder` quando o catálogo chega, com `route.query.sabor`. Os estados de carregando, `not-found` e erro são os da `StorePage`. Catálogo sem tamanho → volta para `/`.
- **Topo:** botão voltar (`aria-label="Voltar"`, vai para `/`), o nome da loja e o título "Monte sua pizza".
- **Abas de passo:** "1 · Tamanho e sabores" e "2 · Borda e adicionais". A 2 fica desabilitada sem sabor. O passo atual fica num `ref` da página, não na URL.
- O resumo (`BuilderSummary`) fica fixo em cima; a lista rola por baixo dele. Nada pode criar rolagem horizontal a 360 px.

## Passo 1

Textos e regras na spec, item 3. Pontos de atenção:

- **`SizePicker`:** um botão por tamanho, com `aria-pressed`. Clicar chama `requestSize`; com `mustRemove`, abre o `RemoveFractionsDialog`.
- **`RemoveFractionsDialog`:** título "A Média cabe 2 sabores. Qual quer tirar?" (com o nome e o `maxFlavors` do tamanho novo; "1 sabor" no singular). Uma caixa de seleção por fração ("1ª · Calabresa"). "Confirmar" só habilita com exatamente `mustRemove` marcadas e chama `applySize`. "Cancelar" fecha sem mudar nada.
- **Texto da regra:** só quando `maxFlavors > 1`, seguido de "X de N escolhidos".
- **`FlavorPicker`:** abas "Salgadas" e "Doces" (`q-tabs`), a de Doces só com sabor doce. A aba de `lockedCategory` fica desabilitada e, abaixo das abas, aparece "Esta pizzaria não mistura salgadas e doces na mesma pizza." Ao abrir com `?sabor=` doce, a aba Doces vem selecionada.
- **Linha de sabor:** bolinha (`flavorColor`), nome, selo da faixa (`tierBadge` da T07), descrição em uma linha com reticências, preço da faixa no tamanho atual (`formatCents`).
  - `maxFlavors = 1`: um botão ✓ (`aria-pressed`) que chama `addFlavor`.
  - `maxFlavors > 1` e `countOf = 0`: botão + (`aria-label="Adicionar <nome>"`), desabilitado com `isFull`.
  - `countOf > 0`: "−" (`aria-label="Tirar <nome>"`), o número e "+" (desabilitado com `isFull`).
- **`BuilderFooter`:** "Pizza R$ X · Borda R$ Y · …" a partir do `breakdown`, e o botão **"Continuar"** com `formatCents(unitPriceCents)`. Sem sabor, o botão fica desabilitado e o breakdown some. "Continuar" vai para o passo 2.

## Critérios de aceite (`BuilderPage.step1.test.ts`)

Com `fakeApi`, `DEMO_CATALOG`, `FORNO_ALTO_STORE` e `mountPage(BuilderPage, { path: '/montar' })`, todos da T06.

- **Troca de tamanho (aceite da spec):** Grande com 3 frações → clicar em Média abre "A Média cabe 2 sabores. Qual quer tirar?"; "Cancelar" mantém a Grande e as 3 frações; marcar uma e "Confirmar" deixa a Média com 2.
- **Bloqueio de categorias (aceite da spec):** com `allowMixedCategories = false`, escolher Calabresa desabilita a aba Doces e mostra o motivo; tirar a Calabresa libera.
- **Contador (aceite da spec):** na Grande, + Calabresa, + Calabresa, + Margherita → o resumo mostra "2/3" e "Calabresa" e o + de Portuguesa fica desabilitado.
- **Preço:** Média, Calabresa + Quatro queijos → rodapé "Pizza R$ 57,90" e "Continuar R$ 57,90"; o texto diz "o preço do sabor mais caro" e "2 de 2 escolhidos".
- **Entrada pelo cardápio:** `/montar?sabor=<Romeu e Julieta>` abre com a aba Doces e o sabor no resumo.
- **Sem sabor:** "Continuar" e a aba 2 desabilitados.

## Fora do escopo

Passo 2 e Adicionar (T10).
