# T10 — Admin: disponibilidade, modo do esgotado, destaque do sabor e o aceite da 004

> Spec [004](../004-catalogo-geral.md): seções 11.2, 14.4 e 14.5 · Depende de: T06b e T09 (e, para o aceite, T08) · Modelo: Sonnet · **Revisão Opus: sim**

## Objetivo

- O balcão ganha a tela de disponibilidade: busca, um interruptor "Esgotado" por item e a hora em que ele volta.
- O dono e o gerente escolhem ali o modo do esgotado.
- O sabor de pizza ganha o campo "Destaque" no admin.
- A mensagem de "cardápio mudou" do produto deixa de falar em pizza.
- Fecha a 004: o roteiro manual, os docs e a conferência dos critérios da seção 14.5.

## Arquivos

```
packages/api-client/src/catalog-staff.ts                 novo: setAvailability, getCatalogSettings, putCatalogSettings
packages/api-client/src/index.ts                         + catalogStaffApi
packages/api-client/__tests__/endpoints.test.ts          + os três
packages/store-core/src/product/useAddProduct.ts         mensagem de catalog-changed (ver abaixo)
packages/store-core/test/useAddProduct.test.ts           a mensagem nova
apps/loja/src/__tests__/ProductDialog.test.ts            a mensagem nova (L4c)
apps/admin/src/modules/catalog-availability/routes.ts    novo: /cardapio/disponibilidade
apps/admin/src/modules/catalog-availability/availability.ts      novo: linhas, rótulo, busca
apps/admin/src/modules/catalog-availability/useAvailability.ts   novo: estado
apps/admin/src/modules/catalog-availability/pages/AvailabilityPage.vue
apps/admin/src/modules/pizza-catalog/flavor-form.ts      + featured
apps/admin/src/modules/pizza-catalog/tabs/FlavorsTab.vue + o interruptor "Destaque" e o selo na lista
apps/admin/src/router/routes.ts                          + availabilityRoutes
apps/admin/src/layouts/MainLayout.vue                    + item "Disponibilidade"
apps/admin/src/__tests__/api-mock.ts                     + os nomes novos
apps/admin/src/__tests__/availability.test.ts            novo
apps/admin/src/__tests__/flavor-form.test.ts             featured (ver "Testes que mudam")
docs/guides/demo-montador.md                             + seção "Produtos e esgotado"
docs/domains/produtos.md e docs/domains/catalogo.md      telas do admin, aceite
docs/specs/004-catalogo-geral.md                         só o status no cabeçalho (ver "Aceite")
```

## Mensagem do produto

No `useAddProduct`, a mensagem de `catalog-changed` passa a ser **"O cardápio mudou. Revise o produto."**. As de `price-changed` e `failed` continuam iguais. O `useAddToCart` da pizza não muda.

## `availability.ts`

```ts
export interface AvailabilityRow {
  target: AvailabilityTarget;
  id: string;
  section: string;          // título da seção
  name: string;
  parent: string | null;    // a variação mostra o produto; a opção mostra o grupo
  soldOut: boolean;
  until: string | null;
}

/** Só itens ativos (um item inativo já não aparece na loja). Ordem das seções abaixo. */
export function availabilityRows(pizza: StaffPizzaCatalog, products: StaffProductCatalog): AvailabilityRow[];
/** "Volta às 05:00" (hora de until em America/Sao_Paulo), "Até reativar", ou null se não está esgotado. */
export function availabilityLabel(row: Pick<AvailabilityRow, 'soldOut' | 'until'>): string | null;
/** Sem acento e sem caixa, no name e no parent. Busca vazia devolve tudo. */
export function filterRows(rows: readonly AvailabilityRow[], query: string): AvailabilityRow[];
```

**Seções, nesta ordem:**

1. "Sabores de pizza": os sabores ativos, na ordem do catálogo.
2. "Bordas e adicionais da pizza": as opções ativas de grupos ativos, com `parent` igual ao nome do grupo.
3. **Uma seção por categoria ativa:** cada produto ativo e, logo depois dele, as suas variações ativas, com `parent` igual ao nome do produto.
4. "Adicionais de produto": as opções ativas de grupos ativos, com `parent` igual ao nome do grupo.

Uma seção sem linhas não aparece.

## Estado e tela

`useAvailability`, no molde do `usePizzaCatalog`:

- **Leitura:** carrega em paralelo o catálogo de pizza do admin, o de produtos e as configurações.
- **Permissões:** `canToggle` vem de `catalog.toggle_availability`, e `canManage` de `catalog.manage`.
- **Gravação:** `toggle(row)` chama o `setAvailability({ target, id, soldOut: !row.soldOut })` pelo `save` e recarrega. O `setMode(mode)` chama o `putCatalogSettings` com o `version` atual. Um `409` recarrega e mostra a `CONFLICT_MESSAGE`.

