# `admin/esgotado-na-lista`: o esgotado em Produtos e na Configuração

> Spec [016](../016-esgotado-na-lista.md): todas as seções. Decisões 183 e 191. Critérios 1 a 8.
> Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/016-esgotado-na-lista` · Commit: `feat(admin): esgotado na lista de Produtos e na Configuração (admin/esgotado-na-lista)`
> Escrita contra a `main` em `2ca30e6`; revisada em `c375705` (depois das regras visuais, PR #199). O 189 e o 190 já estão usados: a decisão nova é a 191.

## Objetivo

Tirar a tela Disponibilidade hoje e pôr o esgotado onde o item é listado: produto e variação em Produtos, opção em Configuração › Adicionais, e o modo do esgotado numa aba nova da Configuração. Só o admin muda. API, banco, contratos e loja ficam como estão. Se algo pedir mudança fora de `apps/admin`, `e2e` e `docs`, pare e relate.

## Arquivos

```
apps/admin/src/modules/menu/availability.ts                 novo: availabilityLabel e as regras do esgotado (vindas do catalog-availability)
apps/admin/src/modules/menu/pages/ProductsPage.vue          coluna Esgotado, linhas de variação, etiqueta
apps/admin/src/modules/menu/product-list.ts                 as linhas de variação, se a regra for pura (ver abaixo)
apps/admin/src/modules/menu/tabs/OptionsTab.vue             coluna Esgotado
apps/admin/src/modules/menu/tabs/SoldOutTab.vue             novo: a aba Esgotado (o modo)
apps/admin/src/modules/menu/tabs.ts                         + aba 'esgotado', a última
apps/admin/src/modules/menu/pages/ConfigPage.vue            + painel da aba, sem contador
apps/admin/src/modules/menu/useMenuConfig.ts                + toggleSoldOut, que passa pelo save
apps/admin/src/modules/menu/routes.ts                       + redirect de disponibilidade
apps/admin/src/modules/catalog/routes.ts                    sem o availabilityRoutes
apps/admin/src/modules/catalog-availability/                sai a pasta inteira
apps/admin/src/layouts/menu.ts                              sem o item Disponibilidade hoje
apps/admin/src/__tests__/availability.test.ts               sai (os testes que ficam valendo mudam de arquivo, abaixo)
apps/admin/src/__tests__/menu-availability.test.ts          novo
e2e/tests/disponibilidade.spec.ts                           caminho novo
docs/domains/cardapio.md, docs/guides/demo-montador.md      a tela nova
docs/specs/013-cardapio-unificado.md                        uma nota na seção 8: "Disponibilidade hoje saiu (decisão 183, spec 016)"
docs/decisoes.md                                            + decisão 191
docs/ROADMAP.md                                             + a 016
```

O redirect: em `menu/routes.ts`, `{ path: 'disponibilidade', redirect: '/cardapio/produtos' }`.

## O que se move e o que sai

Do `catalog-availability/availability.ts`:
- `availabilityLabel` vai para `menu/availability.ts`, igual, com o fuso fixo (fora do escopo, spec 016). O teste M4 e o M5 vão junto para o `menu-availability.test.ts`.
- `availabilityRows`, `filterRows` e `groupBySection` saem, com os testes M6, M15, M16, M17 e os dois sem número. A regra que eles tinham continua valendo e ganha teste novo (abaixo): variação só com mais de uma ativa; opção de combo sem esgotado próprio; item inativo sem interruptor.

Do `useAvailability.ts`:
- `toggle` vira `toggleSoldOut(target, id, soldOut)` no `useMenuConfig`, pelo `save` dele (recarrega o cardápio e trata o `version_conflict` como hoje).
- `setMode` e o `getCatalogSettings` vão para a `SoldOutTab.vue`, que carrega o modo ao abrir. O `put` manda o `version` lido, como hoje.
- O M18, o M19, o "setMode manda o version" e o "409" passam para o `menu-availability.test.ts`, com os nomes novos.

## Produtos

- **Coluna Esgotado** entre Destaque e Ativo, com `q-toggle` (`aria-label`: "<nome>: esgotado"). Habilitado com `catalog.toggle_availability`, mesmo sem `catalog.manage`. Desabilitado durante o `saving`.
- **Produto inativo** (ou de categoria inativa): a célula fica vazia.
- **Linhas de variação:** com mais de uma variação **ativa**, uma linha por variação logo abaixo do produto, na ordem dela. A linha tem o nome da variação recuado (sem foto), o preço da variação e o interruptor de esgotado; Destaque, Ativo e editar ficam vazios. Ela não abre o produto ao clicar. Se precisar de uma função pura para montar as linhas, ponha no `product-list.ts`, com teste.
- **Etiqueta:** `FfTag` `tone="attention"`, "Esgotado · <availabilityLabel>", embaixo do nome do produto ou da variação, como era na tela antiga.
- **Busca:** acha o produto pelo nome, como hoje; as variações acompanham o produto.
- **Celular (até 599 px):** desde as regras visuais (PR #199), Produtos no celular não usa a tabela: é a lista `prow` (foto, nome, detalhe, a chave de ativo e o "⋯"). Não ponha uma segunda chave na linha do produto: ela ficaria igual à de ativo.
  - **Produto:** o "⋯" ganha o item "Marcar esgotado" ou "Desfazer esgotado", habilitado com `catalog.toggle_availability` (o atendente também usa). Produto inativo: o item não aparece. A etiqueta "Esgotado · …" fica na linha de detalhe, embaixo do nome.
  - **Variação:** com mais de uma variação ativa, uma sub-linha por variação logo abaixo do produto, recuada, sem foto: nome e preço da variação, a etiqueta quando esgotada, e à direita uma chave com o rótulo visível "Esgotado" (`aria-label` igual ao da tabela: "<produto> <variação>: esgotado", como no e2e). A sub-linha não abre o produto.
  - Siga as regras visuais da decisão 189: verde só na chave ligada; ícones e textos de ação em cinza. Confira nas capturas de 390 px.

## Configuração

- **Adicionais** (`OptionsTab.vue`): coluna Esgotado antes de Ativa, nas tabelas de cada grupo. Opção inativa ou de grupo inativo: célula vazia. Opção de combo (`variantId !== null`): o texto "Segue o produto", sem interruptor.
- **Aba Esgotado** (`SoldOutTab.vue`), a última, sem contador. Conteúdo: o cartão "Quando o esgotado volta" da tela antiga (`FfOptionCards` com os dois modos, a descrição "Vale para todo item que você esgotar daqui para frente."), e para quem não tem `catalog.manage`, a frase "Esgotado volta: …". Copie os textos do `AvailabilityPage.vue` antes de apagá-lo.

## Permissões

O atendente e a cozinha têm `catalog.read` e `catalog.toggle_availability` (`packages/contracts/src/authz.ts`). Hoje eles já veem Produtos e Configuração, só para leitura. Depois desta tarefa, mudam ali só o esgotado. Não mexa no `authz.ts`.

## Testes

### Testes que mudam

- `apps/admin/src/__tests__/availability.test.ts`: sai; os casos que continuam valendo vão para o `menu-availability.test.ts`, como dito acima.
- `apps/admin/src/__tests__/menu.test.ts`: a linha `['Disponibilidade hoje', '/cardapio/disponibilidade']` sai.
- `apps/admin/src/__tests__/menu-config.test.ts`: se ele confere a lista de abas, entra a 'esgotado'.
- `e2e/tests/disponibilidade.spec.ts`: o `toggle` e o caminho. O teste passa a abrir `/cardapio/produtos` e usar o interruptor "Coca-Cola 2 L: esgotado" (ou o nome exato que o `aria-label` der para a variação; ponha o nome do produto no rótulo da variação, como a tela antiga fazia: "Coca-Cola 2 L: esgotado"). O resto do teste, a loja e o `finally`, não muda.

Antes de começar, `grep -rn` em `apps/admin/src/__tests__` e `e2e/tests` por `Disponibilidade`, `disponibilidade`, `catalog-availability`, `useAvailability`, `availabilityRows` e pelo número de colunas das tabelas de Produtos e Adicionais (`columns`, `'Ativo'`, `'Ativa'`). Um teste que não está nesta lista e precisar mudar de asserção: pare e relate.

### Testes novos (`menu-availability.test.ts` e onde couber)

- Produtos: o interruptor do produto e o da variação chamam `setAvailability` com o alvo certo (`menu_product`, `menu_variant`) e recarregam.
- Variação única ou produto inativo: sem interruptor. Duas variações ativas: duas linhas.
- Adicionais: opção comum chama `menu_option`; opção de combo mostra "Segue o produto"; opção inativa sem interruptor.
- Atendente (`catalog.toggle_availability` sem `catalog.manage`): o esgotado habilitado, ativo e destaque desabilitados.
- Aba Esgotado: o dono troca o modo (manda o `version`); o atendente vê a frase, sem as opções.
- O redirect de `/cardapio/disponibilidade`.

### Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

E o `npm run e2e`, com as portas livres (confira com `ss -ltnp` e `readlink /proc/<pid>/cwd`; não mate processo de ninguém).

## Capturas

Playwright, 1440 e 390 px, logado como `dono@forno-alto.test`: Produtos com a Coca-Cola 2 L esgotada (as duas linhas de variação à vista), Configuração › Adicionais e a aba Esgotado. E Produtos logado como `atendente@forno-alto.test`. Olhe cada imagem antes de dar por pronta; desfaça o esgotado no fim.

## Docs

- `docs/decisoes.md`: a 191, com o texto da spec 016 (seção Decisões), status Aceita, data 12/12/2026.
- `docs/domains/cardapio.md`: o menu lateral, a tela de Produtos e a Configuração com o esgotado; tire a "Mudança prevista" e a descrição da Disponibilidade hoje.
- `docs/guides/demo-montador.md`: os passos do esgotado pelo caminho novo.
- `docs/specs/013-cardapio-unificado.md`, seção 8: a nota da saída.
- `docs/ROADMAP.md`: no parágrafo do Marco 2, a 016 em revisão (spec, PR único). A spec 016 passa de "aprovada" a "concluída" só depois do merge.

## Fora do escopo

O fuso da etiqueta, a API do esgotado e qualquer tela fora de Produtos e Configuração.

## Ao terminar

Relatório com: cada critério da spec 016, um a um, com o teste ou a captura que o prova; a lista dos testes que mudaram e por quê; as capturas (caminho e o que se viu); a saída da verificação e do e2e. Confira `git status --short --ignored`. Commit local, sem push.
