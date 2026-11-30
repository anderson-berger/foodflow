# T07 — Página da loja com o cardápio de pizzas

> Spec 001: seção 10, 001c, item 1 ("Página da loja") e "Tema" · Spec 000: 10.7, E1 · Depende de: T06 (e T05 para o teste manual) · Revisão Opus: não

## Objetivo

A página `/` da loja vira a página 1 do mockup, só com o que existe no banco: cabeçalho, banner "Monte sua pizza", sabores em Pizzas e Pizzas doces, a lista de unidades da 000 e a barra do carrinho.

## Arquivos

```
apps/loja/src/pages/StorePage.vue                         passa a usar useStorefrontStore; monta as seções abaixo
apps/loja/src/modules/pizza-builder/menu.ts               fromPriceCents(catalog, flavor), tierBadge(catalog, flavor), maxFlavorsOf(catalog)
apps/loja/src/modules/pizza-builder/components/StoreHeader.vue
apps/loja/src/modules/pizza-builder/components/BuilderBanner.vue
apps/loja/src/modules/pizza-builder/components/FlavorMenuList.vue
apps/loja/src/modules/pizza-builder/components/CartBar.vue      barra + diálogo com a lista
apps/loja/src/router/routes.ts                            + { path: '/montar', component: () => import('../modules/pizza-builder/pages/BuilderPage.vue') }
apps/loja/src/modules/pizza-builder/pages/BuilderPage.vue  só um esqueleto ("Monte sua pizza" e voltar), preenchido na T09
apps/loja/src/__tests__/StorePage.test.ts                 atualizado: + catálogo no fetch falso
apps/loja/src/__tests__/menu.test.ts
```

## Regras (`menu.ts`, funções puras)

- `fromPriceCents(catalog, flavor)`: o menor preço da faixa do sabor entre os tamanhos do catálogo (que só tem ativos). Sem preço → `null`, e a linha não mostra "a partir de".
- `tierBadge(catalog, flavor)`: `null` se a faixa do sabor é a de menor posição em `catalog.tiers` entre as faixas usadas pelos sabores da mesma categoria; senão, o nome da faixa em maiúsculas.
- `maxFlavorsOf(catalog)`: o maior `maxFlavors` entre os tamanhos; `0` sem tamanhos.

## Tela

Ordem e textos na spec, 001c, item 1. Pontos de atenção:

- **Sigla:** iniciais das duas primeiras palavras do `storeName`, em maiúsculas ("Forno Alto" → "FA"; uma palavra → a primeira letra).
- **Selo do cabeçalho:** "Aberta agora" se alguma unidade tem `isOpen`; senão, "Fechada". Use as variáveis de aberto e fechado que já existem.
- **Sem tamanho ativo** (catálogo vazio): nem banner nem seções de pizza; a página fica como na 000.
- **Banner** e **sabor** são links (`router-link`) para `/montar` e `/montar?sabor=<id>`.
- **Lista de unidades:** mesmo HTML de hoje (`li` com `h2` do nome), sob o título "Nossas unidades". O E1 não pode mudar.
- **`CartBar`:** só aparece com itens. Mostra o contador, "Ver carrinho" e o total. O diálogo lista cada item (`summary`, tamanho e `formatCents(totalCents)`) com um botão "Remover" e o texto "O pedido online chega na próxima etapa".
- Estados de carregando, `not-found` e erro continuam iguais aos da T13 da 000.

## Critérios de aceite

- `menu.test.ts`, com o seed da 7.1 escrito como `PublicPizzaCatalog`: Calabresa → 3490 e sem selo; Quatro queijos → 3990 e "ESPECIAL"; Romeu e Julieta → 3290 e sem selo; `maxFlavorsOf` → 4.
- `StorePage.test.ts`:
  - os testes de hoje continuam passando (o fetch falso passa a responder o catálogo também);
  - mostra "FA", o banner com "Até 4 sabores", as seções Pizzas e Pizzas doces na ordem do catálogo e "a partir de R$ 34,90";
  - catálogo vazio: sem banner e sem seções;
  - com um item no `useCartStore`, a barra mostra "1" e o total; "Remover" no diálogo esvazia e esconde a barra.
- E1 verde sem alteração.
- Manual (registrar no PR, com captura a 360 px): `forno-alto.loja.localhost:9002` parecida com a página 1 do mockup, sem rolagem horizontal.

## Fora do escopo

Busca, atalhos por categoria, bebidas, tempo de entrega, taxa e tema por loja (seção 12). O montador (T08 a T10).
