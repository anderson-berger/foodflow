# T05 — Admin na API: grupos, opções, ligação produto–grupo e a trava

> Spec [004](../004-catalogo-geral.md): seções 9.2, D3, D4, D5, D10, D11 · Depende de: T04 · Modelo: Sonnet · Revisão Opus: não

## Objetivo

O dono e o gerente passam a criar, editar e ordenar os grupos de adicionais e as opções deles, e a ligar grupos a produtos. A API recusa a gravação que deixaria um grupo impossível de atender (D5), com a mesma regra da pizza.

## Módulo de referência

| Pizza | Aqui |
|---|---|
| [`pizza-catalog.groups.ts`](../../../apps/api/src/modules/pizza-catalog/pizza-catalog.groups.ts) (`assertStaysSatisfiable`) | `product-catalog.groups.ts`, cópia com o mesmo comportamento. Não importe do módulo de pizza |
| `createGroup`, `updateGroup`, `createItem`, `updateItem` e `assertGroupAcceptsItems` no service da pizza | As mesmas funções, para produto, no service da T03 e da T04 |
| [`pizza-catalog.concurrency.test.ts`](../../../apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.concurrency.test.ts) | `product-catalog.concurrency.test.ts` |

Diferença em relação à pizza: aqui a opção tem **um preço só** (`priceCents`), sem tabela de preços por tamanho e sem `prices_incomplete`.

## Arquivos

```
packages/contracts/src/product.ts                         + inputs de grupo, opção e ligação
packages/contracts/test/product.test.ts                   + casos
apps/api/src/modules/product-catalog/product-catalog.groups.ts        novo
apps/api/src/modules/product-catalog/product-catalog.service.ts       + grupos, opções, ligação
apps/api/src/modules/product-catalog/product-catalog.repository.ts    + idem
apps/api/src/modules/product-catalog/product-catalog.routes.ts        + 7 rotas
apps/api/src/modules/product-catalog/__tests__/product-catalog.routes.test.ts       + as rotas novas na matriz
apps/api/src/modules/product-catalog/__tests__/product-catalog.groups.test.ts       novo
apps/api/src/modules/product-catalog/__tests__/product-catalog.order.test.ts        + ordem de grupos e opções
apps/api/src/modules/product-catalog/__tests__/product-catalog.staff-isolation.test.ts  + casos
apps/api/src/modules/product-catalog/__tests__/product-catalog.concurrency.test.ts  novo
docs/domains/produtos.md                                  + grupos, D5 e trava
```

## Contratos

**Os nomes dos params precisam ser outros.** O `pizza.ts` já exporta `GroupIdParams` e `ItemIdParams`, e o `index.ts` do `contracts` reexporta os dois arquivos.

```ts
const GroupFields = z.object({
  name: text(40),
  minSelect: z.number().int().min(0).max(20),
  maxSelect: z.number().int().min(1).max(20),
});
const MIN_LE_MAX = { message: 'O mínimo passa do máximo', path: ['minSelect'] };

export const CreateProductOptionGroupInput = GroupFields.refine(
  (g) => g.minSelect <= g.maxSelect,
  MIN_LE_MAX,
);

/** minSelect e maxSelect vão juntos, como na pizza: o Zod confere o par. */
export const UpdateProductOptionGroupInput = GroupFields.partial()
  .extend({ version: inputVersion, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE)
  .refine((g) => (g.minSelect === undefined) === (g.maxSelect === undefined), {
    message: 'Envie o mínimo e o máximo juntos',
    path: ['maxSelect'],
  })
  .refine(
    (g) => g.minSelect === undefined || g.maxSelect === undefined || g.minSelect <= g.maxSelect,
    MIN_LE_MAX,
  );

const ItemFields = z.object({ name: text(60), priceCents });
export const CreateProductOptionItemInput = ItemFields; // o groupId vem da URL
export const UpdateProductOptionItemInput = ItemFields.partial()
  .extend({ version: inputVersion, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);

/** Substitui a ligação inteira, já na ordem. Vazia desliga todos os grupos. */
export const SetProductOptionGroupsInput = z.object({
  groupIds: z
    .array(z.uuid())
    .max(10)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Grupo repetido' }),
});

export const ProductGroupIdParams = z.object({ groupId: z.uuid() });
export const ProductItemIdParams = z.object({ itemId: z.uuid() });
```

`ProductOptionGroup` e `ProductOptionItem`, as respostas, já existem desde a T04. O `sort` não entra em nenhum input, como na T04.

## Rotas

Todas sob `/staff/products`, com `catalog.manage`.

| Rota | Sucesso | Regras |
|---|---|---|
| `POST /option-groups` | 201 `ProductOptionGroup` (`items: []`) | Nasce ativo, no fim da lista. Limite de 200 grupos |
| `PATCH /option-groups/:groupId` | 200 `ProductOptionGroup` | `version`. Mudar `minSelect` ou `active` passa pela D5 |
| `PUT /option-groups/order` | 200 `ProductOptionGroup[]` | D10, com todos os grupos do tenant |
| `POST /option-groups/:groupId/items` | 201 `ProductOptionItem` | Grupo inexistente → `404`. O grupo pode estar inativo. Limite de 200 opções no tenant, somando todos os grupos. Passa pela D5 (+1 opção ativa) |
| `PATCH /option-items/:itemId` | 200 `ProductOptionItem` | `version`. Mudar `active` passa pela D5 (±1). A opção não muda de grupo |
| `PUT /option-groups/:groupId/items/order` | 200 `ProductOptionItem[]` | D10, com as opções daquele grupo. Grupo inexistente → `404` |
| `PUT /products/:productId/option-groups` | 200 `Product` | Produto inexistente → `404`. Um id que não é grupo do tenant → `422 option_group_not_found`. Grupo inativo pode ser ligado. Apaga as ligações do produto e grava as novas com `sort` = posição. Não sobe o `version` do produto |

