# `cardapio/remover-antigos-telas`: o admin, a loja e o `store-core` sem o cardápio antigo

> Spec [013](../013-cardapio-unificado.md): seções 8, 9 e 11 (C10), e as decisões 162, 170 e 176. Critério: C10 (a parte das telas).
> Depende de: `admin/cardapio-produtos` e `cardapio/disponibilidade` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/cardapio-remover-antigos-telas` · Commit: `refactor(cardapio): admin, loja e store-core sem o cardápio antigo (cardapio/remover-antigos-telas)`

## Objetivo

A tarefa 11 virou duas. Esta é a primeira: tira o cardápio antigo de tudo o que roda no navegador.
- No admin, saem os módulos `pizza-catalog` e `product-catalog`.
- Na loja, saem os módulos `pizza-builder` e `products`.
- No `store-core`, saem o montador de pizza, o de produto e os itens `pizza` e `product` do carrinho.
- No `api-client`, saem as chamadas do cardápio antigo.

A API, o banco, os contratos e os pacotes `pizza-pricing` e `product-pricing` ficam para a `cardapio/remover-antigos-api`. Depois desta tarefa, nada fora da API importa esses dois pacotes. A API continua servindo as rotas antigas, só que ninguém as chama.

## Regra geral

O código novo ainda usa algumas peças dos módulos antigos. **O que o código novo importa muda de lugar; o resto se apaga.**

Antes de apagar uma pasta, faça `grep` pelos imports dela em `apps/*/src` e em `packages/store-core/src`. Leve cada peça usada para o módulo novo que a usa, com um comentário de origem. O que já se sabe:

| Peça | Usada por | Vai para |
|---|---|---|
| `loja/modules/pizza-builder/components/PizzaDrawing.vue` e `geometry.ts` | `menu/MenuProductCard.vue`, `menu-builder/MenuPartPicker.vue` e `MenuBuilderSummary.vue` | `menu-builder/` |
| `loja/modules/pizza-builder/components/BuilderSteps.vue` e `FractionChooser.vue` | `menu-builder/pages/MenuBuilderPage.vue` | `menu-builder/components/` |
| `loja/modules/products/tone.ts` | `menu/MenuProductCard.vue` e `MenuProductDialog.vue` | `menu/` |
| `store-core/src/pizza-builder/useAddToCart.ts` (o tipo `AddOutcome`) | `menu-builder/useAddMenuItem.ts` | `menu-builder/` |

Se aparecer outra peça usada, faça o mesmo e liste na entrega. Se mover uma peça exigir mudar o comportamento dela, pare e relate.

Os testes das peças movidas (`geometry.test.ts`, por exemplo) acompanham a peça. Os testes do que foi apagado saem junto com ele.

## Admin

- Apague `apps/admin/src/modules/pizza-catalog/` e `apps/admin/src/modules/product-catalog/`, com os testes deles em `apps/admin/src/__tests__/`.
- `modules/catalog/routes.ts`: sai o `pizzaCatalogRoutes`. A rota `/cardapio/pizzas` deixa de existir. Um link antigo cai no redirecionamento padrão do admin.
- `modules/home/home-view.ts`: o `menuShortcutText` está sem uso desde a tarefa 8. Saem a função e o teste dela.
- `apps/admin/package.json`: sai a dependência do `pizza-pricing`.

## Loja

- Apague `apps/loja/src/modules/pizza-builder/` e `apps/loja/src/modules/products/`, menos as peças da tabela, que mudam de lugar.
- `apps/loja/package.json`: saem as dependências do `pizza-pricing` e do `product-pricing`.
- Os testes da loja que montam item `pizza` ou `product` (`CartPanel.test.ts`, `CheckoutPage*.test.ts`, `StorePage.operation.test.ts` e outros: faça `grep`) passam a montar `kind: 'item'`.
  - É troca de dado, não de asserção.
  - Se uma asserção precisar mudar, liste na entrega com o motivo. Se o motivo não for "o item antigo deixou de existir", pare e relate.

## `store-core`

- Apague `src/pizza-builder/` e `src/product/`, e tire os exports deles do `index.ts`.
- `src/menu/featured.ts`: se ainda ler o `PublicPizzaCatalog` ou o `PublicProductCatalog`, apague o que só servia ao antigo.
- `src/storefront/storefront.ts`: saem o `catalog` e o `products` antigos, e a leitura deles. A loja lê só o `menu`.
- **Carrinho** (`cart.ts`, `storage.ts`, `useCartQuantity.ts`):
  - saem os itens `pizza` e `product`;
  - a chave continua `ff.cart.v3`;
  - um `ff.cart.v3` salvo com item antigo é tratado como hoje se trata um carrinho salvo inválido (decisão 176: não há cliente real com carrinho salvo).
- **Checkout** (`checkout/form.ts`): o pedido manda só `kind: 'item'`.
- `package.json`: saem o `pizza-pricing` e o `product-pricing`. A regra do `store-core` no `.dependency-cruiser.cjs` deixa de listar os dois.

## `api-client`

- Saem `pizza-staff.ts`, `products-staff.ts` e as leituras públicas do cardápio antigo, com os tipos `New*` que só elas usavam.
- O `catalog-staff.ts` fica: ele é o esgotado e o modo do esgotado.

## Dependências

Depois de mexer nos `package.json`, rode `npm install` na raiz para atualizar o `package-lock.json`, e inclua o lock no commit. Confira com `npm ci --ignore-scripts` num estado limpo, porque o CI usa o `npm ci`.

## Grupo sem opções e ordem das opções

O README da 013 pedia para unificar duas regras. As duas já valem no `menu-pricing` e no `PublicMenu`:
- um grupo sem opção ativa não existe;
- as opções saem na ordem dos grupos e, dentro de cada grupo, na ordem do grupo.

Aqui só falta tirar o que repete a regra fora do lugar dela:
- `MenuBuilderPage.vue` filtra de novo os grupos sem opções, mas o `PublicMenu` já os tira. Saem o filtro e o comentário. O `hasStep2` passa a olhar os grupos do montador.
- O resumo do item no carrinho e no checkout mostra as opções na ordem do `quote`, sem reordenar. Confira, e cubra com um teste no `store-core` ou na loja.

## e2e

- Faça `grep` em `e2e/tests` por `cardapio/pizzas`, `/staff/pizza`, `/staff/products`, `/public/.*/catalog` e pelos textos das telas apagadas. Nada deve passar por elas.
- Rode o `npm run e2e` só com as portas 3000, 9000, 9002 e 9100 livres. Veja o dono de cada porta com `ss -ltnp` e `readlink /proc/<pid>/cwd`. Não mate nada: espere, por até ~25 min.

## Docs

O lint `doc-paths` confere os caminhos de `docs/guides/novo-modulo.md`, `docs/domains/platform.md` e `docs/domains/loja.md`. Se um deles citar um arquivo apagado ou movido, corrija só o caminho. A reescrita dos domínios é da tarefa `cardapio/aceite`.

## Fora do escopo

- Tudo em `apps/api`, `packages/contracts`, `packages/db`, `packages/pizza-pricing` e `packages/product-pricing`. Isso é da `cardapio/remover-antigos-api`.
- Mudar o visual ou o comportamento das telas novas.

## Testes

- Os testes apagados saem com o código deles. Liste na entrega as pastas apagadas, sem listar teste por teste.
- Os testes existentes que mudaram de dado ou de asserção: liste cada um, com o motivo.
- Um teste novo: a ordem das opções no resumo do item.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test && npm run e2e
```

Depois, confira:

```
grep -rln "pizza-pricing\|product-pricing\|PublicPizzaCatalog\|PublicProductCatalog\|StaffPizzaCatalog\|StaffProductCatalog" apps/admin apps/loja packages/store-core packages/api-client --include=*.ts --include=*.vue --include=*.json
```

O `grep` não deve achar nada fora de `dist/` e `node_modules/`.

## Entrega

- Um commit, sem push.
- Na entrega:
  - as pastas apagadas;
  - as peças movidas, de onde para onde;
  - os testes existentes que mudaram;
  - o resultado do `grep` acima e o do e2e;
  - toda decisão que esta tarefa não fixava.
