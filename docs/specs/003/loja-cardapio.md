# `loja/cardapio` — O cardápio da loja no Balcão

> Spec [003](../003-loja-standard.md) v2: seções 7.1 e 7.2 · Decisões 124 e 127 · Depende de: `loja/topo-loja` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/loja-cardapio` · Commit: `feat(loja): cardápio no Balcão (loja/cardapio)`
> Escrita contra a `main` em `6451801` (PR #108), antes da `loja/topo-loja`. Na etapa 3, confira o `StorePage.vue` como a `loja/topo-loja` o deixou: o invólucro do corpo com 640 px é dela.

## Objetivo

Trocar o corpo da página da loja pelo Balcão: abas de categoria fixas, que marcam a seção visível e levam a ela; os destaques em faixa rolável; as seções de pizzas e de produtos com o `UiProductCard`; o skeleton no lugar do spinner; e "Nossas unidades" com os tokens novos.

O topo é da `loja/topo-loja`. A barra e a coluna do carrinho são da `loja/carrinho`: aqui o corpo continua numa coluna só, até 1200 px.

## Arquivos

```
apps/loja/src/pages/StorePage.vue                                 o corpo, o skeleton e "Nossas unidades"
apps/loja/src/modules/products/components/CategoryTabs.vue        novo: as abas
apps/loja/src/modules/products/components/useActiveSection.ts     novo: a seção visível (IntersectionObserver)
apps/loja/src/modules/products/components/FeaturedList.vue        refeito: faixa rolável com o UiProductCard
apps/loja/src/modules/products/components/ProductSection.vue      refeito: grade de UiProductCard
apps/loja/src/modules/pizza-builder/components/FlavorMenuList.vue refeito: seções de sabores com o UiProductCard
apps/loja/src/modules/pizza-builder/components/BuilderBanner.vue  refeito no Balcão
apps/loja/src/modules/products/components/ProductCard.vue         apagado
apps/loja/src/components/SoldOutBadge.vue                         fica (o montador e o ProductDialog ainda usam)
apps/loja/src/ui/UiProductCard.vue                                prop nova: to
apps/loja/src/ui/UiBadge.vue                                      tipo novo: tier
apps/loja/src/__tests__/ui/UiCards.test.ts                        os testes do to
apps/loja/src/__tests__/ui/UiDisplay.test.ts                      o teste do tier
apps/loja/src/__tests__/StorePage.test.ts                         ver "Testes que mudam"
apps/loja/src/__tests__/StorePage.products.test.ts                ver "Testes que mudam"
apps/loja/src/__tests__/StorePage.images.test.ts                  ver "Testes que mudam"
apps/loja/src/__tests__/StorePage.cardapio.test.ts                novo: abas e skeleton
```

As regras da `loja/componentes-base` ("Regras para todos os componentes") valem aqui. Nas telas, nenhum `q-btn`, `q-card`, `q-tabs` ou `q-spinner` novo.

## Mudanças nos componentes

**`UiProductCard` ganha `to?: RouteLocationRaw`.** Com `to` e sem `unavailable`, a raiz é um `RouterLink` (`<a>`), com a mesma aparência; sem `to`, ou com `unavailable`, continua `<button>` com `aria-disabled`. O `select` só é emitido no `<button>`. O nome acessível continua sendo só o nome (`aria-labelledby`). Teste novo em `UiCards.test.ts`: com `to`, é `a` com o `href`; com `to` e `unavailable`, é `button` com `aria-disabled="true"` e sem `href`.

Sem `priceCents`, o card não mostra o preço (teste novo, no mesmo arquivo).

**`UiBadge` ganha `kind="tier"`** para a faixa do sabor (`ESPECIAL`, `PREMIUM`, que vem do `tierBadge`): fundo `primary-soft`, texto `ink`. Teste novo em `UiDisplay.test.ts`, como os outros tipos.

## A estrutura do corpo

```
<nav aria-label="Categorias">                     CategoryTabs: fixa no topo ao rolar
  <UiChip mode="nav" :active> Pizzas </UiChip> …  uma por seção, na ordem da página
</nav>
<section aria-labelledby="featured-title">         FeaturedList (só com destaque)
  <h2 id="featured-title">Destaques</h2>
  <ul> faixa rolável de UiProductCard layout="column" </ul>
</section>
<BuilderBanner />                                  (só com tamanho ativo)
<section aria-labelledby="category-savory">        FlavorMenuList: Pizzas e Pizzas doces
  <h2>Pizzas</h2>
  <ul> <li> UiProductCard to="/montar?sabor=…" </li> </ul>
