# `admin/cardapio-tabela` — Tamanhos e Sabores em tabela, botões no cabeçalho

> Spec [009c](../009c-admin-layout.md): Como funciona (Ação principal, Registros, Contador); critérios 4, 6, 7 e 8; decisão 158 · Depende de: `admin/layout-base` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-cardapio-tabela` · Commit: `feat(admin): tamanhos e sabores em tabela (admin/cardapio-tabela)`
> Escrita contra a `main` em `54b7e86`, antes da `admin/layout-base`. Confira os nomes do `FfTabs` e do `PageShell` depois do merge dela.

## Objetivo

1. Uma peça nova no kit: `FfTable`, uma tabela que vira cartões no celular.
2. Tamanhos e Sabores numa tabela.
3. Os botões de criar do Cardápio no cabeçalho do cartão, nunca sozinhos numa linha.
4. Contador em toda sub-aba que é lista.

**Fora desta tarefa:** arrastar para ordenar, o menu ⋯, a matriz de Faixas e preços, a lista de Produtos (o `aparencia.spec.ts` clica na linha "Pudim" como botão) e os grupos de Bordas e adicionais e de Adicionais, que mudam só o botão.

## Arquivos

```
apps/admin/src/components/ui/FfTable.vue                         novo: tabela do kit, cartões no celular
apps/admin/src/modules/pizza-catalog/tabs/SizesTab.vue            tabela; "Novo tamanho" no cabeçalho do cartão
apps/admin/src/modules/pizza-catalog/tabs/FlavorsTab.vue          tabela com foto; filtro e botão na mesma linha
apps/admin/src/modules/pizza-catalog/tabs/OptionsTab.vue          "Novo grupo" no cabeçalho do cartão
apps/admin/src/modules/product-catalog/tabs/CategoriesTab.vue     "Nova categoria" no cabeçalho do cartão
apps/admin/src/modules/product-catalog/tabs/AddonsTab.vue         "Novo grupo" no cabeçalho do cartão
apps/admin/src/modules/product-catalog/tabs/ProductsTab.vue       "Novo produto" no cabeçalho do cartão
apps/admin/src/modules/pizza-catalog/pages/PizzaCatalogPage.vue   contador em Bordas e adicionais
apps/admin/src/modules/product-catalog/pages/ProductCatalogPage.vue  contador em toda sub-aba que é lista
apps/admin/src/__tests__/ff-kit.test.ts                           + FfTable
```

## Passos

### 1. `FfTable`

Um invólucro de `<table>` com o estilo do kit, dentro de um `FfCard` `flush`:

- O cabeçalho em texto 13 px, peso 600, cor `--ff-text-3`. As linhas têm ~48 px e divisória `--ff-divider`. O hover usa um fundo suave.
- A coluna de número tem a classe `ff-table__num`: alinhada à direita, com `font-variant-numeric: tabular-nums`.
- A coluna de ações fica estreita, à direita, com o cabeçalho só para leitor de tela.
- Abaixo de 600 px, cada `tr` vira um cartão: a primeira célula (o nome) em cima, em negrito, e as outras rotuladas pelo `data-label` embaixo. O toggle e o lápis ficam no canto de cima. Nada de rolagem lateral. A matriz de Faixas (`TiersTab.vue`, `@media (max-width: 599px)`) já faz isso: reaproveite a ideia.
- Linha clicável: o clique na linha abre a edição, como hoje. O teclado chega pelo lápis (`FfButton` com `aria-label`), então o `tr` não vira botão.

O formato da API (slots, props ou só a classe) fica com você. Ele tem que servir para Tamanhos e Sabores. Diga no relatório o que escolheu.

### 2. Tamanhos

Um `FfCard` `flush` com o título "Tamanhos" e a descrição "A ordem aqui é a ordem da loja.". O "Novo tamanho" vai no slot `actions`, e a barra `.sizes__bar` sai.

| Coluna | Conteúdo |
|---|---|
| Nome | `size.name` |
| Diâmetro | `40 cm`, ou "—" sem diâmetro (`ff-table__num`) |
| Fatias | número (`ff-table__num`) |
| Sabores | "até N", ou "1" (`ff-table__num`) |
| Ativo | toggle sem rótulo visível, com `aria-label` "`<nome>`: ativo" como hoje |
| (ações) | lápis "Editar `<nome>`" |

A ordem continua a do catálogo (`sort`). O ícone de régua sai. O `sizeCaption` continua no `size-form.ts`, porque tem teste. Se ficar sem uso, diga no relatório e não apague.

O estado vazio (`EmptyState`) e o diálogo não mudam. Sem `canManage`, somem a coluna Ativo, as ações e o botão, e o status aparece como `FfTag` ("Ativo" ou "Inativo").

### 3. Sabores

A linha de cima continua com o filtro (`pill`) à esquerda e o "Novo sabor" à direita, junto da dica "Cadastre uma faixa…". Ela não é um botão sozinho, então só confira que fica numa linha a 1440 px.

A tabela:

| Coluna | Conteúdo |
|---|---|
| Sabor | foto de 40 px com raio (ou o ícone no quadrado suave, como no `FfListRow`), o nome e, embaixo, a descrição numa linha com reticências |
| Faixa | `FfTag` neutra |
| Situação | `FfTag` do `flavorStatus` (À venda, Esgotado hoje, Desativado) e "Destaque" se `featured` |
| Ativo | toggle sem rótulo visível, com o `aria-label` de hoje |
| (ações) | lápis "Editar `<nome>`" |

A regra do filtro e do estado continua no `flavor-list.ts`, sem mudar.

### 4. Os outros botões de criar

Em `OptionsTab`, `CategoriesTab`, `AddonsTab` e `ProductsTab`, o botão sai da barra própria (`.options__bar`, `.categories__bar`, `.addons__bar`, `.products__bar`) e vai para o slot `actions` do `FfCard` da lista. Dê ao cartão um título curto, se ele ainda não tiver. Se a tela tem um cartão por grupo, o botão vai numa linha de cabeçalho da seção, com o título à esquerda e o botão à direita. Com a lista vazia (`EmptyState`), o botão fica no `EmptyState` ou num cabeçalho, nunca sozinho numa linha. A dica "Crie uma categoria antes." vai junto do botão. O "+ adicional" dentro de cada grupo (`.addons__add`) não muda.

### 5. Contadores

`PizzaCatalogPage`: além de sabores, tamanhos e faixas, as Bordas e adicionais mostram o número de grupos. Regras continua sem. Mude o comentário "Contador só onde ajuda" para a regra nova: contador em toda aba que é lista.

`ProductCatalogPage`: as Categorias e os Produtos já têm contador. Os Adicionais passam a mostrar o número de grupos.

## Testes

- `ff-kit.test.ts`: o `FfTable` monta a tabela com cabeçalho, a célula `ff-table__num` mantém a classe, e as células levam o `data-label`.

## Testes que mudam

- `pizza-catalog.test.ts`, `flavor-list.test.ts`, `price-matrix.test.ts` e `option-groups.test.ts`: nenhuma asserção muda.
- O `aparencia.spec.ts` passa por Cardápio › Produtos e clica no botão `/^Pudim/` da lista de produtos. A lista de Produtos não muda, então ele tem que passar.
- Qualquer teste que precise mudar de **asserção**: pare e relate.

## Capturas (obrigatório)

Como na `admin/layout-base` (o dev do usuário no ar, o admin do worktree em `90xx`, o login pela 9000). A 1440 e a 390 px:

1. Tamanhos com pelo menos um inativo.
2. Sabores em "Todas", com um sabor com foto, um sem foto, um esgotado e um desativado.
3. Bordas e adicionais, Produtos › Produtos, Categorias e Adicionais, com o botão no cabeçalho.
4. Tamanhos vazio, se der sem mexer no seed. Se não der, diga.

Olhe as imagens e corrija o que estiver quebrado. Liste os caminhos absolutos no relatório. Desfaça o que mudou no banco e pare os servidores que você subiu.

## Antes do commit

- `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` na raiz.
- `npm run e2e` precisa das portas livres. Se o dev do usuário estiver no ar, não rode e diga no relatório.
- `git status --short --ignored`: nada que o teste precise pode ficar fora do commit.
- Não faça push.

## Critérios desta tarefa

Critérios 4, 6, 7 e 8 da spec. A 1440 px, a linha de Tamanhos tem entre 44 e 52 px de altura (meça no script e ponha no relatório).
