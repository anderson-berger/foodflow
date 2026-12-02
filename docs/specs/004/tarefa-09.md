# T09 — Admin: página de produtos

> Spec [004](../004-catalogo-geral.md): seção 11.1, D2, D5, D10 · Depende de: T05 · Modelo: Sonnet · Revisão Opus: não
> Pode correr em paralelo com a T06a e a T06b: só mexe no admin e no `api-client`. Se a outra tarefa já tiver mexido em `apps/admin/src/__tests__/fixtures.ts`, faça rebase antes do commit.

## Objetivo

O dono e o gerente cadastram categorias, produtos, variações e adicionais pelo admin, e ordenam tudo com setas. Quem só tem `catalog.read` vê a página em modo só leitura. O esgotado e a tela de disponibilidade **não** entram aqui (T10).

## Módulo de referência

[`apps/admin/src/modules/pizza-catalog`](../../../apps/admin/src/modules/pizza-catalog/usePizzaCatalog.ts). Mesma forma:

- uma página com abas na URL (`?aba=`);
- um estado por página (`useProductCatalog`), passado às abas pela prop `state`;
- **gravação por linha**, sempre pelo `save` do estado, que recarrega o catálogo depois;
- regras em `.ts` testáveis, sem montar componente nos testes.

## Arquivos

```
packages/api-client/src/products-staff.ts                 novo
packages/api-client/src/index.ts                          + productsStaffApi e os tipos New*
packages/api-client/__tests__/endpoints.test.ts           + os endpoints novos
apps/admin/src/modules/product-catalog/routes.ts          novo: /cardapio/produtos
apps/admin/src/modules/product-catalog/tabs.ts            novo
apps/admin/src/modules/product-catalog/useProductCatalog.ts   novo
apps/admin/src/modules/product-catalog/reorder.ts         novo
apps/admin/src/modules/product-catalog/product-form.ts    novo
apps/admin/src/modules/product-catalog/variant-form.ts    novo
apps/admin/src/modules/product-catalog/group-form.ts      novo: grupo e opção
apps/admin/src/modules/product-catalog/pages/ProductCatalogPage.vue
apps/admin/src/modules/product-catalog/tabs/CategoriesTab.vue
apps/admin/src/modules/product-catalog/tabs/ProductsTab.vue
apps/admin/src/modules/product-catalog/components/ProductDialog.vue
apps/admin/src/modules/product-catalog/tabs/AddonsTab.vue
apps/admin/src/router/routes.ts                           + productCatalogRoutes
apps/admin/src/layouts/MainLayout.vue                     + item "Produtos"
apps/admin/src/__tests__/api-mock.ts                      + os nomes novos
apps/admin/src/__tests__/fixtures.ts                      + staffProductCatalog()
apps/admin/src/__tests__/product-catalog.test.ts          novo
docs/domains/produtos.md                                  + telas do admin
```

## `api-client`: `products-staff.ts`

Uma função por rota da T04 e da T05, no molde do `pizza-staff.ts`, com `base = '/staff/products'`:

| Função | Rota | Resposta |
|---|---|---|
| `getStaffProductCatalog()` | `GET /catalog` | `StaffProductCatalog` |
| `createProductCategory(input)` · `updateProductCategory(id, input)` · `reorderProductCategories(ids)` | categorias | `ProductCategory`, `ProductCategory[]` |
| `createProduct(input)` · `updateProduct(id, input)` · `reorderProducts(categoryId, ids)` | produtos | `Product`, `Product[]` |
| `createProductVariant(productId, input)` · `updateProductVariant(id, input)` · `reorderProductVariants(productId, ids)` | variações | `ProductVariant`, `ProductVariant[]` |
| `setProductOptionGroups(productId, groupIds)` | ligação | `Product` |
| `createProductOptionGroup(input)` · `updateProductOptionGroup(id, input)` · `reorderProductOptionGroups(ids)` | grupos | `ProductOptionGroup`, `ProductOptionGroup[]` |
| `createProductOptionItem(groupId, input)` · `updateProductOptionItem(id, input)` · `reorderProductOptionItems(groupId, ids)` | opções | `ProductOptionItem`, `ProductOptionItem[]` |

