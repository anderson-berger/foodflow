# T06a — Esgotado e destaque na pizza

> Spec [004](../004-catalogo-geral.md): D7, D9, D12, seções 8 e 12 · Depende de: T05 · Modelo: Sonnet · **Revisão Opus: sim**
> A T06 do plano foi dividida em duas (ver "Ajustes" no [README](README.md)). Esta é a metade da pizza: ler e mostrar o esgotado e o destaque. A gravação do esgotado é da T06b.

## Objetivo

O catálogo de pizza passa a dizer quais sabores estão em destaque e quais sabores e opções estão esgotados. O `quotePizza` recusa o sabor e a opção esgotados. O admin grava o destaque do sabor. Nenhuma tela muda: a loja passa a usar esses campos na T07, e o admin, na T10.

## Arquivos

```
packages/contracts/src/pizza.ts                    campos novos, PIZZA_ERROR_CODES
packages/contracts/test/pizza.test.ts              contagem dos códigos (ver "Testes que mudam")
packages/pizza-pricing/src/quote.ts                passos 5b e 9b
packages/pizza-pricing/test/quote.test.ts          + B11, B12, B13
packages/pizza-pricing/test/fixture.ts             + featured e soldOut false
apps/api/src/modules/pizza-catalog/pizza-catalog.repository.ts   esgotado efetivo no SQL
apps/api/src/modules/pizza-catalog/pizza-catalog.mapper.ts       campos novos
apps/api/src/modules/pizza-catalog/pizza-catalog.service.ts      respostas relidas com o esgotado
apps/api/src/modules/pizza-catalog/pizza-catalog.seed.ts         featured no seed; Calabresa em destaque
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.availability.test.ts   novo
apps/api/src/modules/pizza-catalog/__tests__/pizza-catalog.public.test.ts         teste de chaves
packages/store-core/testing/catalog-fixture.ts     + featured e soldOut false
apps/admin/src/modules/pizza-catalog/rules-preview.ts   featured e soldOut no catálogo de prévia
apps/admin/src/__tests__/fixtures.ts               + featured e availability
docs/domains/catalogo.md                           esgotado e destaque
```

Outros fixtures que o `typecheck` apontar recebem os campos novos com valor neutro (`featured: false`, `soldOut: false`, `availability: { soldOut: false, until: null }`). **Nenhuma asserção muda**, fora as listadas em "Testes que mudam".

## Contratos (`pizza.ts`)

```ts
import { Availability } from './product.js';   // { soldOut, until }, criado na T04
```

| Schema | Mudança |
|---|---|
| `PublicPizzaCatalog.flavors[]` | + `featured: z.boolean()`, `soldOut: z.boolean()` |
| `PublicPizzaCatalog.optionGroups[].items[]` | + `soldOut: z.boolean()` |
| `PizzaFlavor` (admin) | + `featured: z.boolean()`, `availability: Availability` |
| `OptionItem` (admin) | + `availability: Availability` |
| `FlavorFields` | + `featured: z.boolean()`. No `CreatePizzaFlavorInput`, `.default(false)`. O `UpdatePizzaFlavorInput` já herda como opcional pelo `.partial()` |
| `PIZZA_ERROR_CODES` | `'flavor_sold_out'` logo depois de `'flavor_not_found'`, e `'option_sold_out'` logo depois de `'option_duplicated'` |

## `quotePizza`

Dois passos novos. A numeração dos comentários existentes não muda: os novos são "5b" e "9b".

```ts
  // 5b. Nenhum sabor está esgotado (spec 004, D9).
  for (const { flavor } of chosen) {
    if (flavor.soldOut) return fail('flavor_sold_out', { flavorId: flavor.id });
  }
```

Ele fica logo depois do laço do passo 5 e antes do passo 6.

```ts
  // 9b. Nenhuma opção está esgotada (spec 004, D9).
  for (const { item } of selected) {
    if (item.soldOut) return fail('option_sold_out', { itemId: item.id });
  }
```

Ele fica logo depois do passo 9 e antes do passo 10.

## API

**Leitura com o esgotado efetivo (D7).** Use o mesmo SQL da T03 (`soldOutNow`, no `product-catalog.repository.ts`), copiado para o repository da pizza. Não importe do outro módulo. Ele entra em:

- `loadActiveCatalog`: `pizzaFlavors` e `optionItems` (o catálogo público);
- `loadFullCatalog`: as mesmas duas tabelas (o catálogo do admin);
- as funções que leem um sabor ou uma opção para responder depois de gravar.