`AvailabilityPage.vue`, em `/cardapio/disponibilidade`, com `catalog.read`, título "Disponibilidade":

- **No topo:** o campo de busca e, para quem tem `canManage`, o seletor "Esgotado volta" com as opções "Às 05:00 do dia seguinte" (`next_day`) e "Só quando alguém reativar" (`manual`). Quem não tem `canManage` vê o modo como texto.
- **As seções:** cada linha tem o nome, o `parent` em texto menor, o interruptor "Esgotado" (desabilitado sem `canToggle`) e o rótulo do `availabilityLabel`.
- **Em celular**, a lista ocupa a largura toda. É a tela que fica aberta no balcão.

**Menu lateral:** "Disponibilidade" (ícone `event_busy`), com `catalog.read`, logo depois de "Produtos".

## Destaque do sabor

- `FlavorFormValues` ganha `featured: boolean`, com `false` no novo. O `toCreateFlavor` e o `flavorChanges` passam a levar o campo.
- No `FlavorsTab`, o formulário ganha o interruptor "Destaque", e a lista mostra o selo "Destaque" ao lado do nome.

## Testes que mudam

Só estes podem mudar de asserção:

1. `flavor-form.test.ts`: os objetos esperados de `toFlavorForm` e `toCreateFlavor` ganham `featured`.
2. A mensagem de `catalog-changed` do produto, no `useAddProduct.test.ts` e no `ProductDialog.test.ts` (L4c).

## Critérios de aceite

No `availability.test.ts`, com os fixtures do admin (o `staffCatalog()` da pizza e o `staffProductCatalog()` da T09):

| # | Caso | Esperado |
|---|---|---|
| M4 | `availabilityLabel` com `until` `2026-12-04T08:00:00.000Z` | "Volta às 05:00" |
| M5 | `availabilityLabel` esgotado sem `until` · não esgotado | "Até reativar" · `null` |
| M6 | `filterRows` com "coca" | Só a linha da Coca-Cola e as das variações dela |
| M15 | `filterRows` com "PUDIM" e com "acucar" para um item "Açúcar" | Acha, sem caixa e sem acento |
| M16 | `availabilityRows` com um sabor inativo e uma variação inativa | Nenhum dos dois aparece |
| M17 | `availabilityRows` do cardápio de demonstração | As seções na ordem da tabela acima, e as variações logo depois do produto delas |
| M18 | `toggle` de uma linha | Chama o `setAvailability` com `soldOut` invertido e recarrega |
| M19 | `canToggle` da cozinha · `canManage` da cozinha | `true` · `false` |
| M20 | `toCreateFlavor` sem mexer no destaque | `featured: false` |

## Aceite da 004 (seções 14.4 e 14.5 da spec)

1. **Roteiro manual.** Escreva no `demo-montador.md` a seção "Produtos e esgotado", com os passos da 14.4. Siga o roteiro se conseguir subir o `npm run dev` (Postgres pela `DATABASE_URL`; não use `pg_isready` sem host) e relate cada passo. Se não conseguir abrir um navegador, diga isso no relatório: a condutora passa o roteiro ao usuário.
   1. Como `dono@forno-alto.test`: criar a categoria "Lanches", um X-Bacon com duas variações e um grupo ligado, e vê-los na loja em até 10 s.
   2. Como `atendente@forno-alto.test`: esgotar a Calabresa na Disponibilidade e ver o selo na loja e no montador.
2. **Critérios automáticos.** Confira que os testes Q, A, B, S, L, M e o E5 existem e passam. Liste no relatório o arquivo de cada grupo. Se faltar algum ID, **não** o crie aqui: relate.
3. **Docs.** O `produtos.md` precisa descrever tudo o que existe. O `catalogo.md` aponta para ele no esgotado e no destaque.
4. **Status.** No cabeçalho da spec, o status passa a "aprovada; 004a a 004d entregues". O ROADMAP **não** muda nesta tarefa, porque a 004 só fica Concluída depois do merge (workflow).

## Fora do escopo

- Fuso e horário por loja: spec 005.
- Histórico de quem esgotou o quê.

## Ao terminar

Relatório da etapa 5, com:

- os critérios M4 a M6 e M15 a M20, um a um;
- os testes que mudaram, com o antes e o depois;
- o roteiro manual, passo a passo, ou o motivo de não ter rodado;
- a lista Q, A, B, S, L, M, E5 → arquivo;
- qualquer desvio, com o motivo.

Commit local, sem push.