**D5:** use o `assertStaysSatisfiable` copiado da pizza, que tem as mesmas três regras:

- um grupo inativo ou sem opção ativa não exige nada;
- só é recusada a gravação que **quebra** um grupo que estava atendível;
- um grupo já quebrado continua editável.

O esgotado não entra na conta. A rota de esgotar é da T06.

**Trava:** `lockProductCatalog(tx)` no começo de toda gravação desta tarefa que cria (limite), que muda `minSelect` ou `active` de grupo, que muda `active` de opção, que reordena ou que troca a ligação. Os `PATCH` que mudam só nome ou preço não precisam dela.

## Critérios de aceite

Os critérios A14, A19 e A20 estão na [seção 14.2 da spec](../004-catalogo-geral.md). O A15 (esgotar a única opção de um grupo obrigatório) depende da rota de esgotado e fica para a T06.

**`product-catalog.groups.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| A14 | Grupo com 2 opções ativas: subir o mínimo para 3 | `422 option_group_unsatisfiable`, com `details` de `minSelect` e `activeItems` |
| A19 | Ligar 11 grupos | `400` |
| A20 | Ligar um grupo de outro tenant | `422 option_group_not_found` |
| G1 | Criar um grupo e duas opções | `201`. As opções vão para o fim do grupo, com `sort` 0 e 1 |
| G2 | Desativar a única opção ativa de um grupo com mínimo 1 | Aceito: o grupo fica sem opção ativa e sai da loja |
| G3 | Grupo com mínimo 2 e duas opções ativas: desativar uma | `422 option_group_unsatisfiable` (1 < 2) |
| G4 | Grupo com mínimo 2 e nenhuma opção: criar a primeira | `422 option_group_unsatisfiable` (1 < 2) |
| G5 | Grupo quebrado, gravado direto no banco (mínimo 3, 1 opção ativa): renomear e baixar o mínimo | Aceitos |
| G6 | Reativar um grupo cujas opções ativas são menos que o mínimo | `422 option_group_unsatisfiable` |
| G7 | 201ª opção no tenant, somando os grupos (insira direto no banco antes) | `422 catalog_limit_reached` |
| L1 | Ligar ao X-Bacon (criado no teste) dois grupos, numa ordem | O `Product` devolvido e o catálogo **público** trazem `optionGroupIds` nessa ordem |
| L2 | Ligar de novo com a lista vazia | Nenhum grupo ligado, e o grupo some do `optionGroups` público se nenhum outro produto o usa |
| L3 | Ligar um grupo inativo | Aceito. Não aparece na loja (D1) |
| L4 | A cotação pública de um produto com grupo ligado de mínimo 1, sem a escolha | `422 option_group_min_not_met` |

**`product-catalog.order.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| O4 | Reordenar os grupos e as opções da Calda extra | `sort` = posição e `version` igual. As opções saem na ordem nova no catálogo público |
| O5 | Ordem das opções de um grupo inexistente | `404` |
| O6 | Reordenar opções com uma opção de outro grupo | `422 order_mismatch` |

**`product-catalog.routes.test.ts`:** as 7 rotas novas entram na matriz do A8. O teste "a matriz cobre todas as rotas" continua passando.

**`product-catalog.staff-isolation.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| I2 | `PATCH` de grupo e de opção com o id de outro tenant · `POST` de opção num grupo de outro tenant · `PUT` da ligação com o produto de outro tenant | `404` |

**`product-catalog.concurrency.test.ts`** (pool de 10, 20 rodadas, como o da pizza):

| # | Caso | Esperado |
|---|---|---|
| K1 | Grupo com mínimo 2 e 3 opções ativas. Ao mesmo tempo, desativar duas opções diferentes | Só uma passa (a outra recebe `option_group_unsatisfiable`). O grupo termina com 2 ativas |
| K2 | Produto ativo com duas variações ativas. Ao mesmo tempo, desativar as duas | Só uma passa (a outra recebe `product_without_variant`). Sobra uma ativa |

O K2 testa a trava que a T04 já pôs. Ele entra aqui porque é aqui que nasce o arquivo de concorrência.

**Contratos (`product.test.ts`):**

| # | Caso | Esperado |
|---|---|---|
| C10 | `UpdateProductOptionGroupInput` só com `minSelect` | Recusado ("Envie o mínimo e o máximo juntos") |
| C11 | `CreateProductOptionGroupInput` com mínimo 3 e máximo 2 | Recusado |
| C12 | `SetProductOptionGroupsInput` com um id repetido · com `[]` | Recusado · aceito |

**Mais:**

- Todos os testes atuais passam sem mudança.
- O `docs/domains/produtos.md` ganha os grupos, a D5, a ligação e a trava. Diga quem precisa chamar a trava, como no `catalogo.md` da pizza.

## Fora do escopo

- Esgotar opções, a rota de disponibilidade e o A15: T06.
- O cliente HTTP do admin e as telas: T09.

## Ao terminar

Relatório da etapa 5: os critérios A14, A19, A20, G1 a G7, L1 a L4, O4 a O6, I2, K1, K2 e C10 a C12, um a um, e qualquer desvio, com o motivo. Commit local, sem push.
