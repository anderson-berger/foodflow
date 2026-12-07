# `loja/cardapio` — O cardápio da loja no Balcão

> Spec [003](../003-loja-standard.md) v2: seções 7.1 e 7.2 · Decisões 124 e 127 · Depende de: `loja/topo-loja` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-cardapio` · Commit: `feat(loja): cardápio da loja no Balcão (loja/cardapio)`
> Escrita contra a `main` em `6451801` (PR #108), com a `loja/topo-loja` em execução: o topo, o `UiEmpty` com `level` e o invólucro de 640 px do corpo são os que ela deixa. Antes de começar, confira na `main` que ela entrou como descrita.

## Objetivo

Trocar o corpo da página da loja pelo Balcão: abas de categoria fixas no topo, que marcam a seção visível e levam a ela; os destaques em faixa rolável; as seções com o `UiProductCard`; e o skeleton enquanto carrega. "Nossas unidades" ganha o visual do Balcão sem mudar o conteúdo.

O produto continua abrindo o `ProductDialog` de hoje (a camada é da `loja/produto`), e a barra do carrinho continua a de hoje (`loja/carrinho`).

## Arquivos

```
apps/loja/src/ui/UiProductCard.vue                           prop nova: to
apps/loja/src/ui/UiPrice.vue                                 o espaço depois do "a partir de"
apps/loja/src/__tests__/ui/UiCards.test.ts                   os testes do to
apps/loja/src/modules/products/components/ProductCard.vue    sobre o UiProductCard
apps/loja/src/modules/products/components/ProductSection.vue grade do Balcão
apps/loja/src/modules/products/components/FeaturedList.vue   faixa rolável
apps/loja/src/modules/pizza-builder/components/FlavorMenuList.vue  sobre o UiProductCard
apps/loja/src/modules/pizza-builder/components/BuilderBanner.vue   visual do Balcão
apps/loja/src/modules/store/components/CategoryTabs.vue      novo: as abas
apps/loja/src/modules/store/sectionSpy.ts                    novo: qual seção está visível
apps/loja/src/modules/store/components/StoreUnits.vue        novo: "Nossas unidades", tirado do StorePage
apps/loja/src/modules/store/components/StoreSkeleton.vue     novo: o carregando
apps/loja/src/pages/StorePage.vue                            o corpo, as larguras e o carregando
apps/loja/src/components/SoldOutBadge.vue                    apagado, se nada mais usar (grep)
apps/loja/src/__tests__/StorePage.menu.test.ts               novo: abas e skeleton
apps/loja/src/__tests__/StorePage.test.ts                    ver "Testes que mudam"
apps/loja/src/__tests__/StorePage.products.test.ts           ver "Testes que mudam"
apps/loja/src/__tests__/StorePage.images.test.ts             ver "Testes que mudam"
```

As regras da `loja/componentes-base` ("Regras para todos os componentes") valem aqui. Nenhum `--ff-color-*`, `q-btn`, `q-card`, `q-icon` de Quasar direto (use o `QIcon` como os componentes `Ui*` usam) ou `q-spinner` nos arquivos acima.

## `UiProductCard` ganha a prop `to`

Os sabores levam ao montador por link (`/montar?sabor=<id>`), e os testes e o e2e procuram esse link. Por isso o card ganha uma prop opcional `to` (`RouteLocationRaw`):

| Caso                     | Elemento                                          |
| ------------------------ | ------------------------------------------------- |
| Sem `to`                 | `<button type="button">`, como hoje               |
| Com `to`                 | `<RouterLink>` (um `<a>`), sem emitir `select`    |
| Com `to` e `unavailable` | `<div aria-disabled="true">`: não é link nem foco |

O resto não muda: nome acessível pelo `aria-labelledby` no nome, descrição pelo `aria-describedby`, o "+" `aria-hidden`, o mesmo visual nos três casos (o `div` com o visual de indisponível). Testes novos em `UiCards.test.ts`: com `to`, um `a` com o `href` da rota e o nome acessível; com `to` e `unavailable`, nenhum `a`, um `[aria-disabled="true"]` com o motivo.

## O corpo da página

**Larguras (spec, 7.1):** o invólucro de 640 px da `loja/topo-loja` sai. No celular, o corpo ocupa a largura toda (margens de 16 px). No desktop, o corpo é uma coluna de até 816 px, centrada no contêiner de 1200 px: é o espaço que sobra quando a `loja/carrinho` puser a coluna de 360 px à direita (1200 − 360 − 24). A `loja/carrinho` alinha a coluna à esquerda; aqui ela fica centrada.

Ordem, de cima para baixo (a mesma de hoje): abas, destaques, banner "Monte sua pizza", Pizzas, Pizzas doces, as categorias de produto, "Nossas unidades".

### As abas (`CategoryTabs.vue` e `sectionSpy.ts`)

- Uma `<nav aria-label="Categorias">` com um `UiChip mode="nav"` por seção do cardápio que existir na tela: Destaques, Pizzas, Pizzas doces e cada categoria de produto, na ordem da página. "Nossas unidades" não tem aba. Com menos de 2 seções, a `nav` não aparece.
- **Fixas no topo:** `position: sticky; top: 0`, fundo `background`, borda de 1 px `line` embaixo, sombra `sm` quando estiver presa (opcional). Uma linha só, com rolagem horizontal (`overflow-x: auto`, sem barra visível) e 8 px entre os chips. Altura de 56 px.
- **Clicar numa aba** leva à seção: `scrollIntoView({ block: 'start', behavior })`, com `behavior: 'smooth'` e `'auto'` se `prefers-reduced-motion`. Cada seção tem `scroll-margin-top` de 64 px, para o título não ficar embaixo das abas. **Não use `href="#..."`**: o hash mexe no histórico e no vue-router. O foco vai para o `h2` da seção (`tabindex="-1"`), para o teclado seguir dali.
- **A aba ativa** (`aria-current="true"`, que o `UiChip` já faz) é a da seção visível. A aba ativa rola para dentro da faixa quando mudar (`scrollIntoView({ inline: 'nearest', block: 'nearest' })`).
- **`sectionSpy.ts`:** `useSectionSpy(ids: Ref<string[]>)` devolve um `Ref<string | null>` com o id da seção ativa. Usa um `IntersectionObserver` com `rootMargin: '-64px 0px -60% 0px'`: a ativa é a primeira seção, na ordem da página, que está cruzando essa faixa. Desconecta ao desmontar e refaz quando `ids` mudar. Sem `IntersectionObserver` (jsdom), devolve a primeira seção e não quebra.
- Os ids: as seções já têm `aria-labelledby` com o id do `h2` (`category-<id>`, `featured-title`); dê ids no mesmo padrão às de pizza (`pizza-savory-title`, `pizza-sweet-title`) e use o id do `h2` como alvo das abas.

### Destaques (`FeaturedList.vue`)

- Título "Destaques" em H2 (o mesmo texto de hoje; ver "Pergunta em aberto").
- **Faixa rolável:** uma linha com `overflow-x: auto`, `scroll-snap-type: x mandatory`, 12 px entre os cards, e no celular a faixa encosta na borda direita da tela (o último card meio cortado mostra que rola). Cards `layout="column"` com 200 px de largura no celular e 240 px no desktop.
- O sabor vira `UiProductCard` com `to` (ver abaixo); o produto vira o `ProductCard`.

### Pizzas (`FlavorMenuList.vue`)

Cada sabor é um `UiProductCard` dentro do `<li>` de hoje (a `ul` continua), com:

| Prop                  | Valor                                                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `name`, `description` | Do sabor                                                                                                                         |
| `priceCents` e `from` | O `fromPriceCents` de hoje e `from` = `true` ("a partir de")                                                                     |
| `photoUrl`            | Do sabor                                                                                                                         |
| `photoTone`           | `pizza`                                                                                                                          |
| `badge`               | O `tierBadge` de hoje, como `{ kind: 'popular', text }`, só quando houver                                                        |
| `unavailable`         | "Esgotado hoje" quando `soldOut`                                                                                                 |
| `to`                  | `{ path: '/montar', query: { sabor: id } }`                                                                                      |
| slot `media`          | O `PizzaDrawing` com uma fatia da cor do sabor (`flavorColor`), dentro de um `<span aria-hidden="true">`: o nome já está no card |

### Produtos (`ProductCard.vue` e `ProductSection.vue`)

- O `ProductCard` vira um invólucro do `UiProductCard`: `name`, `description`, `priceCents` = `productFromPriceCents`, `from` quando houver mais de uma variação disponível (a regra de hoje), `photoUrl`, `unavailable` = "Esgotado hoje" quando não for `isOrderable`; o `select` emite o `open` de hoje.
- **`photoTone` dos produtos:** a categoria não diz o que é (bebida, doce). Use `drink`, `sweet` e `pizza` em rodízio pela posição da categoria (0 → `drink`, 1 → `sweet`, 2 → `pizza`, ...). É provisório: a `loja/aceite-balcao` reavalia.
- **Grade:** no celular, uma coluna de cards `row` com 12 px entre eles. No desktop, 2 colunas de cards `column` com 16 px de espaço.

### O resto

- **`BuilderBanner`:** continua um link para `/montar` com "Monte sua pizza" e "Até N sabores...". Visual: fundo `primary`, texto `on-primary`, raio `lg`, padding 16 20 px, título em H2 visual (`--ff-font-display`, 700, 24/28) **sem** ser `h2` (os testes contam os `h2`), o chevron à direita (`aria-hidden`). Hover: `primary-hover`.
- **Títulos das seções:** H2 do Balcão (`--ff-font-display`, 700, 24/28), 32 px acima e 12 px abaixo.
- **"Nossas unidades" (`StoreUnits.vue`):** o mesmo conteúdo e os mesmos títulos (`h2` "Nossas unidades" e um `h2` por unidade, como hoje); cada unidade num bloco `surface` com borda `line`, raio `lg`; o estado em `UiStatus` ("Aberta agora" / "Fechada"); endereço e telefone em `ink-2`. Sai do `StorePage.vue` com o CSS dele: é aqui que somem os últimos `--ff-color-*` da página.
- **Carregando (`StoreSkeleton.vue`):** no lugar do `q-spinner`, o formato final: um bloco de 144 px (240 no desktop) para a capa, duas linhas para o nome e as condições, uma faixa de 4 chips e 6 `UiProductCardSkeleton` (`row` no celular, `column` em 2 colunas no desktop). O contêiner tem `role="status"` e um texto só para leitor de tela, "Carregando a loja" (escondido como o `.sr-only` do `UiPrice`; não `display: none`). Com a loja carregada, ele some (os testes da loja fechada contam os `role="status"`).

## Critérios

| #   | Caso                                                                                                                                                                                                                                                                                         | Esperado                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| K1  | `UiProductCard` com `to` · com `to` e `unavailable`                                                                                                                                                                                                                                          | Um `a` com o `href` e o nome acessível = `name` · nenhum `a`; `[aria-disabled="true"]` com o motivo |
| K2  | Loja com destaques, pizzas e produtos                                                                                                                                                                                                                                                        | `nav` "Categorias" com um botão por seção, na ordem dos `h2` (sem "Nossas unidades")                |
| K3  | Clicar na aba "Sobremesas" (o `scrollIntoView` espionado)                                                                                                                                                                                                                                    | `scrollIntoView` chamado no `h2` "Sobremesas"; o foco vai para ele                                  |
| K4  | `IntersectionObserver` falso que marca "Refrigerantes" como visível                                                                                                                                                                                                                          | A aba "Refrigerantes" fica com `aria-current="true"` e só ela                                       |
| K5  | Sem `IntersectionObserver`                                                                                                                                                                                                                                                                   | A página monta; a primeira aba ativa                                                                |
| K6  | Só pizzas salgadas (uma seção)                                                                                                                                                                                                                                                               | Sem `nav`                                                                                           |
| K7  | Carregando (a API ainda não respondeu)                                                                                                                                                                                                                                                       | `role="status"` com "Carregando a loja"; nenhum `h1`                                                |
| K8  | Os testes de "Testes que mudam"                                                                                                                                                                                                                                                              | Passam com as buscas novas; os outros, sem mudança                                                  |
| K9  | `grep -rn "\-\-ff-color-\|q-btn\|q-spinner\|q-card" apps/loja/src/pages/StorePage.vue apps/loja/src/modules/store apps/loja/src/modules/products/components/{ProductCard,ProductSection,FeaturedList}.vue apps/loja/src/modules/pizza-builder/components/{FlavorMenuList,BuilderBanner}.vue` | Nada                                                                                                |
| K10 | `npm run build && npm run perf:size`                                                                                                                                                                                                                                                         | Passa; diga o JS da primeira carga antes e depois                                                   |
| K11 | Prints: a loja `forno-alto` do `dev:seed` em 360 px e 1280 px (topo, abas e destaques; uma seção de pizzas; uma de produtos), com a página rolada até "Sobremesas" mostrando a aba ativa, e o carregando (com a API atrasada)                                                                | Conferidos pelo usuário na etapa 5                                                                  |
| K12 | `npm test` e `npm run e2e`                                                                                                                                                                                                                                                                   | Passam, só com as mudanças de "Testes que mudam"                                                    |

Testes por papel, nome acessível e atributo `aria-*`. Nas abas, o `scrollIntoView` e o `IntersectionObserver` são falsos no teste (`vi.fn()` no protótipo e uma classe falsa em `globalThis`), restaurados no `afterEach`. Nenhum teste sem asserção nem `console.*`.

### Testes que mudam

Só estes, e só a busca: o que cada um confere continua igual.

| Arquivo                      | Caso                              | Mudança                                                                                                                | Por quê                                                                                                                                  |
| ---------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `StorePage.products.test.ts` | L1                                | `text(b).startsWith('Coca-Cola')` → o nome acessível do botão (o texto do elemento do `aria-labelledby`) é "Coca-Cola" | Sem foto, o card mostra a inicial do nome antes dele: o texto do botão passa a começar por "C"                                           |
| `StorePage.products.test.ts` | L2                                | `card.hasAttribute('disabled')` → `card.getAttribute('aria-disabled') === 'true'`                                      | O `UiProductCard` indisponível é `aria-disabled`, não `disabled` (decisão da `loja/componentes-camadas`: continua focável e lê o motivo) |
| `StorePage.test.ts`          | "mostra o banner e os sabores..." | `headings('h3')` → os nomes acessíveis dos `a[href^="/montar?sabor="]` (o texto do elemento do `aria-labelledby`)      | O nome do sabor deixa de ser `h3`: o card é um link com nome                                                                             |
| `StorePage.test.ts`          | "catálogo vazio"                  | `all('h3')` → `all('a[href^="/montar?sabor="]')`                                                                       | Idem                                                                                                                                     |
| `StorePage.images.test.ts`   | L5                                | `.flavor__dot` → `svg[role="img"]` dentro do item (o `PizzaDrawing`)                                                   | A bolinha vira o desenho da pizza (spec, 7.1)                                                                                            |

**O `UiPrice` com `from` hoje monta "a partir deR$ 34,90"**, sem espaço: o Vue descarta o espaço entre dois elementos separados por quebra de linha no template. O leitor de tela lê igual. Os testes esperam "a partir de R$ 34,90". A correção é no `UiPrice` (um espaço no DOM entre o "a partir de" e o valor, por exemplo dentro do `span` do "a partir de"), com um teste no `UiPrice` que confira o texto. Não mude os testes da loja por isso.

Se qualquer outro teste precisar mudar de asserção, pare e relate.

## Pergunta em aberto

A spec (7.2) chama a faixa de "Mais pedidos". Os itens dela são os que o dono marca como destaque (`featured`), não os mais pedidos de verdade: o título "Mais pedidos" afirmaria algo que o sistema não mede. A tarefa mantém "Destaques" até o usuário decidir; se ele escolher "Mais pedidos", a mudança entra aqui, com o L1 do `StorePage.products.test.ts` e o `section('Destaques')` do `StorePage.images.test.ts` na tabela acima.

## Fora do escopo

- O produto em camada (`loja/produto`) e o montador (`loja/montador-*`).
- A barra e a coluna do carrinho (`loja/carrinho`).
- Busca no cardápio (spec, 11).
- Apagar os apelidos `--ff-color-*` do `tokens.css` (`loja/aceite-balcao`).

## Ao terminar

Relatório da etapa 5: K1 a K12, um a um, com os números do K10. Os prints do K11, tirados com o Playwright do e2e contra o `npm run dev -w @foodflow/loja` (um script de uso único fora do repositório): diga onde estão os arquivos. Commit local, sem push.
