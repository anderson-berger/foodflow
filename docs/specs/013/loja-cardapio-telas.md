# `loja/cardapio-telas`: as telas da loja no cardápio novo

> Spec [013](../013-cardapio-unificado.md): seções 4.3, 4.5, 9 e 10, e as decisões 162, 163, 167, 169, 173, 175 e 176. Critérios: C5, C6 (loja), C9, C11 (loja) e C12.
> Depende de: `loja/cardapio-store-core` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/loja-cardapio-telas` · Commit: `feat(loja): telas no cardápio novo (loja/cardapio-telas)`
> Escrita junto com a `loja/cardapio-store-core`.

## Objetivo

A loja passa a vender pelo cardápio novo (`storefront.menu`), com os montadores da 9a:
- `useSizedBuilder`;
- `useVariantBuilder`;
- `useAddMenuItem`.

O que a loja mostra e grava passa a vir do `menu`. Os itens `pizza` e `product` que já estão no carrinho continuam aparecendo e sendo cobrados, até a tarefa 11.

O seed do Forno Alto (`DEMO_MENU_SEED`, em `apps/api/src/modules/menu/menu.seed.ts`) é o cardápio dos testes e das capturas.

## Moldes

- `apps/loja/src/pages/StorePage.vue` e `modules/products/` (`ProductSection`, `FeaturedList`, `ProductCard`, `ProductDialog`): o cardápio e a página do produto.
- `modules/pizza-builder/`: o montador (`BuilderPage` e componentes).
- `modules/cart/` e `modules/checkout/components/OrderSummary.vue`: as linhas do carrinho e do resumo.
- `packages/store-core/src/menu-builder/`: a API dos montadores. Use os nomes exportados pela 9a: `menuFromPriceCents`, `isMenuProductOrderable`, `productOf`, `isDivisible`, `featuredProducts` e `groupsOfItem`.

Os componentes da pizza e do produto antigos serão apagados na tarefa 11. Pode reaproveitar e adaptar os arquivos atuais.

## Telas

**Cardápio** (`/`):
- "Destaques" no topo, com `featuredProducts`;
- depois cada categoria ativa, na ordem do admin, com os produtos na ordem da 4.3 (destaques primeiro, depois o nome em pt-BR);
- o preço do cartão é o "a partir de" (`menuFromPriceCents`);
- o esgotado aparece como hoje;
- a busca e as abas de categoria seguem como hoje, agora lendo o `menu`.

**Clique no produto:**
- **Produto de grade com divisão** (`isDivisible`): abre `/montar?produto=<id>`, com o produto na primeira parte.
- **Produto de grade sem divisão:** abre a página do produto, com a escolha do tamanho no lugar da variação. Use o `useSizedBuilder` com uma parte só.
- **Produto sem grade e combo:** abrem a página do produto, com o `useVariantBuilder`.
  - Com uma variação ativa só, o rótulo não aparece (004).
  - A opção de combo mostra "Produto Variação", como "Coca-Cola Lata 350 ml", e o acréscimo, quando houver. A opção esgotada aparece esgotada (C5).

**Montador** (`/montar`):
- usa o `useSizedBuilder`;
- os textos vêm do nome da parte da grade, no lugar de "sabor" fixo: "Escolha os sabores", "1º sabor";
- o desenho em fatias só aparece quando o tamanho tem `slices`;
- a escolha por parte só aparece nos grupos com `allowPerPart`;
- a trava de categoria segue o `lockedCategoryId`;
- `/montar` sem `produto`, ou com um id que não existe, volta para `/`.

**Carrinho, checkout e acompanhamento:**
- a linha de `kind: 'item'` mostra o nome (`quote.productName`), o rótulo e as opções;
- a quantidade usa o `useCartQuantity`, que a 9a já fez;
- o resumo do checkout e a página do pedido mostram o item novo como mostram os antigos.

## Fora do escopo

- Apagar o motor antigo, as telas e o `catalog`/`products` do `storefront`: isso é da tarefa 11. As telas param de lê-los, mas o código fica.
- A Disponibilidade hoje (tarefa 10).
- Mudar a API, os contratos, o `menu-pricing` ou a lógica do `store-core`. Se faltar algo, pare e relate. Um ajuste pequeno de export no `store-core` pode entrar, desde que você conte na entrega.

## Testes

- **Unitários (vitest)** em `apps/loja/src/__tests__/`, no molde dos atuais:
  - o cardápio com os destaques e a ordem;
  - o clique que leva ao montador ou à página do produto;
  - o rótulo de variação único escondido;
  - o combo com o nome e o acréscimo;
  - a linha `item` no carrinho.
- Os testes das telas antigas que passarem a ler o `menu` mudam de dados. Liste na entrega cada teste existente que mudou de asserção, com o motivo.
- **e2e:** os specs que passam pelo cardápio da loja passam a usar o cardápio novo do seed: `montador`, `produtos`, `carrinho`, `roteiro`, `cupons` e `smoke`. Faça um `grep` em `e2e/tests` pelos nomes do seed antigo.
  - O `roteiro.spec.ts` cobre a C9 e a C12: meio a meio entre um produto de Salgadas com faixa e um com preço próprio, uma Coca-Cola com variação e o Combo Calabresa com a bebida. Ele grava o pedido e confere o painel.
  - Para rodar o e2e, as portas 3000, 9000, 9002 e 9100 precisam estar livres. Se estiverem ocupadas, veja o dono com `ss -ltnp` e `readlink /proc/<pid>/cwd`. Não mate nada: espere, por até ~25 min.

## Capturas (C11)

A 1440 e a 390 px, olhadas:
- o cardápio;
- o montador com meio a meio;
- a página do produto com variação;
- o combo;
- o carrinho com os três tipos;
- o checkout.

Suba o dev do seu worktree só com as portas livres, e pare o dev, com os processos filhos, quando terminar. Guarde as capturas no scratchpad e cite os caminhos na entrega.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test && npm run e2e
```

## Entrega

- Um commit, sem push.
- Na entrega:
  - os arquivos;
  - os testes existentes que mudaram;
  - as capturas;
  - o resultado do e2e;
  - toda decisão que esta tarefa não fixava.
