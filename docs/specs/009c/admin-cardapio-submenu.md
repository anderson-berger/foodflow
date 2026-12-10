# `admin/cardapio-submenu` — Pizzas, Produtos e Disponibilidade no menu lateral

> Spec [009c](../009c-admin-layout.md): seção "Cardápio no menu"; critérios 3, 7, 8 e 9; decisão 160 · Depende de: `admin/cardapio-tabela` e `fix/admin-cardapio-mobile` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-cardapio-submenu` · Commit: `feat(admin): cardápio como grupo do menu lateral (admin/cardapio-submenu)`
> Escrita contra a `fix/admin-cardapio-mobile` em `4ce9e56`.

## Objetivo

1. No menu lateral, Cardápio vira um grupo com três filhos: Pizzas, Produtos e Disponibilidade hoje.
2. A moldura do Cardápio (título e abas sublinhadas) sai. Cada uma das três telas tem o próprio cabeçalho.
3. As rotas não mudam: `/cardapio/pizzas`, `/cardapio/produtos` e `/cardapio/disponibilidade`. `/cardapio` continua levando a Pizzas.

**Fora desta tarefa:** as sub-abas, as tabelas e os diálogos. O atalho do Início continua apontando para `/cardapio`, e o redirecionamento leva a Pizzas.

## Arquivos

```
apps/admin/src/layouts/menu.ts                                       Cardápio com children e prefix '/cardapio'
apps/admin/src/layouts/MainLayout.vue                                viewKey sem a moldura (veja o passo 3)
apps/admin/src/modules/catalog/routes.ts                             rota pai sem componente, só redirect e filhas
apps/admin/src/modules/catalog/pages/CatalogPage.vue                 apagar
apps/admin/src/modules/pizza-catalog/pages/PizzaCatalogPage.vue      PageHeader próprio
apps/admin/src/modules/product-catalog/pages/ProductCatalogPage.vue  PageHeader próprio
apps/admin/src/modules/catalog-availability/pages/AvailabilityPage.vue  PageHeader próprio
apps/admin/src/components/PageShell.vue                              tirar a prop `framed`, se ficar sem uso
apps/admin/src/__tests__/menu.test.ts                                + teste do grupo Cardápio
e2e/tests/aparencia.spec.ts                                          o passo que abre Cardápio › Produtos
```

## Passos

### 1. Menu

No `menu.ts`, Cardápio passa a ter `prefix: '/cardapio'` e estes filhos, todos com `permission: 'catalog.read'`:

| Rótulo | Ícone | Rota |
|---|---|---|
| Pizzas | `local_pizza` | `/cardapio/pizzas` |
| Produtos | `lunch_dining` | `/cardapio/produtos` |
| Disponibilidade hoje | `event_available` | `/cardapio/disponibilidade` |

O ícone do grupo continua `local_pizza`. A ordem dos grupos não muda. Confira na captura que "Disponibilidade hoje" cabe numa linha no menu. Se não couber, pare e relate; não troque o rótulo por conta própria.

### 2. Cabeçalhos

Cada tela usa `PageHeader` com `eyebrow="Cardápio"`, como as telas de Loja:

| Tela | Título | Descrição |
|---|---|---|
| Pizzas | Pizzas | Mudanças aparecem na loja na hora. |
| Produtos | Produtos | Mudanças aparecem na loja na hora. |
| Disponibilidade hoje | Disponibilidade hoje | Esgote um item só por hoje. Amanhã ele volta sozinho. |

Na Disponibilidade, se a tela já tiver um texto que diga isso, use o texto que já existe e diga no relatório.

O cabeçalho fica acima dos avisos e das sub-abas. As telas voltam a usar o `PageShell` normal, sem `framed`. Se a prop `framed` ficar sem uso, tire-a do `PageShell`.

### 3. Rotas e layout

- `catalog/routes.ts`: a rota `cardapio` fica sem `component`, só com o `redirect: '/cardapio/pizzas'` e as filhas. O Vue Router 4 aceita isso. Apague o `CatalogPage.vue`.
- `MainLayout.vue`: hoje o `viewKey` usa o caminho do pai quando a rota tem pai com filhos, para a moldura não ser recriada. Sem a moldura, cada tela do Cardápio é uma página própria. Confira que trocar de Pizzas para Produtos recria a tela e que a troca de sub-aba (`?aba=`) **não** recria. Se o `viewKey` continuar certo como está, não mexa e diga no relatório.

### 4. Testes

- `menu.test.ts`: um caso novo, no modelo do de Loja: Cardápio tem `prefix` `/cardapio` e os filhos na ordem da tabela. O caso "o dono vê os cinco grupos, na ordem" não muda.
- `aparencia.spec.ts`, passo "envia a foto do Pudim em Produtos": hoje ele clica no **link** "Cardápio" e depois no link "Produtos". Agora "Cardápio" abre o grupo. Troque só o primeiro clique: abrir o grupo Cardápio (o cabeçalho do `q-expansion-item`) e clicar no link "Produtos" do menu. O resto do passo não muda.

## Testes que mudam

- `menu.test.ts`: ganha um caso. Nenhuma asserção que já existe muda.
- `aparencia.spec.ts`: só o clique que abre Cardápio › Produtos, como no passo 4.
- `grep` feito em `e2e/tests` e `apps/admin/src/__tests__` por "Cardápio", `cardapio` e `CatalogPage`. Fora desses, só o `setup-steps.test.ts` e o `home-view.test.ts` citam o Cardápio, e eles não dependem do menu. Nenhum dos dois muda.
- Qualquer outro teste que precise mudar de **asserção**: pare e relate.

## Capturas (obrigatório)

Como na `admin/cardapio-tabela`. Se o dev do usuário estiver no ar, suba o admin do worktree em `90xx` e faça o login pela 9000. Não mate processo que você não subiu. A 1440 e a 390 px (no celular, uma com a gaveta do menu aberta):

1. Pizzas › Tamanhos, com o menu mostrando Cardápio aberto e Pizzas ativo.
2. Produtos › Produtos.
3. Disponibilidade hoje.
4. Loja › Dados, para ver os dois grupos no menu.

Olhe as imagens. Confira no script que nenhuma tela tem rolagem lateral a 390 px. Liste os caminhos absolutos no relatório. Pare os servidores que você subiu.

## Antes do commit

- `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` na raiz.
- `npm run e2e`: só com as portas livres. Outra sessão pode estar rodando o e2e dela. Se as portas estiverem ocupadas, não rode e diga no relatório.
- `git status --short --ignored`.
- Não faça push.

## Critérios desta tarefa

Critérios 3, 7, 8 e 9 da spec. A 390 px, o título de cada tela aparece logo abaixo da barra do topo, sem a moldura antiga.
