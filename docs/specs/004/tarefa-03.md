# T03 — Módulo `product-catalog`: rotas públicas, seed e doc do domínio

> Spec [004](../004-catalogo-geral.md): seções 9.1, 12 e D1 · Depende de: T01 e T02 · Modelo: Sonnet · Revisão Opus: não

## Objetivo

A loja passa a poder ler o catálogo de produtos e cotar um produto pela API. O `dev:seed` grava o cardápio de demonstração da seção 12. Ainda não há admin nem telas.

## Módulo de referência

[`modules/pizza-catalog`](../../../apps/api/src/modules/pizza-catalog/index.ts). Copie a forma, não o conteúdo:

| Pizza | Produto |
|---|---|
| `pizza-catalog.public.routes.ts` | `product-catalog.public.routes.ts` |
| `getPublicCatalog` e `quote` no service | `getPublicProductCatalog` e `quoteProduct` |
| `insertPizzaCatalog` e `loadActiveCatalog` | `insertProductCatalog` e `loadVisibleCatalog` |
| `toPublicCatalog` | `toPublicProductCatalog` |
| `seedPizzaCatalog` e `DEMO_PIZZA_SEED` | `seedProductCatalog` e `DEMO_PRODUCT_SEED` |
| `__tests__/fixtures.ts` (`pizzaStore`) | `__tests__/fixtures.ts` (`productStore`) |

## Arquivos

```
apps/api/src/modules/product-catalog/index.ts
apps/api/src/modules/product-catalog/product-catalog.public.routes.ts
apps/api/src/modules/product-catalog/product-catalog.service.ts
apps/api/src/modules/product-catalog/product-catalog.repository.ts
apps/api/src/modules/product-catalog/product-catalog.mapper.ts
apps/api/src/modules/product-catalog/product-catalog.seed.ts
apps/api/src/modules/product-catalog/__tests__/fixtures.ts
apps/api/src/modules/product-catalog/__tests__/product-catalog.public.test.ts
apps/api/src/modules/product-catalog/__tests__/product-catalog.isolation.test.ts
apps/api/src/modules/product-catalog/__tests__/product-catalog.seed.test.ts
apps/api/src/app.ts                       + registerProductCatalogPublicRoutes
apps/api/src/cli/dev-seed.ts              + produtos (ver "Seed")
apps/api/package.json                     + "@foodflow/product-pricing": "*"
apps/api/tsconfig.json                    + referência ao packages/product-pricing
docs/domains/produtos.md                  novo
docs/domains/catalogo.md                  uma linha apontando para produtos.md
package-lock.json
```

## Rotas (spec 9.1)

```ts
// product-catalog.public.routes.ts
route(app, { method: 'get', path: '/public/stores/by-host/:host/products/catalog', public: true },
  { params: PublicHostParams },
  async (c, { params }) => {
    const catalog = await getPublicProductCatalog(params.host);
    c.header('cache-control', 'public, max-age=10'); // só na resposta certa
    return c.json(catalog);
  });

// Sem originGuard: anônima e não grava nada (decisão 60).
route(app, { method: 'post', path: '/public/stores/by-host/:host/products/quote', public: true },
  { params: PublicHostParams, body: ProductItemInput },
  async (c, { params, body }) => {
    c.header('cache-control', 'no-store');
    return c.json(await quoteProduct(params.host, body));
  });
```

O service segue o da pizza: `resolvePublicTenant(host)` **antes** do `withTenant`, `loadVisibleCatalog` dentro dele, o mapper fora dele. No `quoteProduct`, o cálculo roda fora da transação, com o `toErrorDetails` da pizza (copie a função; não a exporte do módulo de pizza).

## Leitura: `loadVisibleCatalog` e o mapper

Uma consulta por tabela, em sequência, como o `loadActiveCatalog`. Todas filtram por `tenantId` e ordenam por `(sort, name)`, exceto as ligações, que ordenam por `sort`.

| Consulta | Filtro |
|---|---|
| categorias | `active` |
| produtos | `active`, com join na categoria `active` |
| variações | `active`, com join no produto `active` |
| grupos | `active` |
| opções | `active`, com join no grupo `active` |
| ligações | todas do tenant |

**O esgotado efetivo (D7) sai do SQL**, com o relógio do banco. Em cada tabela que tem esgotado, selecione:

```ts
sql<boolean>`${sql.ref(`${alias}.soldOut`)} and (${sql.ref(`${alias}.soldOutUntil`)} is null or ${sql.ref(`${alias}.soldOutUntil`)} > now())`.as('soldOutNow')
```

Se o Kysely reclamar do `sql.ref` com o alias, escreva o SQL de cada tabela por extenso. Não crie um helper genérico.

**O mapper aplica a D1**, nesta ordem:

1. Monta os grupos com as opções deles. Um grupo sem opção fica de fora.
2. Monta cada produto com as variações dele. Um produto sem variação fica de fora. `optionGroupIds` traz só os ids de grupos que sobraram no passo 1, na ordem das ligações.
3. Monta cada categoria com os produtos dela. Uma categoria sem produto fica de fora.
4. `optionGroups` da resposta traz só os grupos ligados a algum produto que sobrou, na ordem `(sort, name)` dos grupos.

