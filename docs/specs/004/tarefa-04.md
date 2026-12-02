# T04 — Admin na API: categorias, produtos, variações, ordem e limites

> Spec [004](../004-catalogo-geral.md): seções 8 (admin), 9.2, D2, D10, D11 · Depende de: T03 · Modelo: Sonnet · **Revisão Opus: sim**

## Objetivo

O dono e o gerente passam a poder criar, editar, ativar e desativar, e ordenar categorias, produtos e variações pela API. A T05 faz o mesmo com os grupos e as opções. Esta tarefa já lê os grupos, para o `GET /catalog` sair com a forma final.

Ainda não há tela: o admin chega na T09.

## Módulo de referência

O admin de [`pizza-catalog`](../../../apps/api/src/modules/pizza-catalog/pizza-catalog.routes.ts):

| Pizza | Aqui |
|---|---|
| `pizza-catalog.routes.ts` | `product-catalog.routes.ts` |
| `getStaffCatalog`, `createSize` e `updateSize` no service | `getStaffProductCatalog`, `createCategory`… no mesmo service da T03 |
| `staleOrMissing`, `assertBelowLimit` e `CATALOG_LIMIT` | Cópias locais. Não exporte do módulo de pizza |
| `lockCatalog` e `lockTenantCatalog` | `lockProductCatalog`, com a chave `product-catalog:<tenantId>` |
| `toStaffCatalog`, `loadFullCatalog` | `toStaffProductCatalog`, `loadFullProductCatalog` |
| `__tests__/pizza-catalog.routes.test.ts` (matriz Z2) | `__tests__/product-catalog.routes.test.ts` |
| `staffSetup` e `fullCatalogOf` nos fixtures | `productStaffSetup` e `fullProductCatalogOf` |

## Arquivos

```
packages/contracts/src/product.ts                         + seção "Admin" (abaixo)
packages/contracts/test/product.test.ts                   + casos dos inputs
apps/api/src/modules/product-catalog/product-catalog.routes.ts        novo
apps/api/src/modules/product-catalog/product-catalog.lock.ts          novo
apps/api/src/modules/product-catalog/product-catalog.service.ts       + admin
apps/api/src/modules/product-catalog/product-catalog.repository.ts    + admin
apps/api/src/modules/product-catalog/product-catalog.mapper.ts        + staff
apps/api/src/modules/product-catalog/index.ts                         + registerProductCatalogRoutes
apps/api/src/modules/product-catalog/__tests__/fixtures.ts            + productStaffSetup, fullProductCatalogOf
apps/api/src/modules/product-catalog/__tests__/product-catalog.routes.test.ts           novo
apps/api/src/modules/product-catalog/__tests__/product-catalog.products.test.ts         novo
apps/api/src/modules/product-catalog/__tests__/product-catalog.order.test.ts            novo
apps/api/src/modules/product-catalog/__tests__/product-catalog.staff-isolation.test.ts  novo
apps/api/src/app.ts                                       + registerProductCatalogRoutes
docs/domains/produtos.md                                  + seção do admin
```

## Contratos (seção "Admin" do `product.ts`)

Use os mesmos helpers do `pizza.ts`: `text(max)`, `timestamps`, `version`, `hasChanges` e `NOTHING_TO_CHANGE`. Copie-os para o `product.ts`, sem exportar, como o `pizza.ts` faz.

**`sort` não entra em nenhum input.** A ordem só muda pelos `PUT …/order` (D10). Ao criar, o item vai para o fim da lista dele, com `sort` = maior `sort` da lista + 1, ou 0 se a lista estiver vazia.