**O relógio é o do banco.** Não use o `ctx.clock` para o esgotado. Os testes da API rodam com um relógio falso em 01/01/2026, e o `now()` do banco é o real. Misturar os dois faria um esgotado "futuro" parecer vencido.

**Mapper:**

- público: `featured: row.featured`, `soldOut: row.soldOutNow`;
- admin: `featured` e `availability: { soldOut: row.soldOutNow, until: row.soldOutNow ? iso(row.soldOutUntil) : null }`.

**Respostas de gravação:** hoje o `createFlavor` e o `updateFlavor` respondem com a linha do `returningAll()`, que não tem o `soldOutNow`. Passe a reler o sabor pela consulta com o esgotado, como o `readItem` já faz com a opção. O `readItem` também passa a trazer o esgotado.

**Destaque:** o `featured` entra no `insertFlavor` e no `updateFlavor` pelos inputs. Não há regra além do Zod.

**Seed:** o `PizzaCatalogSeed.flavors[]` ganha `featured?: boolean` (padrão `false`), e a Calabresa do `DEMO_PIZZA_SEED` ganha `featured: true` (spec 12). Um banco local já semeado não muda: a Calabresa só vira destaque num banco novo, ou pelo admin.

**Admin, `rules-preview.ts`:** o `previewCatalog` monta um `PublicPizzaCatalog`. Ele passa `featured` do sabor e **`soldOut: false` sempre**, nos sabores e nas opções. A aba Regras mostra a regra de preço, não a disponibilidade da noite. Escreva isso num comentário.

## Critérios de aceite

**`pizza-pricing/test/quote.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| B11 | Calabresa esgotada, numa meio a meio com a Margherita | `flavor_sold_out`, com `details` `{ flavorId }` da Calabresa |
| B12 | Catupiry esgotado na borda | `option_sold_out`, com `details` `{ itemId }` |
| B13 | Um sabor inexistente e outro esgotado · a mesma opção duas vezes, esgotada | `flavor_not_found` · `option_duplicated` (a ordem nova) |

**`pizza-catalog.availability.test.ts`** (novo). O esgotado é gravado com um `UPDATE` direto no banco, porque a rota é da T06b:

| # | Caso | Esperado |
|---|---|---|
| D1 | Sabor com `sold_out` e `until` no futuro · no passado · nulo | No público, `soldOut` `true` · `false` · `true`. No admin, `availability` igual, com `until` em ISO só no primeiro |
| D2 | Opção esgotada | `soldOut: true` no público e `availability.soldOut` no admin |
| D3 | Cotar uma pizza com o sabor esgotado pela rota pública | `422 flavor_sold_out` |
| D4 | `PATCH /staff/pizza/flavors/:id` com `featured: true` | `200`, com `featured: true` na resposta e no catálogo público. O `version` sobe |
| D5 | `POST` de sabor sem `featured` | `featured: false` |
| D6 | Loja do `DEMO_PIZZA_SEED` | Só a Calabresa com `featured: true` |
| D7 | Resposta do `PATCH` de um sabor esgotado | Traz o `availability` esgotado (a resposta foi relida) |

## Testes que mudam

Estes são os únicos que podem mudar de asserção, e só no que está descrito:

1. `contracts/test/pizza.test.ts`, "os 15 códigos novos (6.5) respondem 422": a contagem vira 17 e o título passa a citar a spec 004.
2. `pizza-catalog.public.test.ts`, "não tem nenhum campo fora do PublicPizzaCatalog": as chaves esperadas de `flavors` ganham `featured,soldOut`, e as de `items` ganham `soldOut`.
3. Se o teste de chaves do catálogo do admin existir (`pizza-catalog.routes.test.ts`), ele ganha `featured,availability` nos sabores e `availability` nas opções.

Fora isso, **todos os testes atuais passam sem mudança**, inclusive o e2e do montador. Rode o `npm run e2e`.

## Fora do escopo

- A rota de esgotar, o modo `next_day`/`manual` e a permissão: T06b.
- O montador e a lista de sabores da loja usarem o esgotado e o destaque: T07 e T08.
- O campo "Destaque" na tela do sabor: T10.

## Ao terminar

Relatório da etapa 5: B11 a B13 e D1 a D7, um a um, os testes que mudaram (com o antes e o depois de cada asserção), a saída do e2e e qualquer desvio, com o motivo. Commit local, sem push.