O `soldOut` do produto é o dele próprio. "Todas as variações esgotadas" **não** marca o produto como esgotado: quem junta as duas coisas é o `isOrderable` (D6).

## Seed (spec 12)

```ts
export interface ProductCatalogSeed {
  categories: {
    name: string;
    active?: boolean;
    products: {
      name: string;
      description?: string;
      featured?: boolean;
      active?: boolean;
      variants: { name: string; priceCents: number; active?: boolean }[];
      groups?: string[]; // nomes de optionGroups, na ordem do produto
    }[];
  }[];
  optionGroups: {
    name: string;
    minSelect: number;
    maxSelect: number;
    active?: boolean;
    items: { name: string; priceCents: number; active?: boolean }[];
  }[];
}
```

O `DEMO_PRODUCT_SEED` traz exatamente a tabela da seção 12 (Refrigerantes: Coca-Cola em destaque e Guaraná; Sobremesas: Pudim com a Calda extra). A ordem no seed é a ordem de exibição (`sort` = índice). Nome de grupo desconhecido no seed é erro de programação: lance um `Error`, como o `idOf` da pizza.

`seedProductCatalog(tx, seed)` grava tudo e não faz nada se o tenant já tem alguma categoria.

**`dev-seed.ts`:** cada tenant de `TENANTS` ganha `products: DEMO_PRODUCT_SEED`, gravado depois da pizza. Quando o forno-alto já existe, o comando continua sem recriar nada, mas grava os produtos nos tenants de `TENANTS` que existem e não têm categoria. Assim, um banco local antigo também ganha os produtos. A mensagem passa a ser "O forno-alto já existe: só os produtos que faltavam foram gravados." quando gravou algo, e a de hoje quando não gravou nada.

O destaque da Calabresa **não** entra aqui: a coluna da pizza só é lida e gravada a partir da T06.

## Critérios de aceite

Os critérios A1 a A7 estão na [seção 14.2 da spec](../004-catalogo-geral.md). Os testes usam a mesma `createTestApp` e um `productStore(seed)` que grava pela `seedProductCatalog`. Para casos de esgotado, use um `UPDATE` direto no `withTenant` do teste. O admin ainda não existe.

**No `product-catalog.public.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| A1 | Três produtos que não aparecem: um inativo, um de categoria inativa e um com a única variação inativa | Nenhum dos três no catálogo |
| A2 | Categoria com todos os produtos inativos | Fora |
| A3 | Grupo inativo, e grupo ativo com todas as opções inativas, ligados a um produto visível | Fora de `optionGroups` e de `optionGroupIds` |
| A4 | Variação com `sold_out` e `sold_out_until` no passado · no futuro · nulo | `soldOut` `false` · `true` · `true` |
| A5 | Cotar Pudim + Chocolate | `200`, igual ao `quoteProduct` sobre o catálogo lido. `Cache-Control: no-store` |
| A5b | Cotar com uma variação esgotada | `422 variant_sold_out` |
| A6 | Host desconhecido · tenant suspenso | `404` nas duas rotas |
| P1 | O catálogo do `DEMO_PRODUCT_SEED` | Categorias, produtos, variações e grupos na ordem do seed. `Cache-Control: public, max-age=10` |
| P2 | Sem o parse do Zod, nenhum campo além do `PublicProductCatalog` | Como o teste "não tem nenhum campo fora" da pizza |
| P3 | Loja sem produtos | `{ categories: [], optionGroups: [] }` |
| P4 | Cotação: nada é gravado | A contagem das 7 tabelas não muda |

**No `product-catalog.isolation.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| A7 | Duas lojas com o mesmo seed. Cotar um produto do tenant B pelo host do A | `422 product_not_found` |
| A7b | O catálogo do A | Não traz nenhum id do B |

**No `product-catalog.seed.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| S1 | `seedProductCatalog` duas vezes no mesmo tenant | As contagens não mudam na segunda |
| S2 | Grupo desconhecido no seed | Lança `Error` |
| S3 | `devSeed` com o forno-alto já existente e sem produtos | Grava os produtos nos dois tenants; uma segunda chamada não grava nada |

**Mais:**

- `npm run e2e` verde, com o E2 e o E3 sem mudança.
- Todos os testes atuais passam sem mudança.

## Doc do domínio

Crie `docs/domains/produtos.md` no molde do [`catalogo.md`](../../domains/catalogo.md), só com o que existe depois desta tarefa:

- conceitos;
- onde está cada coisa;
- a D1;
- as duas rotas públicas;
- o seed;
- os testes.

Diga que o admin chega na T04 e na T05. No `catalogo.md`, acrescente uma linha no topo: "Produtos que não são pizza: [`produtos.md`](produtos.md)."

## Fora do escopo

- Rotas do admin: T04 e T05.
- Esgotado e destaque na pizza, e a rota de disponibilidade: T06.
- `store-core` e as telas: T07 e T08.

## Ao terminar

Relatório da etapa 5: os critérios A1 a A7, P1 a P4 e S1 a S3, um a um, a saída do e2e e qualquer desvio, com o motivo. Commit local, sem push.
