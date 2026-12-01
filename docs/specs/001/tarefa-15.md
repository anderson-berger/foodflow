# T15 — API do admin: sabores, grupos e opções

> Spec 001: seções 6.2 (flavors, option-groups, items), 6.3 (terceiro bloqueio), 10 (aceite da 001b), decisões 59, 61 e 63 · Spec 000: 10.3, 15, 17 (passo 6) · Depende de: T14

## Objetivo

O admin cria e edita sabores, grupos de opções e opções. Com esta tarefa, as 13 rotas de 6.2 existem, e o aceite de API da 001b fecha: as matrizes de permissão e de isolamento cobrem todas.

## Arquivos

```
apps/api/src/modules/pizza-catalog/pizza-catalog.routes.ts       + 6 rotas
apps/api/src/modules/pizza-catalog/pizza-catalog.service.ts      + createFlavor, updateFlavor, createGroup, updateGroup, createItem, updateItem
apps/api/src/modules/pizza-catalog/pizza-catalog.repository.ts   + funções por entidade, no molde da T14
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.routes.test.ts           + entradas na ENDPOINTS
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.staff-isolation.test.ts  + entradas na BY_ID
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.flavors-options.test.ts  novo
```

Reaproveite `lockCatalogPrices`, `assertCoversActiveSizes` e a regra de edição com `version` da T14. Não duplique a checagem de preços.

## Rotas

| Rota | Permissão | Body | Resposta |
|---|---|---|---|
| `POST /staff/pizza/flavors` | `catalog.manage` | `CreatePizzaFlavorInput` | `201 PizzaFlavor`, ativo |
| `PATCH /staff/pizza/flavors/:flavorId` | `catalog.manage` | `UpdatePizzaFlavorInput` | `200 PizzaFlavor` |
| `POST /staff/pizza/option-groups` | `catalog.manage` | `CreateOptionGroupInput` | `201 OptionGroup`, ativo |
| `PATCH /staff/pizza/option-groups/:groupId` | `catalog.manage` | `UpdateOptionGroupInput` | `200 OptionGroup` |
| `POST /staff/pizza/option-groups/:groupId/items` | `catalog.manage` | `CreateOptionItemInput` | `201 OptionItem`, ativo |
| `PATCH /staff/pizza/option-items/:itemId` | `catalog.manage` | `UpdateOptionItemInput` | `200 OptionItem` |

## Regras

- **Sabor:** `tierId` (no `POST` ou no `PATCH`) que não é faixa do tenant → `422 tier_not_found`, `details: [{ path: 'tierId', issue }]`. `color: null` no `PATCH` apaga a cor; ausente, não muda (decisão 63).
- **Grupo:** o par `minSelect`/`maxSelect` chega junto e já conferido pelo Zod (T12), então o check do banco nunca dispara. Ativar ou desativar um grupo não checa preço: os itens ativos de um grupo inativo já têm preço (6.3, como a T14 implementou).
- **Item, `POST`:** o `groupId` da URL que não é grupo do tenant → `404 not_found` (o recurso da URL, decisão 59). Grupo inativo é aceito. `lockCatalogPrices` e depois `assertCoversActiveSizes(prices)`.
- **Item, `PATCH`:**
  - com `prices` → trava e confere a cobertura, como a faixa;
  - **reativação** (`active: true` e o item estava inativo) → trava e confere a cobertura com os preços que valerão depois do `PATCH`: os do body, se vierem, senão os gravados. Falta → `422 prices_incomplete`, `details` por `sizeId` (bloqueio 3 de 6.3);
  - o item não muda de grupo.
- **Limite:** 200 sabores, 200 grupos e 200 itens por tenant (somando todos os grupos), contando os inativos → `422 catalog_limit_reached`.
- `version` e `404`/`409` como na T14.

## Critérios de aceite

**`pizza-catalog.flavors-options.test.ts`**, com `staffSetup()`:

- `POST flavors` sem `color` → `201`, `color: null`, `active: true`; `PizzaFlavor.strict()` aceita. Com `color: '#b45309'` → grava e aparece no catálogo público.
- `PATCH flavors` com `color: null` → a cor some; com `tierId` de outro tenant → `422 tier_not_found`, mesma resposta que um UUID aleatório.
- `PATCH flavors` com `active: false` → some do catálogo público; um quote com ele dá `422 flavor_not_found` (o caminho que a loja já trata).
- `POST option-groups` → `201`; `PATCH` com `{ minSelect: 1, maxSelect: 1 }` → `200`.
- `POST .../items` num grupo de outro tenant → `404 not_found`.
- `POST .../items` sem o preço da Grande → `422 prices_incomplete`, `details: [{ path: 'sizeId', issue: <Grande> }]`.
- **Bloqueio 3 de 6.3:** desativa o Bacon; ativa um tamanho novo, com preço só nas faixas (o Bacon inativo não bloqueia, T14); reativa o Bacon sem `prices` → `422 prices_incomplete`, apontando o tamanho novo. Reativa com `prices` completos → `200`.
- `PATCH option-items` com `prices` sem um tamanho ativo → `422`; os preços antigos continuam.
- CRUD com `409`: `PATCH` de sabor, de grupo e de item com `version` velho → `409`.
- Limite: com 200 sabores gravados à mão num tenant, o `POST flavors` → `422 catalog_limit_reached` (um teste basta para os três tipos desta tarefa, se o limite sair de uma função só; senão, um por tipo).

**Um teste com os três bloqueios de 6.3** (o aceite da spec pede "um teste prova que os três pontos bloqueiam"): em `pizza-catalog.flavors-options.test.ts`, um `describe('6.3: preços completos')` com três `it`, um por ponto, mesmo que repitam casos da T14. É o lugar que um revisor abre para conferir a regra.

**Matrizes, completas:**

- `ENDPOINTS` com as 13 rotas de 6.2; o teste "a matriz cobre todas as rotas de `/staff/pizza`" passa. Atendente e cozinha recebem `200` nos `GET` e `403` em todo o resto; entregador, `403` em tudo (o `403` para atendente em `catalog.manage` é um item do aceite).
- `BY_ID` com os 6 endpoints de `:id` (2 da T14 e 4 desta: `PATCH flavors`, `PATCH option-groups`, `POST option-groups/:groupId/items` e `PATCH option-items`). Cada um, com o id de B pelo dono de A → `404 not_found`, e o registro de B não muda.
- Z1 continua verde.

## Fora do escopo

Telas (T16–T20). Apagar qualquer coisa (decisão 61). Mover item de grupo.
