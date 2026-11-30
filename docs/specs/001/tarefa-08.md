# T08 — Estado do montador e desenho da pizza

> Spec 001: seção 10, 001c, itens 2 a 5 (só as regras, sem as telas), seções 5.3 e 8 · Depende de: T03, T06 · Revisão Opus: não

## Objetivo

Toda a regra do montador mora num composable testável sem tela, e o resumo com o desenho em SVG existe como componente. As telas da T09 e da T10 só ligam botões a este estado.

## Arquivos

```
apps/loja/src/modules/pizza-builder/usePizzaBuilder.ts            o composable (abaixo)
apps/loja/src/modules/pizza-builder/geometry.ts                   sectorPath(index, k, radius, center)
apps/loja/src/modules/pizza-builder/components/PizzaDrawing.vue   props: slices: { color: string }[], label: string
apps/loja/src/modules/pizza-builder/components/BuilderSummary.vue props: catalog, builder (o retorno do composable)
apps/loja/src/__tests__/usePizzaBuilder.test.ts
apps/loja/src/__tests__/geometry.test.ts
apps/loja/src/__tests__/BuilderSummary.test.ts
```

## `usePizzaBuilder(catalog: Ref<PublicPizzaCatalog>, initialFlavorId?: string)`

Estado (refs internos):

```ts
sizeId: string
fractions: string[]                                   // flavorId por posição: fractions[0] é a posição 0
options: Map<string /* itemId */, number[] | null>    // null = pizza inteira
```

Inicialização (spec, item 2):

- tamanho = o primeiro de `catalog.sizes` com `maxFlavors >= 2`; se não houver, o primeiro;
- `initialFlavorId` no catálogo → `fractions = [id]`; senão, vazio;
- para cada grupo com `minSelect = 1`, pré-seleciona a primeira opção com preço 0 no tamanho inicial, se houver.

Ações e valores derivados:

| Nome | Comportamento |
|---|---|
| `size`, `maxFlavors` | o tamanho atual e o `maxFlavors` dele |
| `countOf(flavorId)` | quantas frações têm esse sabor |
| `isFull` | `fractions.length === maxFlavors` |
| `addFlavor(id)` | com `maxFlavors = 1`, troca o único sabor; senão, acrescenta no fim se não estiver cheia (cheia → não faz nada) |
| `removeFlavor(id)` | tira a fração desse sabor de maior posição; as seguintes sobem uma posição |
| `lockedCategory` | com `allowMixedCategories = false` e pelo menos uma fração, a categoria **oposta** à da posição 0; senão, `null` |
| `requestSize(id)` | se as frações cabem no novo tamanho, troca e devolve `{ ok: true }`; senão, não troca e devolve `{ ok: false, mustRemove: n }` |
| `applySize(id, positionsToRemove)` | troca o tamanho e tira exatamente essas posições; `positionsToRemove.length` diferente de `mustRemove` → `throw` (erro de programação) |
| `toggleOption(itemId)` | liga ou desliga a opção (como pizza inteira). Num grupo com `maxSelect = 1`, ligar uma desliga as outras do grupo. Num grupo com `maxSelect > 1` já cheio, ligar não faz nada. Num grupo com `minSelect = 1`, não desliga a única escolhida |
| `setOptionFractions(itemId, positions \| null)` | define frações específicas (ordenadas, sem repetir) ou pizza inteira; lista vazia = pizza inteira |
| `input` | `PizzaItemInput` com `quantity: 1`, as posições de `fractions` e as opções na ordem de `catalog.optionGroups` |
| `result` | `quotePizza(catalog.value, input)`, recalculado a cada mudança |
| `breakdown` | com `result.ok`: `{ pizzaCents: baseCents, groups: { groupId, name, cents }[] }`, um item por grupo com soma maior que 0, na ordem dos grupos |
| `pruneMissing()` | depois de recarregar o catálogo: tira frações, opções e o tamanho que não existem mais (tamanho ausente → regra da inicialização), e reaplica a pré-seleção dos grupos obrigatórios que ficaram vazios |

**Toda mudança em `fractions`** (adicionar, remover, `applySize` com remoção) apaga as opções com frações específicas; as de pizza inteira ficam (spec, item 4).

## `geometry.ts` e `PizzaDrawing`

- `sectorPath(i, k, r, c)` devolve o `d` de um setor: começa às 12 h e anda no sentido horário; o setor `i` vai de `360·i/k` a `360·(i+1)/k` graus. Com `k = 1`, um círculo inteiro (dois arcos). Arredonde as coordenadas para 2 casas para o teste ficar estável.
- `PizzaDrawing`: `<svg role="img" :aria-label="label">`, um anel da massa (`--ff-color-crust`), um `path` por fatia com `fill` = cor recebida e traço claro entre os setores (`--ff-color-surface`). Sem fatias, só o disco vazio.

## `BuilderSummary`

O bloco do topo do montador (spec, item 2): o desenho, "Média · 30 cm · 6 fatias" (sem o diâmetro se for `null`), uma linha por sabor com a bolinha, a fração somada e simplificada e o nome, na ordem do `summary`, e a linha "+ …" das opções com preço maior que 0. As cores saem de `flavorColor` (T06). Sem `result.ok` (por exemplo, 0 sabores), mostra só o desenho vazio e o tamanho.

Use os `fractions` e `options` do `result.quote` para os textos, em vez de recalcular: o `summary` e os preços vêm do `pizza-pricing`.

## Critérios de aceite

Com o seed da 7.1 escrito como `PublicPizzaCatalog` num fixture da loja:

- **Inicialização:** tamanho Média; com `initialFlavorId` de Calabresa, `fractions = [Calabresa]`; Borda com "Sem borda recheada"; um id fora do catálogo é ignorado.
- **Contador:** na Grande, Calabresa, Calabresa, Margherita → `quote.summary` = "2/3 Calabresa · 1/3 Margherita", `isFull` verdadeiro e um quarto `addFlavor` não muda nada; `removeFlavor(Calabresa)` tira a posição 1 e Margherita passa à posição 1.
- **Tamanho menor:** Grande com 3 frações → `requestSize(Média)` devolve `mustRemove: 1` e não troca; `applySize(Média, [0])` deixa as frações 1 e 2, renumeradas para 0 e 1.
- **Pequena:** `addFlavor` troca o sabor em vez de acrescentar.
- **Categorias:** com `allowMixedCategories = false` e Calabresa escolhida, `lockedCategory = 'sweet'`.
- **Opções por fração:** Bacon em `[0]`, depois `addFlavor` → Bacon some; Bacon na pizza inteira continua depois de `addFlavor`.
- **Preço:** Média, Calabresa + Quatro queijos, Catupiry e Bacon → `unitPriceCents` 7190 e `breakdown` = Pizza 5790, Borda 800, Adicionais 600; com `pricingRule = 'average'`, 6790.
- **`pruneMissing`:** um catálogo sem Margherita tira as frações dela e mantém o resto.
- `geometry.test.ts`: `k = 2`, setor 0 vai de (c, c − r) a (c, c + r) pela direita; `k = 1` é um círculo; `k = 4`, setor 1 começa às 3 h.
- `BuilderSummary.test.ts`: renderiza 2 `path` de fatia com as cores do seed, "1/2 Calabresa" e "+ Catupiry · Bacon"; o `aria-label` é o `summary`.

## Fora do escopo

Páginas, abas, diálogos e botões (T09, T10). Chamada ao servidor (T10).