As respostas de lista usam `z.array(Schema)`. Exporte `NewProduct = z.input<typeof CreateProductInput>`, como o `NewPizzaFlavor`.

## Estado: `useProductCatalog.ts`

Copie a forma do `usePizzaCatalog`: `catalog`, `loading`, `saving`, `error`, `notice`, `canManage`, `load()` e `save(call)`. Os erros:

| Erro | O que o `save` faz |
|---|---|
| `version_conflict` ou `order_mismatch` | Recarrega e mostra a `notice` `CONFLICT_MESSAGE` (a mesma frase da pizza; copie a constante) |
| Qualquer outro (`product_without_variant`, `option_group_unsatisfiable`, `catalog_limit_reached`…) | `error = errorMessage(err)`. A mensagem do `ERRORS` já explica |

## Regras testáveis

### `reorder.ts`

```ts
/** A lista com o item da posição `index` trocado com o vizinho. Na ponta, a mesma lista. */
export function moveUp<T>(list: readonly T[], index: number): T[];
export function moveDown<T>(list: readonly T[], index: number): T[];
```

As setas chamam `save(() => api.reorder…(moveUp(ids, i)))`. A seta para cima do primeiro e a para baixo do último ficam desabilitadas.

### `product-form.ts`

```ts
export interface VariantRow { name: string; price: string }    // price como digitado: "6,50"
export interface ProductFormValues {
  categoryId: string | null;
  name: string;
  description: string;
  featured: boolean;
  variants: VariantRow[];    // só na criação
}
export function toProductForm(product?: Product, catalog?: StaffProductCatalog): ProductFormValues;
/** A primeira mensagem de erro, ou null. */
export function productFormError(values: ProductFormValues, creating: boolean): string | null;
export function toCreateProductInput(values: ProductFormValues): NewProduct;   // só com o form válido
export function productChanges(before: Product, values: ProductFormValues): Omit<UpdateProductInput, 'version'> | null;
```

- **Produto novo:** a categoria é a primeira do catálogo, e a lista de variações tem uma linha vazia.
- **Mensagens, nesta ordem:**
  1. "Escolha a categoria";
  2. "Informe o nome";
  3. na criação, "Cadastre pelo menos uma variação" (lista vazia);
  4. "Informe o nome de cada variação";
  5. "Preço inválido em <nome>" (quando o `parseReais` devolve `null`).
- **`productChanges`:** devolve só os campos que mudaram, ou `null` se nada mudou.

Para o dinheiro, use o `parseReais` e o `formatReais` de [`../pizza-catalog/money.ts`](../../../apps/admin/src/modules/pizza-catalog/money.ts). Se o `depcruise` recusar o import entre módulos do admin, **pare e relate**. Não copie o arquivo.

### `variant-form.ts` e `group-form.ts`

Uma linha editável por variação, por grupo e por opção, no molde do `size-form.ts` da pizza: `to…Form(entity?)`, `…Error(values)` e `…Changes(before, values)`.

- **Grupo:** o `groupChanges` manda `minSelect` e `maxSelect` **juntos** quando um dos dois mudou (o contrato exige). Também confere "O mínimo passa do máximo" antes de enviar.
- **Opção e variação:** o preço também é texto, convertido pelo `parseReais`.

## Telas

`/cardapio/produtos`, título "Cardápio de produtos", com as abas `categorias`, `produtos` e `adicionais`. A padrão é `produtos`.

| Aba | Conteúdo |
|---|---|
| **Categorias** | Uma linha por categoria: nome editável, interruptor "Ativa", botão Salvar, setas. No fim, uma linha para criar ("Nova categoria") |
| **Produtos** | Um bloco por categoria, na ordem delas, com o nome da categoria e "(inativa)" quando for o caso. Em cada bloco, os produtos na ordem, mostrando: nome; o preço (a variação mais barata, com "a partir de" quando há mais de uma); os selos "Inativo" e "Destaque"; e as setas. Clicar abre o `ProductDialog`. O botão "Novo produto" abre o diálogo vazio e fica desabilitado sem categoria, com a dica "Crie uma categoria antes" |
| **Adicionais** | Um cartão por grupo: nome, mínimo, máximo, "Ativo", Salvar e setas. Dentro do cartão, uma linha por opção (nome, preço, "Ativa", Salvar e setas) e uma linha para criar. No fim da aba, uma linha para criar um grupo |

