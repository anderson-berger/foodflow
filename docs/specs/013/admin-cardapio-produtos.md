# `admin/cardapio-produtos`: produtos do cardápio novo no admin

> Spec [013](../013-cardapio-unificado.md): seções 2, 4.3, 4.4, 4.5 e 8, e as decisões 160, 162, 166, 167, 168, 172, 174 e 178. Critérios: C6 (admin), C7, C8 e C11 (estas telas).
> Depende de: `admin/cardapio-configuracao` e `admin/cardapio-adicionais` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-cardapio-produtos` · Commit: `feat(admin): produtos do cardápio novo (admin/cardapio-produtos)`

## Objetivo

A tela **Produtos** do admin passa a ser o cardápio inteiro, lido e gravado pelo `/staff/menu`. Ela cobre:
- a lista por categoria;
- o formulário do produto numa página só;
- o cardápio vazio com o modelo de pizzaria;
- o menu lateral novo.

Depois desta tarefa, o dono monta o cardápio que a loja vende sem passar pelas telas antigas.

## Moldes

- `apps/admin/src/modules/menu/`, das tarefas 7a e 7b: `useMenuConfig`, os formulários, `money.ts` e o padrão de cartão, tabela e diálogo. A página nova entra neste módulo.
- `apps/admin/src/modules/product-catalog/` (lista e `ProductDialog.vue`) e `apps/admin/src/modules/pizza-catalog/` (`FlavorsTab.vue`, `flavor-form.ts`, a cor): **copie, não importe**. Os dois saem na tarefa 11.
- A foto: `apps/admin/src/images/` (`ImageSlot.vue` e `upload.ts`), com o `putMenuProductPhoto` e o `deleteMenuProductPhoto`.

## Menu lateral e rotas (seção 8)

- Cardápio tem três filhos, nesta ordem:
  - **Produtos** (`/cardapio/produtos`, ícone `restaurant_menu`);
  - **Disponibilidade hoje**;
  - **Configuração**.
- **Pizzas** sai do menu. A rota `/cardapio/pizzas` e o módulo antigo ficam até a tarefa 11, mas nenhum link do admin leva mais a eles.
- `/cardapio` passa a levar a `/cardapio/produtos`.
- A rota `produtos` passa a abrir a página nova. O `productCatalogRoutes` sai do `modules/catalog/routes.ts`.
- Rotas novas: `/cardapio/produtos/novo` e `/cardapio/produtos/:id`. A gravação exige `catalog.manage`. Sem essa permissão, a página abre só para leitura.
- O passo "Cardápio" do Início (`modules/home/setup-steps.ts`) passa a levar a `/cardapio/produtos`. Ele fica "feito" quando o `StaffMenu` tem um produto ativo, e "desconhecido" quando a leitura falha. Saem as leituras do catálogo antigo.

## Produtos (`/cardapio/produtos`)

- Cabeçalho com `eyebrow="Cardápio"`, título "Produtos", a busca pelo nome e "Novo produto".
- Um cartão por categoria, na ordem dela, com a tabela da 158:
  - colunas: foto (miniatura), nome, preço, destaque (estrela), ativo (toggle) e editar;
  - o preço é "R$ 45,00" ou "R$ 39,00 a R$ 59,00": a faixa ou o preço próprio por tamanho ativo, ou as variações ativas;
  - os produtos seguem a ordem da 4.3: destaques primeiro, depois o nome com `Intl.Collator('pt-BR')`. Não há setas;
  - a categoria inativa aparece com "Inativa" no cabeçalho do cartão;
  - a categoria sem produto mostra "Nenhum produto" e o link "Novo produto" com a categoria já escolhida.
- O toggle e a estrela gravam direto (`updateMenuProduct`), com a `version`.
- A busca filtra por nome, sem acento e sem caixa. Os cartões sem resultado somem.
- **Cardápio vazio** (sem categoria e sem grade), dois botões (seção 2, passo 1):
  - "Começar com o modelo de pizzaria" (`applyMenuPizzeriaStarter`): depois de aplicar, a tela recarrega e mostra um aviso para pôr os preços em Configuração › Faixas ou nos produtos;
  - "Novo produto".
  - Se o modelo responder `menu_not_empty`, a tela só recarrega.

## Formulário do produto (`/cardapio/produtos/novo` e `/cardapio/produtos/:id`)

Uma página só (`narrow`, decisão 161), com as seções abaixo e uma barra de salvar (`FfSaveBar`). Sair com mudança não salva pede confirmação (`LeaveDialog`).

1. **Dados:**
   - nome (até 60) e descrição (até 300);
   - categoria, com "Nova categoria", que abre o diálogo da 7a e já seleciona a nova;
   - destaque;
   - cor: só quando a grade da categoria divide em algum tamanho (`maxParts > 1`), com a paleta do `pizza-catalog`;
   - "Sugerir pelos ingredientes": preenche a descrição com os ingredientes escolhidos, em frase ("Mussarela, calabresa e cebola."). Só preenche se a descrição estiver vazia, ou se o dono confirmar a troca.
2. **Ingredientes** (C7): seleção múltipla com busca, na ordem escolhida.
   - Digitar um nome que não existe e dar Enter cria o ingrediente (`createMenuIngredient`) e já o seleciona, sem sair da tela.
   - Nome repetido seleciona o que já existe.
   - Grava com `setMenuProductIngredients`.
3. **Foto:** o `ImageSlot`. Num produto novo, a foto só fica disponível depois de salvar, e o slot diz isso.
4. **Preço** (4.3):
   - **Categoria com grade:** escolha "Faixa" ou "Preço próprio".
     - Faixa: seleção com as faixas da grade, mostrando os preços.
     - Preço próprio: uma linha por tamanho, com os inativos em cinza.
     - O `prices_incomplete` mostra a lista.
   - **Categoria sem grade:** a lista de variações, de 1 a 10, com rótulo, preço, ativo e as setas. Num produto novo, uma linha já vem aberta.
     - O rótulo é obrigatório na API (1 a 40). A linha que já vem aberta traz o rótulo "Único". A loja já esconde o rótulo quando só há uma variação ativa.
     - As variações gravam com `createMenuVariant`, `updateMenuVariant` e `reorderMenuVariants`.
   - **Trocar a categoria:**
     - só vale entre categorias da mesma grade, ou entre categorias sem grade;
     - num produto que já existe, o seletor mostra só essas categorias;
     - num produto novo, trocar entre "com grade" e "sem grade" limpa a seção de preço.
5. **Adicionais** (4.5):
   - os grupos herdados da categoria aparecem só para leitura, com o link para Configuração › Adicionais;
   - os grupos ligados ao produto são uma seleção múltipla ordenada, filtrada pela C4 como no diálogo da categoria da 7b;
   - gravam com `setMenuProductOptionGroups`.

**Gravação:**
- **Produto novo:** `createMenuProduct`, depois os ingredientes, as ligações e as variações extras.
- **Produto que já existe:** só as chamadas do que mudou.
- **Falha no meio:** recarregue o produto e mostre o erro. O que já foi gravado fica.
- Os erros usam a mensagem do código. `version_conflict` recarrega e avisa, como na 7a.
- Não há "Excluir" (decisão 178): o produto se desativa.

## e2e

- `produtos.spec.ts` e qualquer spec que passe pelo admin de produtos ou de pizzas passam a usar as telas novas. Faça um `grep` em `e2e/tests` por `cardapio/pizzas`, `cardapio/produtos`, "Pizzas", "Novo sabor" e "Novo produto".
- `aparencia.spec.ts`: a 9b tirou a conferência da foto do Pudim na loja, porque o admin ainda gravava no catálogo antigo. Devolva a conferência: a foto é posta pelo formulário novo e aparece na loja.
- Um teste novo cobre o C7 no admin: no formulário de um produto, criar o ingrediente "Alho poró" pelo campo, salvar e conferir que ele ficou no produto.
- Rode o `npm run e2e` só com as portas 3000, 9000, 9002 e 9100 livres. Veja o dono de cada porta com `ss -ltnp` e `readlink /proc/<pid>/cwd`. Não mate nada: espere, por até ~25 min.

## Fora do escopo

- Apagar as telas e os módulos antigos (tarefa 11).
- A Disponibilidade hoje (tarefa 10).
- Apagar produto, categoria ou variação (decisão 178).
- Mudar a API, os contratos ou o `api-client`. Se faltar algo, pare e relate.

## Testes

- **Unitários (vitest)**, em `apps/admin/src/__tests__/`:
  - o texto do preço da lista;
  - a ordem da 4.3;
  - a busca sem acento;
  - a frase do "Sugerir pelos ingredientes";
  - as categorias permitidas na troca;
  - o filtro da C4 dos grupos do produto;
  - a montagem dos inputs de criar e editar;
  - o menu lateral novo, com o teste de `layouts/menu.ts` atualizado;
  - o passo do Início.
- Liste na entrega cada teste existente que mudou de asserção, com o motivo.

## Capturas (C11)

A 1440 e a 390 px, olhadas:
- a lista com o cardápio do `forno-alto`;
- a busca;
- o cardápio vazio, num tenant sem cardápio novo, ou num criado pelo e2e;
- o formulário de uma pizza com faixa;
- o formulário de uma pizza com preço próprio;
- o formulário da Coca-Cola, com variações;
- o formulário do Combo, com os adicionais herdados;
- o campo de ingredientes criando um ingrediente novo.

Suba o dev do seu worktree só com as portas livres. Pare o dev e os processos filhos no fim, e confira com `ss`. Guarde as capturas no scratchpad.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test && npm run e2e
```

## Entrega

- Um commit, sem push.
- Na entrega:
  - os arquivos;
  - o que foi copiado de cada molde;
  - os testes existentes que mudaram;
  - as capturas;
  - o resultado do e2e;
  - toda decisão que esta tarefa não fixava.
