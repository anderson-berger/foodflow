# `admin/produto-em-modal`: criar produto num modal, com rascunho

> Spec [017](../017-produto-em-modal.md): todas as seções. Decisão 192. Critérios 1 a 12.
> Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/017-produto-em-modal` · Commit: `feat(admin): produto novo em modal, com rascunho (admin/produto-em-modal)`
> Escrita contra a `main` em `515acc9` (depois da 016, PR #200).

## Objetivo

Tirar o "criar produto" da página própria e pô-lo num modal sobre Produtos, com o formulário guardado no `localStorage` enquanto a pessoa digita. A edição continua página. Só o admin muda: API, banco, contratos e loja ficam como estão. Se algo pedir mudança fora de `apps/admin`, `e2e` e `docs`, pare e relate.

## Arquivos

```
apps/admin/src/modules/menu/components/ProductForm.vue      novo: o miolo do ProductFormPage (formulário, foto, seções, barra de salvar, prévia)
apps/admin/src/modules/menu/components/NewProductDialog.vue novo: o q-dialog com o ProductForm em modo criar
apps/admin/src/modules/menu/product-draft.ts                novo: ler, gravar, apagar e conferir o rascunho (puro, com teste)
apps/admin/src/modules/menu/pages/ProductFormPage.vue       fica só a edição: PageShell + ProductForm + LeaveDialog
apps/admin/src/modules/menu/pages/ProductsPage.vue          abre o modal pela query; "Novo produto" / "Continuar: …"
apps/admin/src/modules/menu/routes.ts                       produtos/novo vira redirect
apps/admin/src/layouts/menu.ts                              o comentário do breadcrumb (produtos/novo)
apps/admin/src/__tests__/product-draft.test.ts              novo
apps/admin/src/__tests__/product-form-page.test.ts          os casos de criar passam para o modal
apps/admin/src/__tests__/menu.test.ts                       o breadcrumb de produtos/novo, se mudar
e2e/tests/cardapio-produtos.spec.ts                         + o caso do rascunho (abaixo)
docs/domains/cardapio.md                                    criar produto em modal, o rascunho
docs/specs/015-cadastro-produto.md                          uma nota em "Salvar": "Desde a 017, criar é um modal (decisão 192)"
docs/specs/017-produto-em-modal.md                          status: em revisão
docs/decisoes.md                                            a 192 já está escrita; não mude
docs/ROADMAP.md                                             a 017 em revisão
```

## O formulário vira componente

- `ProductForm.vue` recebe `state: MenuConfigState` (o mesmo `useMenuConfig` de quem o usa, como o `NewCategoryDialog`), `productId: string | null` e `categoryId?: string`. Com `productId`, edita; sem, cria.
- Tudo o que hoje está no `ProductFormPage.vue` entre o `PageHeader` e o `LeaveDialog` vai para ele, com a lógica do `<script>`. Não reescreva a lógica: mova. As funções de `product-form.ts` não mudam.
- O `ProductFormPage.vue` fica com o `PageShell`, o `PageHeader`, o `ProductForm` com o `productId` da rota, e o `useLeaveGuard` + `LeaveDialog`. O `dirty` vem do `ProductForm` (`defineExpose` ou um `v-model:dirty`, o que ficar mais simples).
- Hoje `onMounted` chama `load()`. No modal, o `state` já vem carregado pela lista: só chame `load()` se `menu` estiver vazio.
- `window.scrollTo({ top: 0 })` no "Criar e cadastrar outro": no modal, role o próprio cartão do diálogo. Na edição, não muda.

## O modal

- `NewProductDialog.vue`: `q-dialog` com `:maximized="$q.screen.lt.md"` (abaixo de 1024 px, tela inteira). A partir de 1024 px, um cartão largo (até uns 1100 px) com a prévia ao lado, como a grade `pf-layout` de hoje. O cartão rola por dentro, e a `FfSaveBar` (sticky, `bottom: 0`) fica no pé do cartão. Confira nas capturas.
- Um cabeçalho com o título "Novo produto", o botão "Descartar rascunho" (só com rascunho) e o "×" de fechar (`aria-label="Fechar"`).
- **Pela URL:** a `ProductsPage` abre o modal quando `route.query.novo === '1'` e passa `route.query.categoria` como `categoryId`.
  - Os três "Novo produto" fazem `router.push({ query: { novo: '1', categoria? } })`. O `newPath` vira essa query; o `<router-link>` do fim da categoria aponta para ela.
  - **Fechar** (×, Esc, clique fora, "Criar produto"): se a entrada anterior do histórico é a própria lista (`window.history.state?.back` igual a `/cardapio/produtos`), `router.back()`; senão, `router.replace` sem `novo` e sem `categoria`. Assim, o "voltar" do celular fecha o modal e não sobra entrada repetida no histórico.
- **Redirect:** em `routes.ts`, `produtos/novo` vira `redirect: (to) => ({ path: '/cardapio/produtos', query: { ...to.query, novo: '1' } })`. A permissão `catalog.manage` passa para a abertura do modal: sem ela, a `ProductsPage` ignora o `?novo=1` (e tira a query com `replace`).
- **Depois de criar:** em vez de `router.replace` para a lista com `state.notice`, o `ProductForm` emite `created`. O diálogo apaga o rascunho, fecha e a `ProductsPage` mostra "Produto criado." no mesmo lugar do aviso de hoje (`created`). A lista já se atualiza pelo `save` do `state` compartilhado.
- **Falha no meio ou na foto:** continua como na 015: `router.replace` para `/cardapio/produtos/<id>` com o erro no `state`. O rascunho é apagado, porque o produto já existe.

## O rascunho (`product-draft.ts`)

- **Chave:** `ff.admin.product-draft.v1:<tenantId>:<accountId>`, no estilo do `ACTIVE_UNIT_KEY` (`stores/active-unit.ts`). Os ids vêm do `useSessionStore().me` (`activeTenant.id`, `account.id`). Sem os dois, não grava nem lê.
- **O que se grava:** `{ v: 1, savedAt, values: ProductFormValues, hadPhoto: boolean }`. `values` é o formulário inteiro (`cloneForm`). Nada da foto além do `hadPhoto`.
- **Quando grava:** `watch` profundo no formulário, com espera de 400 ms, só no modo criar. Se o formulário ficar igual ao vazio da categoria (`isDirty` contra o `toProductForm(menu, undefined, categoria)`), apaga em vez de gravar. Grave também no `onBeforeUnmount`, sem esperar.
- **Leitura:** `JSON.parse` dentro de `try`. JSON inválido, `v` diferente de 1 ou forma errada: apaga e segue sem rascunho. Confira a forma com uma função de guarda simples (o admin não tem `zod` como dependência direta: não adicione).
- **Conferir contra o cardápio** (`restoreDraft(menu, draft): { values, changed }`, pura):
  - categoria que não está em `allowedCategories(menu, null)`: troca pela `defaultCategoryId(menu)` com o preço recomeçado (o mesmo do `changeCategory`);
  - `tierId` que não é faixa ativa da grade da categoria: `''`;
  - `cells`: só os tamanhos da grade atual; tamanho novo entra com `''`;
  - `ingredientIds` e `optionGroupIds` que não existem mais (ou adicional fora de `groupsForProductCategory`): saem;
  - `variants`: as linhas ficam, todas com `id: null`;
  - `changed` é `true` se algo saiu. O formulário mostra o aviso da spec (`FfNotice`).
- **Na abertura do modal:** com rascunho, ele preenche o formulário; a `categoria` da query vale só sem rascunho. Com `hadPhoto`, o `ProductPhoto` mostra a dica "Escolha a foto de novo" (texto pequeno, abaixo da área da foto).
- **Apagar:** ao criar (os dois botões) e em "Descartar rascunho". Este abre um diálogo de confirmação ("Descartar o rascunho?", com "Continuar editando" e "Descartar"), limpa para o vazio da categoria e apaga.
- **Sem `localStorage`:** `getItem`, `setItem` e `removeItem` dentro de `try`, como no `active-unit.ts`.
- **Lista:** a `ProductsPage` lê o rascunho ao montar e ao fechar o modal. Com rascunho, o botão do cabeçalho mostra "Continuar: <nome>", ou "Continuar produto" sem nome (nome cortado em 24 letras com "…"). No celular, o "+" continua "+", e o `aria-label` muda igual. Os links do fim de categoria continuam "Novo produto" e também abrem o rascunho.
- O "Criar e cadastrar outro" apaga o rascunho, e o formulário limpo começa outro.

## Testes

### Testes que mudam

- `apps/admin/src/__tests__/product-form-page.test.ts`: os casos de criar (linhas 100 a 190) abrem `/cardapio/produtos?novo=1&categoria=…` com a `ProductsPage` e acham os botões dentro do diálogo. "Criar produto" agora fecha o modal e mostra o aviso na lista, em vez de navegar com `state`. "Criar e cadastrar outro" confere que a rota continua com `novo=1`. Os casos de edição mudam só o necessário para montar a página.
- `apps/admin/src/__tests__/menu.test.ts:59`: o breadcrumb de `/cardapio/produtos/novo`. Se a rota de redirect não entra mais no cálculo, troque pelo caso de `/cardapio/produtos/<id>`.
- `apps/admin/src/__tests__/menu-availability.test.ts:257` confere que o atendente não vê "Novo produto": deve continuar passando.

Antes de começar, `grep -rn` em `apps/admin/src/__tests__` e `e2e/tests` por `produtos/novo`, `ProductFormPage`, `Criar produto`, `Novo produto`, `history.state`, `notice` e `LeaveDialog`. Um teste que não está nesta lista e precisar mudar de asserção: pare e relate.

### Testes novos

- `product-draft.test.ts`:
  - gravar e ler pela chave do tenant e da conta; outra conta não lê;
  - JSON inválido e `v: 2` viram "sem rascunho" e apagam a chave;
  - `restoreDraft`: categoria desativada vira a padrão com `changed`; faixa inativa vira `''`; tamanho novo entra vazio; adicional e ingrediente que sumiram saem; nada mudou dá `changed: false`;
  - `localStorage` que lança erro: nada quebra.
- No teste da página (ou num `new-product-dialog.test.ts`):
  - os três "Novo produto" abrem o modal com a query certa; o do fim da categoria leva a `categoria`;
  - `/cardapio/produtos/novo?categoria=X` leva a `?novo=1&categoria=X`;
  - digitar, fechar e reabrir: o nome volta; o botão da lista diz "Continuar: <nome>";
  - criar apaga o rascunho e o botão volta a "Novo produto";
  - "Descartar rascunho" com confirmação apaga;
  - sem `catalog.manage`, `?novo=1` não abre o modal.

### e2e

Em `e2e/tests/cardapio-produtos.spec.ts`, um caso novo que **não cria produto** (o produto só se desativa, decisão 178, e sobraria no banco do e2e): abrir Produtos, "Novo produto", digitar um nome e um preço, fechar; recarregar a página; o botão diz "Continuar: <nome>"; abrir e ver os campos; "Descartar rascunho" e confirmar; o botão volta a "Novo produto".

### Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

E o `npm run e2e`, com as portas livres (confira com `ss -ltnp` e `readlink /proc/<pid>/cwd`; não mate processo de ninguém).

## Capturas

Playwright, 1440 e 390 px, logado como `dono@forno-alto.test`:
- o modal vazio, aberto pelo fim da categoria Bebidas;
- o modal com rascunho e "Escolha a foto de novo";
- a lista com "Continuar: …";
- a edição de um produto (para ver que não mudou).

Olhe cada imagem antes de dar por pronta. Siga as regras visuais da decisão 189. Apague o rascunho no fim.

## Docs

- `docs/domains/cardapio.md`: criar produto em modal, a URL, o rascunho (chave, o que guarda, quando apaga, a foto fora).
- `docs/specs/015-cadastro-produto.md`, em "Salvar": a nota.
- `docs/specs/017-produto-em-modal.md`: status "em revisão".
- `docs/ROADMAP.md`: no parágrafo do Marco 2, a 017 em revisão (spec, PR único). A spec passa a "concluída" só depois do merge.

## Fora do escopo

O rascunho da edição, o rascunho no servidor, a foto no rascunho e mais de um rascunho por pessoa.

## Ao terminar

Relatório com: cada critério da spec 017, um a um, com o teste ou a captura que o prova; a lista dos testes que mudaram e por quê; as capturas (caminho e o que se viu); a saída da verificação e do e2e. Confira `git status --short --ignored`. Commit local, sem push.