```ts
/** Esgotado efetivo (D7). until null com soldOut = até reativar. */
export const Availability = z.object({ soldOut: z.boolean(), until: z.iso.datetime().nullable() });

export const ProductCategory = z.object({
  id: z.uuid(), name: z.string(), sort: z.number().int(), active: z.boolean(), version, ...timestamps,
});

export const ProductVariant = z.object({
  id: z.uuid(), productId: z.uuid(), name: z.string(), priceCents: cents,
  sort: z.number().int(), active: z.boolean(), availability: Availability, version, ...timestamps,
});

export const Product = z.object({
  id: z.uuid(), categoryId: z.uuid(), name: z.string(), description: z.string(),
  featured: z.boolean(), sort: z.number().int(), active: z.boolean(), availability: Availability,
  variants: z.array(ProductVariant),        // todas, por (sort, name)
  optionGroupIds: z.array(z.uuid()),        // pela ordem da ligação
  version, ...timestamps,
});

export const ProductOptionItem = z.object({
  id: z.uuid(), groupId: z.uuid(), name: z.string(), priceCents: cents,
  sort: z.number().int(), active: z.boolean(), availability: Availability, version, ...timestamps,
});

export const ProductOptionGroup = z.object({
  id: z.uuid(), name: z.string(), minSelect: z.number().int(), maxSelect: z.number().int(),
  sort: z.number().int(), active: z.boolean(), items: z.array(ProductOptionItem), version, ...timestamps,
});

/** Tudo do tenant, inativos inclusive. Listas por (sort, name). */
export const StaffProductCatalog = z.object({
  categories: z.array(ProductCategory),
  products: z.array(Product),               // por categoria (sort da categoria), depois (sort, name)
  optionGroups: z.array(ProductOptionGroup),
});

const priceCents = cents.max(1_000_000);
const VariantFields = z.object({ name: text(40), priceCents });

export const CreateProductCategoryInput = z.object({ name: text(40) });
export const UpdateProductCategoryInput = z
  .object({ version: inputVersion, name: text(40).optional(), active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);

export const CreateProductInput = z.object({
  categoryId: z.uuid(),
  name: text(60),
  description: z.string().trim().max(300).default(''),
  featured: z.boolean().default(false),
  variants: z.array(VariantFields).min(1).max(10),   // nascem ativas, na ordem enviada
});
export const UpdateProductInput = z
  .object({
    version: inputVersion,
    categoryId: z.uuid().optional(),
    name: text(60).optional(),
    description: z.string().trim().max(300).optional(),
    featured: z.boolean().optional(),
    active: z.boolean().optional(),
  })
  .refine(hasChanges, NOTHING_TO_CHANGE);

export const CreateProductVariantInput = VariantFields;
export const UpdateProductVariantInput = VariantFields.partial()
  .extend({ version: inputVersion, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);

export const ReorderInput = z.object({
  ids: z.array(z.uuid()).min(1).max(200)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Id repetido' }),
});

export const CategoryIdParams = z.object({ categoryId: z.uuid() });
export const ProductIdParams = z.object({ productId: z.uuid() });
export const VariantIdParams = z.object({ variantId: z.uuid() });
```

Exporte também o `type` de cada um, como no `pizza.ts`.

## Rotas

Todas ficam em `/staff/products`. Os `GET` pedem `catalog.read`, e o resto pede `catalog.manage`.

| Rota | Sucesso | Regras |
|---|---|---|
| `GET /catalog` | 200 `StaffProductCatalog` | O `availability` vem do mesmo SQL de esgotado efetivo da T03 (`until` é o `sold_out_until` quando o efetivo é `true`, e `null` quando é `false`) |
| `POST /categories` | 201 `ProductCategory` | Limite de 200 |
| `PATCH /categories/:categoryId` | 200 | `version`. Desativar a categoria não mexe nos produtos dela |
| `PUT /categories/order` | 200 `ProductCategory[]` | D10, com todas as categorias do tenant |
| `POST /products` | 201 `Product` | `categoryId` do tenant, senão `422 category_not_found`. Limite de 200 produtos. As variações são gravadas na mesma transação, com `sort` 0..n−1 |
| `PATCH /products/:productId` | 200 `Product` | `version`. Trocar de categoria: confere a categoria (`422 category_not_found`) e põe o produto no fim da nova. `active: true` num produto inativo sem variação ativa → `422 product_without_variant` |
| `PUT /categories/:categoryId/products/order` | 200 `Product[]` | D10, com os produtos daquela categoria. Categoria inexistente → `404` |
| `POST /products/:productId/variants` | 201 `ProductVariant` | Produto inexistente → `404`. 10 variações no produto, contando as inativas → `422 catalog_limit_reached` |
| `PATCH /variants/:variantId` | 200 `ProductVariant` | `version`. `active: false` na última variação ativa de um produto **ativo** → `422 product_without_variant` |
| `PUT /products/:productId/variants/order` | 200 `ProductVariant[]` | D10, com as variações daquele produto. Produto inexistente → `404` |

**Trava:** pegue o `lockProductCatalog(tx)` no começo da transação em toda gravação que cria (por causa do limite), que ativa ou desativa produto ou variação (por causa da D2) e que reordena. Os `PATCH` que só mudam nome, descrição, preço ou destaque não precisam dela.

**Reordenar (D10):**