</section>
<section aria-labelledby="category-<id>">          ProductSection: uma por categoria de produto
  <h2>Refrigerantes</h2>
  <ul> <li> UiProductCard @select </li> </ul>
</section>
<section aria-labelledby="units-title">            Nossas unidades
```

Todas as seções do cardápio passam a ter `aria-labelledby` (o `FlavorMenuList` hoje não tem): as abas e os testes as acham pelo título.

## As abas

- Uma aba por seção do cardápio, com o título dela: "Destaques" (se houver), "Pizzas", "Pizzas doces", as categorias de produto. Sem aba para o banner nem para "Nossas unidades".
- `position: sticky; top: 0`, fundo `background`, borda de baixo `line`, rolagem horizontal sem barra visível. Altura 60 px (chip de 44 px e 8 px em cima e embaixo).
- **Tocar** numa aba rola até a seção (`scrollIntoView({ behavior: 'smooth', block: 'start' })`, com `scroll-margin-top` de 72 px nas seções, para o título não ficar sob as abas) e a marca como ativa.
- **Rolar** a página marca a seção visível: `useActiveSection(ids)` observa os `h2` das seções com um `IntersectionObserver` (`rootMargin: '-72px 0px -60% 0px'`) e devolve o id da primeira seção cuja área de cima está visível. A aba ativa entra na área visível da faixa (`scrollIntoView({ inline: 'nearest', block: 'nearest' })` só na faixa).
- Sem `IntersectionObserver` (jsdom), o composable devolve a primeira seção e não quebra. Nos testes, um `IntersectionObserver` falso em `StorePage.cardapio.test.ts` dispara a entrada.
- A aba ativa usa `aria-current="true"` (o `UiChip mode="nav"` já faz).
- Com menos de duas seções no cardápio, a barra de abas não aparece.

## Os cards

| Onde | Celular (< 1024 px) | Desktop (≥ 1024 px) |
|---|---|---|
| Seções (pizzas e produtos) | Lista de `UiProductCard layout="row"`, um por linha, 12 px entre eles | Grade de `layout="column"` com 3 colunas (2 quando a `loja/carrinho` puser a coluna lateral), 16 px de vão |
| Destaques | Faixa rolável (`scroll-snap-type: x mandatory`) de `layout="column"`, 160 px de largura cada | A mesma faixa, 220 px cada |

**Sabor (pizza):** `name`, `description`, `priceCents` = `fromPriceCents`, `from` sempre (o preço muda com o tamanho), `to` = `{ path: '/montar', query: { sabor: id } }`, `badge` = `{ kind: 'tier', text }` quando o `tierBadge` devolver texto, `unavailable` = "Esgotado hoje" quando `soldOut`, `photoTone="pizza"`. Sem foto: no slot `media`, o `PizzaDrawing` com uma fatia na cor do sabor (`flavorColor`) e `label` vazio (decorativo: `aria-hidden` no invólucro). Um sabor sem preço (`fromPriceCents` nulo) continua na lista sem preço, como hoje: para isso, o `priceCents` do `UiProductCard` passa a ser opcional, e sem ele o `UiPrice` não aparece.

**Produto:** `name`, `description`, `priceCents` = `productFromPriceCents`, `from` quando houver mais de uma variação disponível, `photoTone` pela categoria (`drink` para bebidas não existe no catálogo: use `pizza` para tudo, menos as categorias cujo nome contém "bebida", "refrigerante", "suco" ou "cerveja", que usam `drink`, e "sobremesa" ou "doce", que usam `sweet`; a regra fica numa função pura `photoToneOf(name)` em `modules/products/`, com teste), `unavailable` = "Esgotado hoje" quando `!isOrderable`, `@select` abre o `ProductDialog` como hoje.

**Destaques:** os mesmos cards, na ordem do `featuredItems`. Destaque com `badge` `{ kind: 'popular', text: 'Destaque' }`, a menos que o card já tenha o `unavailable`.

## Banner, unidades e skeleton

- **`BuilderBanner`:** fundo `primary`, texto `on-primary`, raio `lg`, título "Monte sua pizza" em `--ff-font-display` 700 22/28, o texto de hoje em 14/20, `symRoundedChevronRight` à direita. Continua `<a href="/montar">`.
- **"Nossas unidades":** mesmo conteúdo e mesma estrutura (`li.unit`, `h2` por unidade, o link `tel:`); os `--ff-color-*` trocam pelos tokens do Balcão (`surface`, `line`, `ink-2`); o selo "Aberta agora" / "Fechada" vira `UiStatus` (`:open="unit.isOpen"`, mesmo texto).
- **Carregando** (`idle` e `loading`): no lugar do `q-spinner`, o esqueleto da página no formato final: um bloco de 144 px (a capa), três `UiProductCardSkeleton` no layout da largura e o contêiner com `aria-busy="true"` e `aria-label="Carregando"`.
- Sai o limite de 640 px do corpo: o conteúdo vai até 1200 px.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| C1 | Loja com destaques, pizzas e produtos | `nav` "Categorias" com uma aba por seção, na ordem dos `h2` do cardápio |
| C2 | Tocar na aba "Refrigerantes" | `scrollIntoView` chamado na seção; a aba fica com `aria-current="true"` |
| C3 | O observador falso marca "Sobremesas" visível | A aba "Sobremesas" fica com `aria-current="true"`, e só ela |
| C4 | Cardápio com uma seção só | Sem o `nav` "Categorias" |
| C5 | Sabor | É um `a` para `/montar?sabor=<id>` com o nome, a faixa (`ESPECIAL`) e "a partir de" |
| C6 | Sabor esgotado | `button` com `aria-disabled="true"`, "Esgotado hoje", sem `href`; clicar não navega |
| C7 | Produto esgotado | `button` com `aria-disabled="true"`; clicar não abre o diálogo |
| C8 | Sabor sem foto · com foto | `svg` do desenho no card, sem `img` · `img` com o `src` e `alt=""` |
| C9 | Carregando | `[aria-busy="true"]` com três skeletons; nenhum `q-spinner` |
| C10 | `photoToneOf` | "Refrigerantes" → `drink`; "Sobremesas" → `sweet`; "Lanches" → `pizza` |
| C11 | `grep -rn "\-\-ff-color-\|q-btn\|q-spinner\|q-tabs" apps/loja/src/pages/StorePage.vue apps/loja/src/modules/products apps/loja/src/modules/pizza-builder/components/{FlavorMenuList,BuilderBanner}.vue` | Nada, a não ser o que o `ProductDialog.vue` ainda tem (é da `loja/produto`) |
| C12 | `npm run build && npm run perf:size` | Passa; diga o JS da primeira carga antes e depois |
| C13 | Prints da `forno-alto` do `dev:seed` em 360 px e 1280 px: o topo da lista, uma seção de pizzas, a de produtos e o carregando | Conferidos pelo usuário na etapa 5 |
| C14 | `npm test` e `npm run e2e` | Passam, só com as mudanças de "Testes que mudam" |

Testes por papel, nome acessível e atributo `aria-*`. Nenhum teste sem asserção nem `console.*`.

### Testes que mudam

Só estes, e só a busca ou o atributo: o que cada um confere continua igual.

| Arquivo | Caso | Mudança | Por quê |
|---|---|---|---|
| `StorePage.products.test.ts` | L2 | `card!.hasAttribute('disabled')` → `card!.getAttribute('aria-disabled') === 'true'` | O `UiProductCard` usa `aria-disabled`, para continuar focável com o motivo |
| `StorePage.products.test.ts` | L1 · `cardIn` | `querySelectorAll('button')` → `querySelectorAll('a, button')` filtrando os que estão dentro de `li` | O destaque de sabor vira link; o "a partir de" ainda é contado só nos cards |
| `StorePage.test.ts` | "mostra o banner e os sabores" | `headings('h3')` → os nomes dos cards das seções "Pizzas" e "Pizzas doces" (o `[id]` do `aria-labelledby` de cada card) | O nome do card não é `h3`: um título dentro de botão não é HTML válido, e o card é o mesmo para link e botão |
| `StorePage.test.ts` | "catálogo vazio" | `all('h3')` → nenhum card na página | Idem |
| `StorePage.test.ts` | "cada sabor abre o montador" | `text(link)` continua com nome, `ESPECIAL` e "a partir de R$ 39,90"; se o `UiPrice` escrever "a partir de" em outro formato, ajuste só a busca do texto | O preço é do `UiPrice` |
| `StorePage.images.test.ts` | os casos de sabor | `.flavor__dot` → `svg` (o desenho no slot `media`) | A bolinha de cor vira o desenho da pizza (spec, 7.1) |
| `StorePage.images.test.ts` | `cards(title)` | `all('button', …)` → `all('a, button', …)` dentro de `li` | Idem ao `cardIn` |

Se qualquer outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- O topo (`loja/topo-loja`).
- O `ProductDialog` (`loja/produto`).
- A barra do carrinho, a coluna lateral e a grade de 2 colunas ao lado dela (`loja/carrinho`).
- Busca no cardápio.

## Ao terminar

Relatório da etapa 5: C1 a C14, um a um, com os números do C12. Os prints do C13, tirados com o Playwright do e2e contra o `npm run dev -w @foodflow/loja` (script de uso único fora do repositório): diga onde estão os arquivos. Commit local, sem push.
