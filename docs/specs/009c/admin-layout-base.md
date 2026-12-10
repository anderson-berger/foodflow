# `admin/layout-base` — Coluna à esquerda, borda única e um estilo por nível

> Spec [009c](../009c-admin-layout.md): Como funciona (Coluna, Navegação, Menu lateral); critérios 1, 2, 3, 5, 7 e 8; decisão 158 · Depende de: — · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-layout-base` · Commit: `feat(admin): coluna à esquerda e um estilo por nível de navegação (admin/layout-base)`
> Escrita contra a `main` em `54b7e86`.

## Objetivo

1. Toda tela do admin numa coluna à esquerda, com largura máxima de 1280 px.
2. No Cardápio, o título, as abas, as sub-abas e o cartão começam no mesmo x.
3. O `FfTabs` com três variantes, uma por nível: `underline`, `segmented` e `pill`.
4. Os filhos de "Loja" no menu lateral alinhados com o texto do pai.

**Fora desta tarefa:** tabelas, a posição dos botões de criar e os contadores. Tudo isso fica na `admin/cardapio-tabela`.

## Arquivos

```
apps/admin/src/components/PageShell.vue                          coluna à esquerda, 1280 px, padding 32/16
apps/admin/src/modules/catalog/pages/CatalogPage.vue             moldura com a mesma coluna do PageShell
apps/admin/src/components/ui/FfTabs.vue                          prop variant: 'underline' | 'segmented' | 'pill'
apps/admin/src/modules/pizza-catalog/pages/PizzaCatalogPage.vue  sub-abas segmented
apps/admin/src/modules/product-catalog/pages/ProductCatalogPage.vue  sub-abas segmented
apps/admin/src/modules/orders/pages/OrdersPage.vue               abas underline
apps/admin/src/modules/pizza-catalog/tabs/FlavorsTab.vue         filtro continua pill (explícito)
apps/admin/src/layouts/MainLayout.vue                            recuo dos filhos do grupo
apps/admin/src/__tests__/ff-kit.test.ts                          + variantes do FfTabs
```

## Passos

### 1. Coluna

`PageShell`: padding de 32 px (16 px abaixo de 600 px) e `max-width: 1280px`, **sem** `margin: 0 auto`. O `narrow` fica com 800 px, também à esquerda. O `full` não muda.

`CatalogPage`: a moldura (título e abas) usa a mesma coluna. Hoje ela põe o padding dentro da largura máxima, e o `PageShell` da aba põe fora. Daí vem a diferença de 40 px. O melhor é a regra da coluna morar num lugar só. Por exemplo, uma classe ou variável de CSS do kit que o `PageShell` e a moldura usam, ou o `PageShell` com uma prop que tira o padding de cima quando está dentro da moldura. Escolha um jeito e diga no relatório. Entre a moldura e as sub-abas, o respiro vertical fica parecido com o de hoje.

### 2. `FfTabs`

Prop nova `variant`. O padrão é `pill`, para não mudar quem não passa a prop.

- `underline`: texto 15 px, sem fundo. A ativa tem a cor `--ff-primary` e um sublinhado de 2 px. Uma linha de 1 px na cor da borda corre embaixo do grupo. Altura de toque de 44 px.
- `segmented`: um trilho de fundo neutro (`--ff-bg` ou `--ff-divider`, o que contrastar melhor com o cartão) com raio de pílula. A ativa é um botão branco com sombra leve. Fonte 14 px, altura de 36 px. O contador continua no selo.
- `pill`: o visual de hoje.

O resto não muda: `role="tablist"`, as setas e o `aria-selected` sem `to`, e o `RouterLink` com `aria-current` com `to`. O `aparencia.spec.ts` clica em `link` "Produtos" (`exact`), então as abas por rota continuam links.

Quem usa cada variante:

| Onde | Variante |
|---|---|
| `CatalogPage` (Pizzas · Produtos · Disponibilidade hoje) | `underline` |
| `OrdersPage` (colunas do painel) | `underline` |
| `PizzaCatalogPage` e `ProductCatalogPage` (sub-abas) | `segmented` |
| `FlavorsTab` (filtro por categoria) | `pill` |

### 3. Menu lateral

No `MainLayout`, os filhos de um grupo (`q-expansion-item`) começam com o texto alinhado ao texto do pai, depois do ícone. Hoje o `:content-inset-level="0.5"` deixa os filhos à esquerda. Ajuste o nível ou o padding e meça na captura. O item ativo continua com o fundo suave.

## Testes

- `ff-kit.test.ts`: com `variant="segmented"` e com `variant="underline"`, a classe da variante está no grupo, e a seta para a direita ainda muda a aba. Sem `variant`, a classe é `pill`.

## Testes que mudam

- Os testes do `FfTabs` em `ff-kit.test.ts` ganham casos novos. Nenhuma asserção que já existe muda.
- O `aparencia.spec.ts` passa pelo Cardápio (link "Cardápio" no menu e link "Produtos" na aba). Ele tem que passar sem mudar.
- Qualquer teste que precise mudar de **asserção**: pare e relate.

## Capturas (obrigatório)

Como na 009b (veja `docs/specs/009b/admin-kit-entrega.md`): o dev do usuário segura as portas 3000, 9000 e 9002, e você **não mata o processo**. Suba o admin do worktree em `90xx`, faça o login em `localhost:9000` com `dono@forno-alto.test` e navegue para `90xx`. O script Playwright fica no scratchpad.

A 1440 e a 390 px:

1. Cardápio › Pizzas › Tamanhos; Cardápio › Produtos; Cardápio › Disponibilidade hoje.
2. Sabores com o filtro à vista.
3. Início, Pedidos, Promoções, Loja › Dados, Loja › Aparência (`narrow`) e Loja › Unidades.
4. O menu lateral com "Loja" aberto e um filho ativo.

A 1920 px: Cardápio › Pizzas › Tamanhos e Promoções.

Olhe as imagens. Na de Tamanhos a 1440 px, meça o x do título, das abas, das sub-abas e do cartão (`boundingBox` no script) e ponha os quatro números no relatório. Eles precisam ser iguais. Liste os caminhos absolutos das imagens no relatório. Pare os servidores que você subiu.

## Antes do commit

- `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` na raiz.
- `npm run e2e` precisa das portas livres. Se o dev do usuário estiver no ar, não rode e diga no relatório: o e2e fica para a revisão, com o dev parado.
- `git status --short --ignored`: nada que o teste precise pode ficar fora do commit.
- Não faça push.

## Critérios desta tarefa

Critérios 1, 2, 3, 5, 7 e 8 da spec. Nenhuma tela passa a ter rolagem lateral a 390 px.