- Leia os ids da lista dentro da transação, depois da trava. Se o conjunto enviado não for **exatamente** o conjunto gravado (falta um, sobra um, ou um é de outro tenant), responda `422 order_mismatch`.
- Grave `sort = posição` com um `UPDATE` por id. Não mexa no `version`. Atualize o `updated_at`.
- Devolva a lista na ordem nova.

**`version`:** a mesma regra do `staleOrMissing` da pizza: nenhuma linha mudou e o registro existe → `409`; não existe → `404`. Criar uma variação não sobe o `version` do produto.

## Critérios de aceite

Os critérios A8 a A13, A16 a A18 e A21 estão na [seção 14.2 da spec](../004-catalogo-geral.md). Os testes de banco usam o `productStaffSetup(role)`, que cria a loja com o `DEMO_PRODUCT_SEED` e um membro logado.

**`product-catalog.routes.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| A8 | Matriz papel × rota, para todas as rotas de `/staff/products`, no molde do Z2 da pizza. Inclui o teste "a matriz cobre todas as rotas" | Quem tem a permissão recebe o sucesso da tabela; os outros, `403` |
| R1 | Sem cookie | `401` |
| R2 | `GET /catalog` sem o parse do Zod | Nenhum campo fora do `StaffProductCatalog` (o teste de chaves da pizza) |

**`product-catalog.products.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| A9 | `POST /products` com `variants: []` | `400` |
| A10 | Desativar a única variação ativa do Pudim (produto ativo) | `422 product_without_variant`. Com o produto inativo, aceita |
| A10b | Ativar um produto inativo cujas variações estão todas inativas | `422 product_without_variant` |
| A11 | 11ª variação | `422 catalog_limit_reached` |
| A12 | 201º produto (insira 200 direto no banco antes) | `422 catalog_limit_reached` |
| A12b | 201ª categoria | `422 catalog_limit_reached` |
| A13 | `categoryId` de outro tenant, no `POST` e no `PATCH` | `422 category_not_found` |
| A18 | `PATCH` com `version` antigo, em categoria, produto e variação | `409 version_conflict` |
| P1 | Criar uma categoria e um produto com duas variações | `201`. O produto vai para o fim da categoria, e as variações ficam com `sort` 0 e 1 |
| P2 | Trocar o Guaraná de categoria | Fica no fim da nova, e a antiga não muda de ordem |
| P3 | O produto criado aparece no catálogo **público** | Sim, com as duas variações |
| P4 | Criar uma variação | O `version` do produto não muda |
| P5 | Desativar a variação 2 L da Coca-Cola | Aceita (ainda há a lata ativa) |

**`product-catalog.order.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| A16 | Reordenar categorias com um id a menos · um a mais · um de outro tenant | `422 order_mismatch` nos três |
| A17 | Inverter as duas categorias do seed | `sort` = posição, `version` igual, e o catálogo público sai na ordem nova |
| O1 | Reordenar os produtos de Refrigerantes e as variações da Coca-Cola | Mesmo efeito do A17 em cada lista |
| O2 | Ordem dos produtos de uma categoria inexistente | `404` |
| O3 | `ids` com repetição | `400` |

**`product-catalog.staff-isolation.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| A21 | `PATCH` de categoria, produto e variação com o id de outro tenant na URL · `PUT` de ordem dos produtos com a categoria de outro tenant | `404` |
| I1 | `GET /catalog` de um tenant | Nenhum id do outro |

**Contratos (`product.test.ts`):**

| # | Caso | Esperado |
|---|---|---|
| C6 | `UpdateProductInput` só com `version` | Recusado ("Nada para alterar") |
| C7 | `CreateProductInput` com 11 variações | Recusado |
| C8 | `CreateProductInput` sem `description` e sem `featured` | `''` e `false` |
| C9 | `UpdateProductVariantInput` com `priceCents` 1.000.001 | Recusado |

**Mais:**

- Todos os testes atuais passam sem mudança.
- O `docs/domains/produtos.md` ganha a seção do admin: as rotas, a D2, a D10, a D11 e a trava.

## Fora do escopo

- Grupos, opções e a ligação produto–grupo (gravação): T05.
- Esgotado e destaque: a gravação vem na T06. Aqui o `featured` do produto já é gravável pelo `PATCH`, e o `availability` só é lido.
- Cliente HTTP do admin (`api-client`) e telas: T09.

## Ao terminar

Relatório da etapa 5: os critérios A8 a A13 (com A10b e A12b), A16 a A18, A21, R1, R2, P1 a P5, O1 a O3, I1 e C6 a C9, um a um, e qualquer desvio, com o motivo. Commit local, sem push.
