# `admin/produtos-v3` — Cardápio: Produtos e Disponibilidade hoje com o kit

> Spec [009b](../009b-admin-visual.md): seções Como funciona, Tema e Kit; critérios 3, 5 e 6; decisão 145 · Depende de: `admin/pizzas-v3` (usa `FfTabs` e `FfListRow`) · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-produtos-v3` · Commit: `feat(admin): produtos e disponibilidade com o kit v3 (admin/produtos-v3)`
> Escrita contra a `main` em `25b499c`; rode depois do merge da `admin/pizzas-v3`.

## Objetivo

1. As três abas de Produtos (`product-catalog/tabs.ts`: Categorias, Produtos, Adicionais) e o diálogo do produto com o kit; produtos numa lista com foto.
2. A aba "Disponibilidade hoje" com o kit: cada item é uma linha com a chave de esgotar.

Referência visual: a maquete (link na spec), quadros `SaboresV2` (a lista com foto) e `Cardapio`, no estilo da página "Design system (v3)", e a aba Sabores já pronta na `admin/pizzas-v3`. Use a maquete como desenho, não copie o HTML dela.

## Arquivos

```
apps/admin/src/modules/product-catalog/pages/ProductCatalogPage.vue  sub-abas com FfTabs e contadores
apps/admin/src/modules/product-catalog/tabs/CategoriesTab.vue
apps/admin/src/modules/product-catalog/tabs/ProductsTab.vue          lista com foto, agrupada por categoria
apps/admin/src/modules/product-catalog/tabs/AddonsTab.vue
apps/admin/src/modules/product-catalog/components/ProductDialog.vue  diálogo com o kit
apps/admin/src/modules/product-catalog/product-list.ts               novo: grupos por categoria, estado do produto, faixa de preço
apps/admin/src/modules/catalog-availability/pages/AvailabilityPage.vue
apps/admin/src/__tests__/product-list.test.ts                        novo
```

Se o `depcruise` reclamar do lugar de algum arquivo, ajuste e diga no relatório. Não crie regra nova.

## Passos

### 1. Produtos

- Sub-abas com o `FfTabs`, na ordem e com os rótulos do `tabs.ts` (a aba continua em `?aba=`), com o contador de produtos e de categorias.
- **Produtos**: um `FfCard` `flush` por categoria (título = nome da categoria), com "Novo produto" (`primary`) no cabeçalho da tela. Cada produto é um `FfListRow`: foto, nome, descrição curta, preço ("R$ 8,00" com uma variação; "R$ 8,00 a R$ 14,00" com várias) e o estado em `FfTag` ("À venda", "Esgotado hoje", "Desativado"), com o que o contrato de staff já traz. Subir e descer continuam como hoje (botões só ícone, com `aria-label`).
- **Categorias** e **Adicionais**: listas com `FfListRow` sem foto, diálogos com o kit. Mesmo comportamento de hoje.
- **`ProductDialog`**: título h2; os blocos de hoje (dados, foto, variações, adicionais) viram seções com subtítulo (17 px), campos `FfField`, chaves `FfSwitchRow`, botões `FfButton`. No celular, o diálogo ocupa a tela inteira (`maximized` abaixo de 600 px) com os botões presos embaixo.
- O título "Foto" do `ImageSlot` sai como h2 grande dentro do diálogo. Faça como a `FlavorsTab` (`admin/pizzas-v3`): um wrapper com `:deep(h2)` em 17 px/700 DM Sans, sem mudar o `ImageSlot` (a Aparência também usa).
- Escolha única em cartões dentro do diálogo leva rótulo visível: `FfOptionCards` com `show-label`.
- A regra dos grupos, do estado e do preço fica em `product-list.ts`. As regras de formulário (`product-form.ts`, `variant-form.ts`, `group-form.ts`, `reorder.ts`) não mudam.

### 2. Disponibilidade hoje

- O modo de esgotar (`soldOutMode`) num `FfCard` próprio, com `FfOptionCards` se as opções couberem em cartões (título e uma linha de ajuda cada), ou `FfField` com `q-select` se não. A ação continua imediata, como hoje.
- Os itens: um `FfCard` `flush` por grupo (Sabores; cada categoria de produto), cada item um `FfSwitchRow` (ou `FfListRow` com a chave no slot `actions`) com o nome e o estado. A chave continua salvando na hora, como hoje.
- Erro de conflito: o `CONFLICT_MESSAGE` de hoje, num `FfNotice` `attention`.

## Testes

- `product-list.test.ts`: grupos na ordem das categorias; produto sem categoria visível não some (siga a regra de hoje); preço com uma e com várias variações; estados.

## Testes que mudam

- `product-catalog.test.ts`, `availability.test.ts`: nenhuma asserção muda.
- Nenhum e2e passa por estas telas do admin hoje (`grep` feito em `e2e/tests`).
- Qualquer teste que precise mudar de **asserção**: pare e relate.

## Capturas (obrigatório)

Como na `admin/kit-entrega` (portas livres; ocupadas, **não mate o processo**, pule e diga; login `dono@forno-alto.test`; script Playwright no scratchpad). A 1440 px e a 390 px:

1. Produtos, com pelo menos uma categoria com produto com foto e sem foto.
2. O diálogo de editar produto (no celular, ocupando a tela).
3. Categorias; Adicionais.
4. Disponibilidade hoje, com um item esgotado.

Desfaça o que mudou no banco. Olhe as imagens, corrija o que estiver quebrado e liste os caminhos absolutos no relatório. Pare os servidores que você subiu.

## Antes do commit

- `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` na raiz.
- `git status --short --ignored`: nada que o teste precise pode ficar fora do commit.
- Não faça push.

## Critérios desta tarefa

Critérios 3, 5 e 6 da spec, para Produtos e Disponibilidade hoje. Cada aba cabe a 390 px sem rolagem lateral da página.
