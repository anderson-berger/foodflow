# `cardapio/api-admin-produtos`: produtos, variações, preço, ingredientes e foto

> Spec [013](../013-cardapio-unificado.md): seções 4.3, 4.4, 5 (regras da API), 6 (admin) e 7, e as decisões 166, 167 e 175. Critérios: C7 e C6 (ordem no `StaffMenu`).
> Depende de: `cardapio/api-admin-base` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/cardapio-api-admin-produtos` · Commit: `feat(menu): produtos do cardápio novo (cardapio/api-admin-produtos)`
> Escrita junto com a `cardapio/api-admin-base`.

## Objetivo

O cadastro de produtos no módulo `menu`:
- produto em categoria com grade, com faixa **ou** preço próprio por tamanho;
- produto em categoria sem grade, com variações;
- ingredientes do produto;
- foto.

O `StaffMenu` passa a trazer `products`. Grupos, opções, ligações e o modelo de pizzaria ficam para a `cardapio/api-admin-opcoes`.

## Moldes

- `apps/api/src/modules/product-catalog/`: produto, variações, `product_without_variant`, `catalog_limit_reached`, foto (`putProductPhoto` e `removeProductPhoto`, com `confirmUpload` e `discardPhoto`) e os testes.
- `apps/api/src/modules/menu/` (tarefa anterior): trava, `assertCoversActiveSizes` e fixtures. **Estenda** os arquivos `menu.routes.ts`, `menu.service.ts`, `menu.repository.ts` e `menu.mapper.ts`. Não crie um módulo novo. Se algum arquivo passar de ~800 linhas, divida por assunto (`menu.products.service.ts`) e conte na entrega.

## Contratos (seção "Admin" de `menu.ts`)

```ts
export const MenuVariant = z.object({
  id, productId, name, priceCents, sort, active, availability: Availability, version, ...timestamps,
});
export const MenuProduct = z.object({
  id, categoryId, name, description, color: FlavorColor.nullable(), featured, active,
  availability: Availability, photoUrl: z.string().nullable(),
  tierId: z.uuid().nullable(),        // com grade: a faixa, ou null com preço próprio
  prices: z.array(SizePrice),         // preço próprio por tamanho; [] com faixa ou sem grade
  variants: z.array(MenuVariant),     // sem grade: todas, por (sort, name); com grade: []
  ingredientIds: z.array(z.uuid()),   // na ordem do produto
  version, ...timestamps,
});
// StaffMenu ganha: products: z.array(MenuProduct)
//   por categoria (sort da categoria) e, dentro dela, compareProducts (decisão 167).
```

**Entradas:**
- `CreateMenuProductInput`:
  - `categoryId`, `name` (60), `description` (300, default `''`), `color?` (nulo), `featured` (default `false`);
  - o preço, numa destas três formas:
    - `tierId`;
    - `prices: SizePrice[]`;
    - `variants: { name, priceCents }[]`, de 1 a 10;
  - `ingredientIds` (default `[]`).
- `UpdateMenuProductInput`: `categoryId`, `name`, `description`, `color`, `featured`, `active`, `tierId` (aceita `null`) e `prices`, parciais, mais `version`.
- `CreateMenuVariantInput`: `name` e `priceCents`.
- `UpdateMenuVariantInput`: `name`, `priceCents` e `active`, parciais, mais `version`.
- `SetProductIngredientsInput`: `ingredientIds`, de 0 a 30, sem repetir.
- `ProductIdParams` e `VariantIdParams` já existem em `product.ts`: reaproveite.

## Códigos novos em `errors.ts`

| Código | Status | Mensagem |
|---|---|---|
| `price_mode_invalid` | 422 | O preço não combina com a categoria |
| `category_grid_mismatch` | 422 | O produto só pode ir para uma categoria com a mesma grade |
| `ingredient_not_found` | 422 | Ingrediente não encontrado |

## Rotas

Todas com `catalog.manage`.

| Rota | O que faz |
|---|---|
| `POST /staff/menu/products` · `PATCH /staff/menu/products/:productId` | Produto |
| `POST /staff/menu/products/:productId/variants` · `PATCH /staff/menu/variants/:variantId` · `PUT /staff/menu/products/:productId/variants/order` | Variações |
| `PUT /staff/menu/products/:productId/ingredients` | Ingredientes do produto, na ordem enviada |
| `PUT` e `DELETE /staff/menu/products/:productId/photo` | Foto, como no molde (o corpo do `PUT` é o `ConfirmImageInput`) |

Siga o método e o corpo que o `product-catalog` usa para a foto.

## Regras do serviço

**Preço, pela categoria** (4.3, decisões 166 e 175):
- **Categoria com grade:**
  - exatamente uma das formas `tierId` ou `prices`. `variants`, ou as duas formas juntas, ou nenhuma: `price_mode_invalid`;
  - `tierId` precisa ser de uma faixa **da grade da categoria**; se não for, `tier_not_found`;
  - `prices` passa pelo `assertCoversActiveSizes` da grade, que dá `size_not_found` ou `prices_incomplete`;
  - no `PATCH`, trocar para a faixa apaga os preços próprios. Trocar para preço próprio exige `tierId: null` **e** `prices` no mesmo corpo; se faltar um dos dois, `price_mode_invalid`.
- **Categoria sem grade:**
  - só `variants` no `POST`; com `tierId` ou `prices`, `price_mode_invalid`;
  - variações de 1 a 10, como no molde, que nascem ativas na ordem enviada;
  - desativar a última variação ativa dá `product_without_variant`, como no molde;
  - variação em produto de grade: `price_mode_invalid`.

**Categoria:**
- inexistente: `category_not_found`;
- trocar entre categorias com grades diferentes (inclusive com grade e sem grade): `category_grid_mismatch` (4.3).

**Ingredientes:**
- todo id precisa existir no tenant, senão `ingredient_not_found`;
- o `PUT` troca a lista inteira e guarda a ordem enviada em `sort`;
- o `POST` do produto aceita `ingredientIds` com a mesma regra.

**Limite:** o `catalog_limit_reached` do molde, com o mesmo teto de produtos por tenant.

**Trava:** criar produto, editar `tierId`, `prices`, `categoryId` ou `active`, e criar ou editar variação. Uma só no começo da transação.

**Ordem:**
- variações por `sort` (decisão 171);
- produtos sem `sort`, por `compareProducts` do `@foodflow/menu-pricing` (decisão 167). Acrescente a dependência no `apps/api/package.json`.

## Testes

- **Grade e preço:**
  - criar com faixa e com preço próprio;
  - `price_mode_invalid` com as duas formas, com nenhuma e com `variants`;
  - faixa de outra grade dá `tier_not_found`;
  - preço próprio sem um tamanho ativo dá `prices_incomplete`;
  - trocar de faixa para preço próprio e de volta.
- **Sem grade:**
  - criar com variações;
  - `price_mode_invalid` com `tierId`;
  - desativar a última variação ativa;
  - reordenar variações.
- **Categoria:**
  - mover entre duas categorias com a mesma grade;
  - `category_grid_mismatch` entre com grade e sem grade.
- **Ativar tamanho:** depois desta tarefa, ativar um tamanho que falta num produto com preço próprio lista o `productId` nas pendências. O teste da tarefa anterior já cobre isso com SQL; troque a fixture pela rota de criar produto.
- **Ingredientes:**
  - ligar, reordenar e trocar;
  - `ingredient_not_found`;
  - apagar o ingrediente tira ele do `ingredientIds` (C7).
- **Foto:** os casos do molde.
- **Ordem do `StaffMenu`:** destaques primeiro e nome com acento, dentro de cada categoria (C6, admin).
- **Permissão, `version`, isolamento e concorrência:** como na tarefa anterior.

## Não fazer

- Grupos, opções, ligações e o modelo de pizzaria.
- Rotas públicas e pedido: são da `cardapio/api-publica`.
- Esgotado (`sold_out`): fica na `cardapio/disponibilidade`. O `availability` só é lido aqui.
- Cardápio antigo, admin e loja.

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

## Pronto quando

- As rotas respondem com os contratos novos, e os testes acima passam.
- O `StaffMenu` traz os produtos na ordem da 4.3.
- O `api-client` expõe as chamadas novas.
- Nenhum arquivo do cardápio antigo mudou.
