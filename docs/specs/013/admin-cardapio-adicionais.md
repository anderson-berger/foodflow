# `admin/cardapio-adicionais`: a aba Adicionais da Configuração

> Spec [013](../013-cardapio-unificado.md): seções 4.5 e 8, e as decisões 158, 161, 171, 172 e 173. Critérios: C4 (admin) e C11 (esta aba).
> Depende de: `admin/cardapio-configuracao` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-cardapio-adicionais` · Commit: `feat(admin): adicionais do cardápio novo (admin/cardapio-adicionais)`
> Escrita junto com a `admin/cardapio-configuracao`. Pode correr junto com a `admin/cardapio-produtos` (tarefa 8).

## Objetivo

A aba **Adicionais** em `/cardapio/configuracao`, entre Faixas e Ingredientes, no lugar marcado em `modules/menu/tabs.ts`. Ela cobre:
- grupos de opções e opções, inclusive o combo;
- os adicionais de cada categoria, escolhidos no diálogo da categoria.

As ligações de grupo com produto ficam no formulário do produto (tarefa 8).

## Moldes

- `apps/admin/src/modules/menu/` (7a): `useMenuConfig`, `tier-form.ts` (preço por tamanho), `reorder.ts` e `money.ts`. Siga o padrão das abas e dos diálogos que já existem.
- `apps/admin/src/modules/pizza-catalog/tabs/OptionsTab.vue` e `option-groups.ts` (grupo com preço por tamanho), e `apps/admin/src/modules/product-catalog/tabs/AddonsTab.vue` e `group-form.ts` (grupo com preço único). **Copie, não importe**: os dois módulos saem na tarefa 11.

## A aba

O cartão do topo tem "Novo grupo" no cabeçalho. Abaixo, um cartão por grupo, na ordem dele, com as setas (`reorderMenuOptionGroups`).

**Cabeçalho do cartão:**
- o nome;
- o resumo: "Escolha até 1", "Escolha de 1 a 3" ou "Opcional, até 3";
- a grade ("Pizza") ou "Sem tamanhos";
- "Escolha por parte", quando ligada;
- onde aparece: as categorias e os produtos ligados, pelos `optionGroupIds` do `StaffMenu`, ou "Não aparece em nenhum lugar ainda";
- o toggle de ativo, "Editar" e "Nova opção".

**Tabela de opções:**
- **com grade:** nome e uma coluna de preço por tamanho, com os inativos em cinza, como em Faixas;
- **sem grade:** nome e preço. O combo mostra "Coca-Cola · Lata 350 ml" e "+ R$ 2,00", ou "Incluso" quando o acréscimo é zero;
- em todas: ativo (toggle), editar e as setas (`reorderMenuOptionItems`).

**Diálogo do grupo:**
- nome;
- mínimo e máximo;
- grade: as grades ou "Sem tamanhos". Desabilitada na edição, porque o contrato não troca a grade;
- "Escolha por parte", só com grade.

**Diálogo da opção:**
- **grupo com grade:** nome e um preço por tamanho, inativos inclusive, como no diálogo da faixa;
- **grupo sem grade:** a escolha "Adicional" ou "Produto (combo)":
  - **Adicional:** nome e preço;
  - **Combo:** um seletor de variação, agrupado por produto, só com produtos de categorias sem grade, mais o acréscimo (pode ser zero);
  - na edição do combo, a variação não muda: só o acréscimo e o ativo.

**Categoria:** o diálogo da aba Categorias ganha "Adicionais", uma seleção múltipla ordenada (a ordem da lista é a ordem da ligação).
- Só aparecem os grupos que a C4 aceita:
  - os de grade, quando a categoria tem a mesma grade;
  - os sem grade sempre, menos os que têm combo numa categoria com grade.
- Grava com `setMenuCategoryOptionGroups`, depois do `updateMenuCategory`.

**Erros, pela mensagem do código:**
- `option_group_grid_mismatch`;
- `combo_nesting_not_allowed`;
- `option_group_unsatisfiable`;
- `price_mode_invalid`;
- o `prices_incomplete` com a lista, que a 7a já monta.

Se a mensagem do `ERRORS` de algum código for técnica demais para o dono, ajuste o texto em `packages/contracts/src/errors.ts` e conte na entrega.

**Leitura sem `catalog.manage`:** como nas outras abas.

## Fora do escopo

- Ligar grupo a produto (tarefa 8).
- Apagar grupo ou opção: a API só desativa.
- Mudar a API, os contratos (fora o texto das mensagens) ou o `api-client`. Se faltar algo, pare e relate.

## Testes

- **Unitários (vitest)** em `apps/admin/src/__tests__/`:
  - o resumo do mínimo e do máximo;
  - "onde aparece";
  - o filtro de grupos da C4 por categoria;
  - as funções de formulário do grupo e da opção, nas três formas;
  - o rótulo do combo.
- **e2e:** nenhum novo. Antes do commit, faça um `grep` em `e2e/tests` pelo caminho de navegação. Rode o `npm run e2e` só com as portas 3000, 9000, 9002 e 9100 livres: veja o dono com `ss -ltnp` e `readlink /proc/<pid>/cwd`, não mate nada e espere, por até ~25 min.

## Capturas (C11)

A 1440 e a 390 px, olhadas:
- a aba com a Borda (com grade) e com um grupo de combo;
- o diálogo da opção nas três formas;
- o diálogo da categoria com os adicionais.

O tenant `forno-alto` do seed já tem a Borda e o Combo. Suba o dev do seu worktree só com as portas livres, e pare o dev, com os processos filhos, no fim. Guarde as capturas no scratchpad.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

## Entrega

- Um commit, sem push.
- Na entrega:
  - os arquivos;
  - o que foi copiado de cada molde;
  - as capturas;
  - se o e2e rodou;
  - toda decisão que esta tarefa não fixava.
