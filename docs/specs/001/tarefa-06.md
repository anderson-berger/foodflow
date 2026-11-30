# T06 — Base da loja para o catálogo de pizza

> Spec 001: seção 10, 001c ("Tema", itens 1 e 6), seções 6.1 e 8, decisão 63 · Spec 000: 10.7, T11, T13 · Depende de: T02, T03 · Revisão Opus: não

## Objetivo

A loja tem tudo de que as telas da 001c precisam, sem nenhuma tela nova: as duas chamadas públicas de pizza no api-client, o Pinia, a store que carrega loja e catálogo uma vez, a store do carrinho em memória, a cor de cada sabor e o tema único.

## Arquivos

```
packages/api-client/src/public.ts                + getPizzaCatalog(host), quotePizza(host, input)
packages/api-client/__tests__/endpoints.test.ts  + um sucesso e um erro por função nova, com o clientReturning de fake-fetch.ts
apps/loja/package.json                           + "pinia" (mesma versão do admin), "@foodflow/pizza-pricing": "*"
apps/loja/quasar.config.ts                       nada de boot novo; o Quasar acha src/stores/index.ts sozinho
apps/loja/src/stores/index.ts                    copiar o do admin
apps/loja/src/stores/storefront.ts               useStorefrontStore
apps/loja/src/stores/cart.ts                     useCartStore
apps/loja/src/modules/pizza-builder/colors.ts    flavorColor(flavor, index)
apps/loja/src/modules/pizza-builder/format.ts    formatCents(cents) → "R$ 49,90"
apps/loja/src/css/tokens.css                     paleta do Forno Alto + paleta de reserva dos sabores
apps/loja/src/__tests__/catalog-fixture.ts      DEMO_CATALOG: o seed da 7.1 como PublicPizzaCatalog, com UUIDs fixos;
                                                 FORNO_ALTO_STORE: um PublicStore com uma unidade aberta
apps/loja/src/__tests__/helpers.ts               fakeApi, mountPage, settle, all, get, text (abaixo)
apps/loja/src/__tests__/storefront.test.ts
apps/loja/src/__tests__/cart.test.ts
apps/loja/src/__tests__/colors.test.ts
package-lock.json                                regenerado DENTRO do devcontainer
```

## api-client

No mesmo molde de `getStoreByHost`:

```ts
getPizzaCatalog: (host: string) =>
  request(`/public/stores/by-host/${encodeURIComponent(host)}/pizza/catalog`, PublicPizzaCatalog),
quotePizza: (host: string, input: PizzaItemInput) =>
  request(`/public/stores/by-host/${encodeURIComponent(host)}/pizza/quote`, PizzaQuote, { method: 'POST', body: input }),
```

Use a forma de `POST` com corpo que o `http.ts` já tem (veja o `createUnit`). Um `422` vira `ApiError` com o `code` da 6.5, como os outros erros.

## `useStorefrontStore` (Pinia, setup store)

```ts
state:   store: PublicStore | null, catalog: PublicPizzaCatalog | null,
         status: 'idle' | 'loading' | 'ready' | 'not-found' | 'error'
actions: load()           // getStoreByHost e getPizzaCatalog em paralelo, com location.hostname; não refaz se já está 'ready'
         reloadCatalog()  // só o catálogo; usado pelo Adicionar (T10)
```

- `404` em qualquer uma das duas → `not-found`; outro erro → `error`.
- O host é sempre `location.hostname` (10.7 da 000).

## `useCartStore` (Pinia, setup store, só em memória)

```ts
interface CartItem { id: string; sizeName: string; quote: PizzaQuote }   // id: crypto.randomUUID()
state:   items: CartItem[]
getters: count (número de itens), totalCents (soma de quote.totalCents)
actions: add(sizeName, quote), remove(id)
```

`count` é o número de itens da lista (a quantidade é sempre 1 nesta fatia).

## Cores

- **`tokens.css`:** troque a paleta pela do Forno Alto no mockup (páginas 1 e 2): primária terracota, fundo creme, cabeçalho em creme mais escuro, texto quase preto, botão escuro das abas, anel da massa. Mantenha os nomes das variáveis que já existem e acrescente as que faltarem com o prefixo `--ff-color-`. Acrescente `--ff-flavor-fallback-1` a `--ff-flavor-fallback-8`, oito cores distintas entre si e da primária.
- **`flavorColor(flavor, index)`:** devolve `flavor.color` se houver; senão, `var(--ff-flavor-fallback-N)`, com `N = index % 8 + 1`, em que `index` é a posição do sabor no `catalog.flavors`. O resultado vai direto em `style`/`fill`. Como a cor vem do dado, o `tools/lint/colors.ts` não reclama.

## Apoio aos testes da loja (`catalog-fixture.ts` e `helpers.ts`)

A T07, a T08, a T09 e a T10 usam estes dois arquivos; nenhuma delas cria outro fixture de catálogo nem outro jeito de montar página.

- **`DEMO_CATALOG`:** os dados da 7.1, literais, já no formato do `GET .../pizza/catalog` (listas na ordem da 7.1, só itens ativos, `settings` padrão). Exporte também constantes com os ids que os testes usam (`SIZE.media`, `FLAVOR.calabresa`, `ITEM.catupiry`…). Para variar (regra `average`, `allowMixedCategories = false`), o teste faz `structuredClone(DEMO_CATALOG)` e altera a cópia.
- **`fakeApi(routes)`:** instala com `vi.stubGlobal('fetch', ...)` um fetch falso que responde **pela URL**, e não pela ordem das chamadas, porque a loja chama loja e catálogo em paralelo. `routes` mapeia o fim do caminho (`'/by-host/forno-alto.loja.localhost'`, `'/pizza/catalog'`, `'/pizza/quote'`) para uma função que devolve a `Response`. URL sem rota → falha o teste. Devolve o `vi.fn()` para inspecionar as chamadas.
- **`mountPage(component, { path = '/' })`:** monta com Quasar, um Pinia novo (`createPinia()`) e um router com `createMemoryHistory()` e as `routes` reais da loja, navega para `path`, espera o router ficar pronto e chama `settle()`. Devolve `{ app, router }`.
- **`settle`, `all`, `get`, `text`:** mova do `StorePage.test.ts` para cá, sem mudar o comportamento, e faça o `StorePage.test.ts` importar daqui. A verificação de `console.warn` no `afterEach` continua.

## Critérios de aceite

- `endpoints.test.ts`: as duas URLs, com o host codificado; o `quotePizza` envia `POST` com o corpo em JSON; um `422 flavor_not_found` vira `ApiError` com esse `code`.
- `storefront.test.ts` (com `fakeApi` e `DEMO_CATALOG`): `load()` chama as duas rotas com `forno-alto.loja.localhost`, sem porta; um segundo `load()` não chama de novo; `404` no catálogo → `not-found`; `reloadCatalog()` troca só o catálogo.
- `cart.test.ts`: `add` duas vezes → `count` 2 e `totalCents` somado; `remove` tira só o item certo.
- `colors.test.ts`: sabor com cor → a cor; sem cor no índice 9 → `var(--ff-flavor-fallback-2)`.
- `npm run lint` verde (nenhuma cor literal fora de `tokens.css`) e `StorePage.test.ts` verde, mudando só os imports para `helpers.ts`.

## Fora do escopo

Telas (T07 a T10). A `StorePage` ainda não usa as stores nesta tarefa.
