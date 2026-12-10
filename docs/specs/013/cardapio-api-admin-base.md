# `cardapio/api-admin-base`: módulo `menu`, grades, tamanhos, faixas, categorias e ingredientes

> Spec [013](../013-cardapio-unificado.md): seções 4.1, 4.2, 4.4, 5 (regras da API), 6 (admin) e 7, e as decisões 170, 171 e 174. Critérios: C3, e C7 na parte da API.
> Depende de: `cardapio/migration` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/cardapio-api-admin-base` · Commit: `feat(menu): módulo menu com grades, tamanhos, faixas, categorias e ingredientes (cardapio/api-admin-base)`
> Escrita junto com a `cardapio/migration`, contra a `main` em `bfb842b`.

## Objetivo

Criar o módulo `menu` na API e a parte do cadastro que não depende de produto:
- grades de tamanhos;
- tamanhos;
- faixas;
- categorias;
- ingredientes.

Cada um com contratos, rotas, trava, preços completos e `api-client`.

Produtos, variações e foto ficam para a `cardapio/api-admin-produtos`. Grupos, opções, ligações e o modelo de pizzaria ficam para a `cardapio/api-admin-opcoes`. As rotas públicas ficam para a `cardapio/api-publica`.

O cardápio antigo não muda.

## Moldes

Copie a forma, não a regra:
- `apps/api/src/modules/product-catalog/`: arquivos, `route(...)`, `serviceContext`, `withTenant`, `version` e conflito, reordenar e os testes em `__tests__/`.
- `apps/api/src/modules/pizza-catalog/`: preços por tamanho, ativar tamanho e `pizza-catalog.prices.ts`.
- `packages/api-client/src/products-staff.ts`: o cliente.

## Arquivos

```
packages/contracts/src/menu.ts                    seção "Admin" nova (abaixo)
packages/contracts/src/errors.ts                  códigos novos
apps/api/src/modules/menu/index.ts                só registerMenuRoutes
apps/api/src/modules/menu/menu.routes.ts
apps/api/src/modules/menu/menu.service.ts
apps/api/src/modules/menu/menu.repository.ts
apps/api/src/modules/menu/menu.mapper.ts
apps/api/src/modules/menu/menu.lock.ts
apps/api/src/modules/menu/menu.prices.ts
apps/api/src/modules/menu/__tests__/            fixtures, grids, sizes, tiers, categories, ingredients, routes, isolation e concurrency
apps/api/src/app.ts                               registerMenuRoutes(app)
packages/api-client/src/menu-staff.ts             novo
packages/api-client/src/index.ts                  espalha menuStaffApi e exporta os tipos
```

## Contratos (seção "Admin" de `menu.ts`)

Molde: a seção "Admin" de `product.ts`. Os campos são `version` e `timestamps`. Reaproveite `ReorderInput` de `./product.js` (a `remover-antigos` move).

```ts
export const MenuSize = z.object({
  id, gridId, name, diameterCm: int.nullable(), slices: int.nullable(), maxParts: int,
  sort, active, version, ...timestamps,
});
export const MenuGrid = z.object({
  id, name, partLabel, partLabelPlural, pricingRule, fractionOptionPricing, allowMixedCategories,
  sort, sizes: z.array(MenuSize) /* por (sort, name) */, version, ...timestamps,
});
export const MenuTier = z.object({ id, gridId, name, sort, prices: z.array(SizePrice), version, ...timestamps });
export const MenuCategory = z.object({ id, name, gridId: uuid.nullable(), sort, active, version, ...timestamps });
export const MenuIngredient = z.object({ id, name, version, ...timestamps });

