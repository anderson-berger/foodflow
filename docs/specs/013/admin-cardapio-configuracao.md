# `admin/cardapio-configuracao`: Configuração do cardápio (Categorias, Tamanhos, Faixas e Ingredientes)

> Spec [013](../013-cardapio-unificado.md): seções 4.1, 4.2, 4.4 e 8, e as decisões 158, 160, 161, 165, 169 e 171. Critério: C11 (esta tela).
> Depende de: `cardapio/api-admin-opcoes` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-cardapio-configuracao` · Commit: `feat(admin): configuração do cardápio novo (admin/cardapio-configuracao)`
> Escrita junto com a `cardapio/api-admin-opcoes`.

## Objetivo

A tela `/cardapio/configuracao` do admin, lendo e gravando o cardápio novo (`/staff/menu`).

Esta tarefa entrega quatro abas: **Categorias**, **Tamanhos**, **Faixas** e **Ingredientes**. A aba **Adicionais** é da tarefa 7b (`admin/cardapio-adicionais`). Deixe o lugar dela pronto na lista de abas, mas sem a aba.

As telas antigas (Pizzas e Produtos) não mudam. O menu lateral ganha só o item "Configuração".

## Moldes

- `apps/admin/src/modules/pizza-catalog/`:
  - a página com abas: `PizzaCatalogPage.vue`, `tabs.ts`;
  - o estado: `usePizzaCatalog.ts`;
  - as tabelas: `SizesTab.vue`, `TiersTab.vue`, `RulesTab.vue`;
  - os auxiliares: `money.ts`, `price-matrix.ts`, `size-form.ts`.
- `apps/admin/src/modules/product-catalog/`: `CategoriesTab.vue` e `reorder.ts` (ordenar com setas).
- As regras de layout das decisões 158 e 161 e os componentes de `components/ui/` (`FfCard`, `FfTable`, `FfTabs`, `FfButton`, `FfField`, `FfSwitchRow`, `FfNotice`).

O `pizza-catalog` e o `product-catalog` serão apagados na tarefa 11, então o módulo novo **não importa nada deles**. Copie para o módulo novo o que precisar, com um comentário de origem, e adapte aos tipos do `menu`.

## Módulo e rota

- Módulo novo: `apps/admin/src/modules/menu/`.
- Rota `configuracao`, filha de `cardapio` em `modules/catalog/routes.ts`, com `meta: { permission: 'catalog.read' }`. A rota `/cardapio` continua levando a Pizzas.
- Menu lateral (`layouts/menu.ts`): adicione "Configuração" como último filho de Cardápio, com o ícone `tune` e a permissão `catalog.read`. A reorganização do menu é da tarefa 8.
- Página `ConfigPage.vue`:
  - cabeçalho com `eyebrow="Cardápio"` e o título "Configuração";
  - abas em `?aba=`, na ordem `categorias`, `tamanhos`, `faixas`, `ingredientes`, e `categorias` quando o valor falta ou é desconhecido;
  - um contador em cada aba (158);
  - controle segmentado, como em Pizzas.
- Estado `useMenuConfig.ts`, no molde do `usePizzaCatalog`:
  - carrega `api.getStaffMenu()`;
  - um `save(call)` único, que recarrega depois de gravar;
  - no `version_conflict`, recarrega e mostra o aviso;
  - `canManage` vem de `catalog.manage`.
  - **`prices_incomplete`:** o `details` traz `sizeId` quando falta preço na faixa ou na opção que se grava, e `tierId`, `productId` ou `itemId` quando se ativa um tamanho. Troque os ids pelos nomes do `StaffMenu` (`tiers`, `products` e os `items` dos `optionGroups`). Monte a mensagem como em `missingPricesMessage`.
  - Os outros erros usam `errorMessage`.

## Abas

**Categorias** (4.2), um cartão com "Nova categoria" no cabeçalho:
- tabela com nome, grade ("Pizza" ou "—"), quantos produtos tem (do `StaffMenu.products`), ativa (toggle sem rótulo) e editar;
- ordem com as setas, pelo `reorderMenuCategories`;
- **diálogo** com nome (até 40) e grade (seleção com as grades e "Sem tamanhos"):
  - com produto na categoria, a grade fica desabilitada, com a explicação "A grade só muda enquanto a categoria não tem produtos";
  - a API também recusa com `category_has_products`;
- não há "Excluir": a API não apaga categoria, só desativa.

**Tamanhos** (4.1). As grades são a parte de "Tamanhos" (169). A aba tem "Nova grade" no cabeçalho e um cartão por grade, na ordem dela:
- **Cabeçalho do cartão:**
  - o nome da grade e um resumo das regras, por exemplo "Divide em até 3 sabores · cobra o maior";
  - "Regras" abre o diálogo da grade;
  - "Novo tamanho".
- **Tabela de tamanhos:**
  - colunas: nome, diâmetro (cm), fatias, máximo de partes, ativo (toggle) e editar;
  - os números alinhados à direita;
  - ordem com as setas (`reorderMenuSizes`).
  - O tamanho nasce inativo. Ativar sem preço completo mostra a lista do `prices_incomplete`.
- **Diálogo do tamanho:** nome, diâmetro e fatias opcionais, e máximo de partes de 1 a 4. Com 1, o texto de ajuda diz "Sem divisão neste tamanho".
- **Diálogo da grade:**
  - nome;
  - nome da parte, no singular e no plural ("sabor", "sabores");
  - regra da divisão: "Cobra o maior" (`highest`) ou "Cobra a média" (`average`);
  - cobrança da opção por parte: "Preço inteiro" (`full`) ou "Proporcional" (`proportional`);
  - "Misturar categorias".
  - Reaproveite os textos de ajuda do `RulesTab.vue`.
- Ordem das grades com as setas, só quando houver mais de uma (`reorderMenuGrids`).
- Sem grade, um estado vazio com "Nova grade".

**Faixas** (4.1), um cartão por grade com "Nova faixa" no cabeçalho do cartão:
- tabela com o nome e uma coluna de preço por tamanho da grade. Os inativos aparecem em cinza, com o preço que já têm;
- ordem com as setas (`reorderMenuTiers`);
- diálogo com nome e um campo de preço por tamanho, inativos inclusive;
- a API pede todos os ativos e mostra o `prices_incomplete`.
- Grade sem tamanho: o cartão diz "Crie os tamanhos antes das faixas", com o link para a aba Tamanhos.
- A faixa é opcional (166). O texto do topo da aba diz que o produto pode ter preço próprio.

**Ingredientes** (4.4), um cartão com "Novo ingrediente" no cabeçalho:
- lista por nome, com busca e com editar e excluir em cada linha;
- **excluir** pede confirmação. Se algum produto usa o ingrediente, a confirmação mostra quantos (`StaffMenu.products[].ingredientIds`) e diz que ele sai desses produtos;
- nome repetido: a mensagem do código que a API devolve.

**Leitura sem `catalog.manage`:** as abas mostram tudo, sem botões de criar, editar, ordenar ou excluir, e com os toggles desabilitados.

## Fora do escopo

- A aba Adicionais e a escolha dos adicionais de uma categoria (7b).
- A lista de produtos, o formulário, o cardápio vazio com o modelo de pizzaria e o menu lateral novo (tarefa 8).
- Apagar categoria, grade, tamanho ou faixa: a API não tem essas rotas.
- Mudar a API, os contratos ou o `api-client`. Se faltar algo, pare e relate.

## Testes

- **Unitários (vitest)**, ao lado dos arquivos, no molde dos testes do `pizza-catalog`:
  - a mensagem do `prices_incomplete` com cada `path`, e o id desconhecido fica de fora;
  - `tabFrom`;
  - o resumo das regras da grade;
  - as funções de formulário (tamanho, faixa, grade) que validam e montam o input;
  - a contagem de produtos por categoria e de uso do ingrediente.
- **Rota e menu:** o teste do `layouts/menu.ts`, se houver, ganha o item. Faça um `grep` em `apps/admin/src/**/__tests__` pelos testes que contam itens do menu.
- **e2e:** nenhum teste novo. Antes do commit, faça um `grep` em `e2e/tests` pelos caminhos de navegação que passam pelo Cardápio: `aparencia.spec.ts` abre o grupo Cardápio. Rode o `npm run e2e`, se as portas 3000, 9000, 9002 e 9100 estiverem livres. Se não estiverem, diga na entrega que ele não rodou.

## Capturas (C11)

A tela só fica pronta com captura a **1440 px e a 390 px**, olhada. Uma por aba, mais o diálogo da grade e o do tamanho.

- O dev do usuário pode estar no ar nas portas 3000 e 9000: não mate nenhum processo.
  - Suba o admin do worktree em outra porta: `cd apps/admin && npx quasar dev -p 9050`.
  - Faça o login em `localhost:9000`, depois navegue para `localhost:9050`. O cookie vale para `localhost`.
- A API da porta 3000 precisa ter as rotas `/staff/menu`. Confira com `curl -s -o /dev/null -w '%{http_code}' localhost:3000/staff/menu`: `401` é o esperado. Se der `404`, pare e relate, porque o dev do usuário está com uma `main` antiga.
- Para ter o que mostrar, use o tenant de teste:
  - o modelo de pizzaria (`POST /staff/menu/starter/pizzeria`);
  - preços pelas próprias abas, ou pelo `context.request` com o header `origin: http://localhost:9000`.
- Guarde as capturas no scratchpad e cite os caminhos na entrega.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

## Entrega

- Um commit, sem push.
- Na entrega:
  - os arquivos criados;
  - o que foi copiado de cada molde;
  - as capturas;
  - se o e2e rodou;
  - toda decisão que esta tarefa não fixava.