**`ProductDialog`:**

- **Criando:** categoria, nome, descrição, "Destaque" e a lista de variações (nome e preço, com "+ variação" e a lixeira de cada linha, sem deixar a lista vazia). O botão "Criar" chama o `createProduct`. Se der certo, o diálogo passa para o modo de edição do produto criado.
- **Editando**, três seções, cada uma com o seu botão:
  1. **Dados:** os mesmos campos, menos as variações. "Salvar" chama o `updateProduct` com o `productChanges`. O interruptor "Ativo" também fica aqui.
  2. **Variações:** uma linha por variação (nome, preço, "Ativa", Salvar e setas) e uma linha "Nova variação". O `product_without_variant` aparece como erro.
  3. **Adicionais do produto:** os grupos ligados, na ordem, com setas e remover, e um seletor para incluir um grupo. "Salvar adicionais" chama o `setProductOptionGroups` com a lista inteira.
- **Sem `catalog.manage`:** tudo desabilitado e nenhum botão de gravar, em todas as abas.

**Menu lateral:** o item "Cardápio" vira "Pizzas" (mesma rota). Logo abaixo entra "Produtos" (`/cardapio/produtos`, ícone `fastfood`), também com `catalog.read`.

## Critérios de aceite

No `apps/admin/src/__tests__/product-catalog.test.ts`, com o `api-mock` e o `staffProductCatalog()` dos fixtures (o seed de demonstração no formato do admin):

| # | Caso | Esperado |
|---|---|---|
| M1 | `moveUp` no primeiro e `moveDown` no último · `moveUp` no segundo | A mesma lista · os dois primeiros trocados |
| M2 | `productFormError` na criação com `variants: []` | "Cadastre pelo menos uma variação" |
| M3 | `toCreateProductInput` com uma variação de preço "6,5" | `priceCents` 650 |
| M7 | `productFormError` com um preço "abc" na variação "Lata" | "Preço inválido em Lata" |
| M8 | `productChanges` sem mudança · só com o nome trocado | `null` · `{ name }` |
| M9 | `groupChanges` mudando só o mínimo | Manda `minSelect` e `maxSelect` |
| M10 | `groupError` com mínimo 3 e máximo 2 | "O mínimo passa do máximo" |
| M11 | `save` com `order_mismatch` | Recarrega o catálogo, e a `notice` é a `CONFLICT_MESSAGE` |
| M12 | `save` com `product_without_variant` | Não recarrega, e o `error` é a mensagem do `ERRORS` |
| M13 | `canManage` de um atendente | `false` |
| M14 | `toProductForm()` num catálogo com duas categorias | A primeira categoria e uma variação vazia |

No `endpoints.test.ts` do `api-client`, os endpoints novos entram no teste que já confere método, caminho e schema de cada função.

**Mais:**

- Todos os testes atuais passam sem mudança, fora a lista do `api-mock`, que só ganha nomes.
- `npm run typecheck` cobre o admin (`vue-tsc`).
- **Conferência à mão** (relate o que fez): com `npm run dev` e o login `dono@forno-alto.test` (senha do `dev-seed.ts`):
  - criar a categoria "Lanches";
  - criar um X-Bacon com duas variações;
  - ligar a "Calda extra";
  - reordenar as categorias;
  - ver tudo na loja em até 10 s.
  
  Depois, entrar como `atendente@forno-alto.test` e ver a página só leitura. Se não puder rodar o navegador, diga isso no relatório.

## Fora do escopo

- Esgotado, a página de disponibilidade e o destaque do sabor: T10.
- Fotos de produto: spec 007.
- Visual Balcão: o admin segue o Quasar de hoje.

## Ao terminar

Relatório da etapa 5: M1 a M3 e M7 a M14, um a um, o resultado da conferência à mão e qualquer desvio, com o motivo. Commit local, sem push.