/** Tudo do tenant, inativos inclusive. As próximas tarefas acrescentam products e optionGroups. */
export const StaffMenu = z.object({
  grids: z.array(MenuGrid),            // por (sort, name)
  tiers: z.array(MenuTier),            // por grade (sort da grade), depois (sort, name)
  categories: z.array(MenuCategory),   // por (sort, name)
  ingredients: z.array(MenuIngredient),// por nome, pt-BR
});
```

**Entradas:**
- `CreateGridInput`: `name`, mais opcionais com o default do banco:
  - `partLabel` e `partLabelPlural` (1 a 20);
  - `pricingRule`, `fractionOptionPricing` e `allowMixedCategories`.
- `UpdateGridInput`: os mesmos, parciais, mais `version`.
- `CreateSizeInput`: `gridId`, `name`, `diameterCm?`, `slices?` e `maxParts`. O tamanho nasce inativo.
- `UpdateSizeInput`: `name`, `diameterCm`, `slices`, `maxParts` e `active`, parciais, mais `version`.
- `CreateTierInput`: `gridId`, `name` e `prices: SizePrice[]`.
- `UpdateTierInput`: `name?` e `prices?`, mais `version`.
- `CreateCategoryInput`: `name` e `gridId?`.
- `UpdateCategoryInput`: `name?`, `gridId?` (aceita `null`) e `active?`, mais `version`.
- `CreateIngredientInput`: `name`.
- `UpdateIngredientInput`: `name`, mais `version`.

Use os limites da seção 5 da spec, e a regra "pelo menos um campo além do version" de `product.ts` (`hasChanges`).

## Códigos novos em `errors.ts`

| Código | Status | Mensagem |
|---|---|---|
| `grid_not_found` | 422 | Grade de tamanhos não encontrada |
| `category_has_products` | 422 | A categoria tem produtos: a grade não pode mudar |
| `ingredient_duplicated` | 422 | Já existe um ingrediente com esse nome |

`size_not_found`, `tier_not_found`, `prices_incomplete`, `not_found` e `version_conflict` (ou o nome que a API usa hoje para o conflito) já existem: confira em `errors.ts`.

## Rotas

Todas com `catalog.read` (GET) ou `catalog.manage` (o resto).

| Rota | O que faz |
|---|---|
| `GET /staff/menu` | `StaffMenu` |
| `POST /staff/menu/grids` · `PATCH /staff/menu/grids/:gridId` · `PUT /staff/menu/grids/order` | Grade |
| `POST /staff/menu/sizes` · `PATCH /staff/menu/sizes/:sizeId` · `PUT /staff/menu/grids/:gridId/sizes/order` | Tamanho |
| `POST /staff/menu/tiers` · `PATCH /staff/menu/tiers/:tierId` · `PUT /staff/menu/grids/:gridId/tiers/order` | Faixa |
| `POST /staff/menu/categories` · `PATCH /staff/menu/categories/:categoryId` · `PUT /staff/menu/categories/order` | Categoria |
| `POST /staff/menu/ingredients` · `PATCH /staff/menu/ingredients/:ingredientId` · `DELETE /staff/menu/ingredients/:ingredientId` | Ingrediente |

As respostas devolvem o recurso gravado: a grade com os tamanhos, a faixa com os preços. O `DELETE` devolve `204`. O reordenar segue o molde do `product-catalog`: a lista completa de ids, e se faltar ou sobrar algum id, recusa.

## Regras do serviço

**Trava (`menu.lock.ts`):** o mesmo `pg_advisory_xact_lock` do `lockTenantCatalog`, com a chave `menu-prices:<tenantId>`. Chame a trava no começo da transação, em:
- criar e editar faixa;
- criar tamanho e editar `active` ou `maxParts`;
- editar a grade de uma categoria.

**Preços completos** (`menu.prices.ts`, 4.1, C3). Este é o critério C3.
- **Criar ou editar os preços de uma faixa:**
  - todo `sizeId` precisa ser da grade da faixa; se não for, `size_not_found` com o `sizeId` no detalhe;
  - todo tamanho **ativo** da grade precisa de preço; se faltar, `prices_incomplete` com um `{ path: 'sizeId', issue }` por tamanho;
  - preço de tamanho inativo é aceito.
- **Ativar um tamanho:** junte as pendências daquele tamanho. Se houver alguma, `prices_incomplete` com a lista. As pendências são:
  - toda faixa da grade sem preço nele (`path: 'tierId'`);
  - todo produto **ativo** de uma categoria da grade, sem `tier_id` e sem linha em `menu_product_prices` para o tamanho (`path: 'productId'`);
  - toda opção **ativa** de um grupo ativo da grade, sem linha em `menu_option_item_prices` (`path: 'itemId'`).
  - As tabelas de produto e opção já existem desde a migration. Hoje estão vazias, mas a consulta já vale. Os testes inserem linhas direto pelo repositório ou por SQL de fixture.

**Grade da categoria** (4.2):
- `gridId` inexistente: `grid_not_found`.
- Mudar o `gridId` de uma categoria que tem produto, ativo ou não: `category_has_products`.

**Tamanho:**
- `gridId` inexistente no `POST`: `grid_not_found`.
- O tamanho nunca muda de grade.

**Ingrediente** (4.4, C7):
- **Nome único** sem caixa e sem acento: normalize como `units.operation.service.ts` faz com o bairro (NFD, sem marcas, minúsculo, espaços colapsados). Se outro ingrediente do tenant tiver o mesmo nome normalizado, `ingredient_duplicated`. A checagem e a gravação ficam na mesma transação, com a trava.
- **`DELETE`:** o cascade da migration tira o ingrediente dos produtos. Ingrediente inexistente: `404 not_found`.

**Ordem** (decisão 171):
- Criar põe o item no fim: `sort` = maior `sort` + 1, dentro da grade, quando o item é de grade.
- As listas do `StaffMenu` saem por `(sort, name)`, menos os ingredientes, que saem pelo nome com `Intl.Collator('pt-BR')`.

**Version:** toda edição confere o `version`, como no `product-catalog`.

## Testes

Molde: `apps/api/src/modules/product-catalog/__tests__/`.

- **Grades e tamanhos:**
  - criar uma grade com os defaults;
  - criar um tamanho inativo;
  - ativar um tamanho sem nada pendente;
  - ativar com uma faixa sem preço, com um produto de preço próprio sem preço e com uma opção de grade sem preço: `prices_incomplete`, com as três pendências nos `details` (C3);
  - tamanho de outra grade num preço de faixa: `size_not_found`.
- **Faixas:**
  - criar sem o preço de um tamanho ativo: `prices_incomplete`;
  - criar com preço de tamanho inativo: aceito.
- **Categorias:**
  - criar com e sem grade;
  - `grid_not_found`;
  - trocar a grade sem produto: aceito; com um produto: `category_has_products`.
- **Ingredientes:**
  - "Catupiry" e "catupiry " e "Catupíry" são o mesmo: `ingredient_duplicated`;
  - apagar um ingrediente ligado a um produto tira a ligação e mantém o produto (C7, API).
- **Ordem:** reordenar categorias, tamanhos e faixas; lista com id faltando ou sobrando recusada.
- **Conflito:** `version` velho recusado.
- **Permissão:** `attendant` lê e não grava, como no molde.
- **Isolamento:** o tenant B não vê nem edita nada do A.
- **Concorrência:** ativar um tamanho e criar uma faixa sem o preço dele, ao mesmo tempo. Uma das duas é recusada (molde `product-catalog.concurrency.test.ts`).

## Não fazer

- Produtos, variações, foto, grupos, opções, ligações e modelo de pizzaria: são das próximas tarefas.
- Rotas públicas.
- Mudanças no cardápio antigo, no `catalog-availability` ou no admin e na loja.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Sem e2e: nada no navegador muda.

## Pronto quando

- As rotas da tabela respondem com os contratos novos, e os testes acima passam.
- O C3 é coberto com as três pendências.
- O `api-client` expõe as chamadas novas, com os tipos.
- `git diff --stat origin/main` não mostra arquivo do cardápio antigo.
