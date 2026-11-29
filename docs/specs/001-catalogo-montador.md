# Spec 001 — Catálogo de pizzas e montador

> Épico: Catálogo · Versão: v2 (29/11/2026) · Status: aprovada em 29/11/2026; 001a quebrada em tarefas (`001/`)
> Gabarito: Spec 000 v3.5. Tudo que esta spec não diz segue a 000; **se as duas divergirem, a 000 vale**, a não ser que esta spec proponha uma decisão nova (seção 2).
> Dividida em três fatias, cada uma com seu próprio aceite: **001a** (motor de preço + leitura pública), **001b** (cadastro no admin), **001c** (montador na loja).

## 1. Objetivo

O restaurante cadastra tamanhos, sabores, bordas e adicionais uma vez, e o cliente monta a pizza na loja vendo a pizza dividida e o preço calculado por uma regra explícita. O servidor recalcula tudo; o preço calculado no cliente serve só para exibição.

## 2. Decisões novas que esta spec propõe

Aprovadas com a v2: estão no `decisoes.md` como Travada.

| # | Proposta | Por quê, em uma linha |
|---|---|---|
| 58 | O cálculo do preço da pizza é uma função pura num pacote novo, **`packages/pizza-pricing`**, que só importa `packages/contracts`. A API e a loja importam esse pacote | O preço exibido e o cobrado saem do mesmo código, e o pacote não leva I/O para o front |
| 59 | **`422`** para regra de negócio violada numa entrada que passou no Zod, com códigos em `snake_case` registrados em `errors.ts`, como os outros. Uma referência inválida **dentro do body** (como um sabor inexistente ou de outro tenant) é `422 <coisa>_not_found`; o `404 not_found` continua valendo para o recurso da URL | `400` diz que a forma está errada, `422` que a combinação não é permitida, e o front trata os dois de jeitos diferentes |
| 60 | O `POST .../pizza/quote` é público e não passa pelo `originGuard`. Ele não tem sessão, não lê cookie e não grava nada, então não há CSRF a evitar. A regra de origem para um `POST` público **que grava** (o checkout) continua para a ADR da fatia de pedidos (7.5 da 000) | Não antecipa uma decisão que pertence a pedidos |
| 61 | O catálogo é **do tenant**, não da unidade. Itens nunca são apagados, só desativados (`active = false`) | Simplifica o MVP; catálogo por unidade só entra com uma ADR quando houver um tenant com duas unidades e cardápios diferentes |

## 3. Glossário

| Termo | Significado |
|---|---|
| Tamanho | Pequena, Média... Define quantos sabores cabem (`max_flavors`) e quantas fatias tem |
| Sabor | Calabresa, Margherita... Pertence a uma categoria (`savory` ou `sweet`) e a uma faixa de preço |
| Faixa de preço | Tradicional, Especial, Doce... Tem um preço por tamanho |
| Fração | Cada parte da pizza. Com k sabores escolhidos (contando repetições), cada fração vale 1/k. Cada fração tem uma posição de 0 a k−1 |
| Grupo de opções | Borda, Adicionais... Tem mínimo e máximo de escolhas |
| Opção | Catupiry, Bacon... Pertence a um grupo e tem um preço por tamanho |

## 4. Banco de dados (fatia 001a)

Uma migration: `packages/db/migrations/AAAAMMDDHHMMSS_pizza_catalog.sql`. Ela segue as convenções 5.2 e o RLS da 5.5 da 000 em **todas** as tabelas. G1 a G3 reprovam o que faltar.

```sql
create table pizza_sizes (
  id            uuid not null,
  tenant_id     uuid not null references tenants (id),
  name          text not null check (length(name) between 1 and 40),
  diameter_cm   integer check (diameter_cm between 10 and 80),
  slices        integer not null check (slices between 1 and 24),
  max_flavors   integer not null check (max_flavors between 1 and 4),
  sort          integer not null default 0,
  active        boolean not null default false,       -- nasce inativo; ativar exige preços completos (6.3)
  version       integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (id),
  unique (tenant_id, id)
);

create table price_tiers (
  id, tenant_id, name (1..40), sort, version, created_at, updated_at   -- mesmo molde de pizza_sizes
);

create table price_tier_prices (
  tenant_id     uuid not null,
  tier_id       uuid not null,
  size_id       uuid not null,
  price_cents   integer not null check (price_cents between 0 and 1000000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (tenant_id, tier_id, size_id),
  foreign key (tenant_id, tier_id) references price_tiers (tenant_id, id) on delete cascade,
  foreign key (tenant_id, size_id) references pizza_sizes (tenant_id, id) on delete cascade
);

create table pizza_flavors (
  id, tenant_id,
  name          text not null check (length(name) between 1 and 60),
  description   text not null default '' check (length(description) <= 300),
  category      text not null check (category in ('savory', 'sweet')),
  tier_id       uuid not null,                         -- FK composta (tenant_id, tier_id) → price_tiers
  sort, active (default true), version, created_at, updated_at
);

create table option_groups (
  id, tenant_id,
  name                text not null check (length(name) between 1 and 40),
  min_select          integer not null check (min_select >= 0),
  max_select          integer not null check (max_select >= 1),
  allow_per_fraction  boolean not null default false,
  sort, active (default true), version, created_at, updated_at,
  check (min_select <= max_select)
);

create table option_items (
  id, tenant_id,
  group_id      uuid not null,                         -- FK composta → option_groups
  name          text not null check (length(name) between 1 and 60),
  sort, active (default true), version, created_at, updated_at
);

create table option_item_prices (
  -- mesmo molde de price_tier_prices, com item_id → option_items
);

create table pizza_settings (
  tenant_id                uuid not null references tenants (id),
  pricing_rule             text not null default 'highest' check (pricing_rule in ('highest', 'average')),
  fraction_option_pricing  text not null default 'full' check (fraction_option_pricing in ('full', 'proportional')),
  allow_mixed_categories   boolean not null default true,
  version, created_at, updated_at,
  primary key (tenant_id)
);
```

As linhas abreviadas (`id, tenant_id, sort, ...`) seguem exatamente o molde de `pizza_sizes`. A migration é escrita por extenso.

Exceções às convenções 5.2, de propósito:

- As tabelas de preço (`*_prices`) e a `pizza_settings` não têm `id`. A chave é composta, e elas são editadas sempre pela entidade-mãe. Por isso, não têm `version` próprio, exceto a `pizza_settings`, que é editável sozinha.
- `pizza_settings` sem linha = padrões. O service devolve os padrões com `version: 0`; o primeiro `PUT` com `version: 0` cria a linha.

Configurações da pizzaria:

| Campo | Valores | Padrão |
|---|---|---|
| `pricingRule` | `highest` (sabor mais caro) · `average` (média das frações) | `highest` |
| `fractionOptionPricing` | `full` (o adicional cobra o preço cheio mesmo em uma fração) · `proportional` (cobra pela parte da pizza que leva o adicional) | `full` |
| `allowMixedCategories` | salgado e doce na mesma pizza | `true` |

"Proporcional" não é uma terceira regra de preço de sabor. Como as frações são iguais, o resultado é o mesmo de `average`, que já conta os sabores repetidos.

Borda e Adicionais são só grupos configurados de um certo jeito, sem tipo especial no banco:

- **Borda:** `min_select = 1`, `max_select = 1`, `allow_per_fraction = false`, com uma opção "Sem borda recheada" de preço 0.
- **Adicionais:** `min_select = 0`; o `allow_per_fraction` fica a critério da pizzaria.

O `dev:seed` (T05 da 000) ganha um catálogo para o `forno-alto`, com os dados da seção 7. O `nonna-verde` fica sem catálogo, para testar o caso vazio.

## 5. Cálculo do preço (fatia 001a)

Mora em `packages/pizza-pricing/src/quote.ts` (decisão 58):

```ts
export function quotePizza(catalog: PizzaCatalog, input: PizzaItemInput): QuoteResult;
// QuoteResult = { ok: true; quote: PizzaQuote } | { ok: false; error: PizzaErrorCode; details?: Record<string, unknown> }
```

A função é pura: sem I/O, sem relógio e sem exceção para erro de regra. O `catalog` é o mesmo `PublicPizzaCatalog` que a loja recebe (seção 8), só com itens ativos. A API monta esse catálogo no `withTenant`, chama a função e converte `ok: false` em `AppError(code, details)` → `422`.

### 5.1 Fórmula

```
k        = número de frações
p_i      = preço da faixa do sabor da fração i no tamanho escolhido
base     = highest → max(p_i)
           average → div_half_up(soma(p_i), k)
opção na pizza inteira = preço da opção no tamanho
opção em m frações     = full         → preço da opção no tamanho
                         proportional → div_half_up(preço × m, k)
unitário = base + soma das opções
total    = unitário × quantidade
```

`div_half_up(a, b) = Math.floor((2 * a + b) / (2 * b))` usa só inteiros, sem ponto flutuante. Todos os valores são `>= 0`.

### 5.2 Validação: ordem fixa, primeiro erro vence

O Zod já barrou a forma (UUIDs, `fractions` com no máximo 4, quantidade de 1 a 50). Daqui em diante, a função devolve **um** erro, o primeiro desta lista:

| # | Verificação | Código (`422`) | `details` |
|---|---|---|---|
| 1 | Tamanho existe e está ativo | `size_not_found` | — |
| 2 | Pelo menos 1 fração | `no_flavors` | — |
| 3 | k ≤ `max_flavors` do tamanho | `too_many_flavors` | `{ maxFlavors }` |
| 4 | As posições das frações são exatamente 0..k−1, sem repetir | `invalid_fraction_positions` | — |
| 5 | Todo sabor existe e está ativo | `flavor_not_found` | `{ flavorId }` |
| 6 | Com `allowMixedCategories = false`, todos os sabores são da mesma categoria | `mixed_categories_not_allowed` | — |
| 7 | Toda faixa usada tem preço no tamanho | `price_not_configured` | `{ tierId }` |
| 8 | Toda opção existe, está ativa e o grupo dela está ativo | `option_not_found` | `{ itemId }` |
| 9 | Nenhum `itemId` repete na lista de opções. Isso cobre a mesma opção na pizza inteira e numa fração ao mesmo tempo; para pôr uma opção em várias frações, a entrada lista todas elas em `fractions` | `option_duplicated` | `{ itemId }` |
| 10 | `fractions` de uma opção, quando presente, não é vazio, não repete e só tem posições < k | `invalid_fraction_positions` | `{ itemId }` |
| 11 | Uma opção com `fractions` presente pertence a um grupo com `allowPerFraction = true` | `option_not_allowed_per_fraction` | `{ itemId }` |
| 12 | Toda opção tem preço no tamanho | `price_not_configured` | `{ itemId }` |
| 13 | Para cada grupo ativo, o número de opções distintas escolhidas fica entre `minSelect` e `maxSelect` (os grupos com `minSelect = 0` e nada escolhido passam) | `option_group_min_not_met` / `option_group_max_exceeded` | `{ groupId }` |

Sabor, tamanho ou opção de outro tenant não existem no catálogo carregado, então caem nos mesmos códigos e com a mesma resposta de um id inexistente. A resposta nunca revela que o item existe em outro tenant.

### 5.3 Rótulos

- `fractions[i].label`: `"1/3"`, `"1/2"`... e `"Inteira"` quando k = 1.
- `summary`: os sabores agrupados na ordem da primeira posição em que aparecem, com a soma das frações simplificada. Exemplos: `"2/3 Calabresa · 1/3 Margherita"`, `"1/2 Calabresa · 1/2 Margherita"` e `"Calabresa (inteira)"`.

## 6. API

### 6.1 Leitura pública (fatia 001a)

| Método e rota | Permissão | Comportamento |
|---|---|---|
| `GET /api/public/stores/by-host/:host/pizza/catalog` | `public: true` | Resolve o host como o `by-host` da T10 (consulta global **antes** do `withTenant`). Devolve `PublicPizzaCatalog`, só com itens ativos e só os grupos que têm pelo menos uma opção ativa. Tenant sem catálogo → listas vazias e `settings` padrão. `Cache-Control: public, max-age=10` |
| `POST /api/public/stores/by-host/:host/pizza/quote` | `public: true` | Body `PizzaItemInput`. `200 PizzaQuote` ou `422` (5.2). `Cache-Control: no-store`. Não grava nada (decisão 60) |

O host é validado com o mesmo schema da T10; host desconhecido ou tenant `suspended` → `404 not_found`.

### 6.2 Admin (fatia 001b)

Todas ficam em `/api/staff/pizza/*`. As listas não são paginadas, porque um catálogo de pizza é pequeno. O limite é de 200 itens por tipo, checado na criação: acima disso, `422 catalog_limit_reached`.

| Método e rota | Permissão | Comportamento |
|---|---|---|
| `GET /api/staff/pizza/catalog` | `catalog.read` | Tudo de uma vez, **inclusive os inativos**: `StaffPizzaCatalog` |
| `POST /api/staff/pizza/sizes` | `catalog.manage` | Cria inativo. `201 PizzaSize` |
| `PATCH /api/staff/pizza/sizes/:sizeId` | `catalog.manage` | Com `version` (mesma regra de Unidades). Ativar sem preços completos (6.3) → `422 prices_incomplete` |
| `POST /api/staff/pizza/tiers` | `catalog.manage` | Body com `prices`, que precisa cobrir todo tamanho ativo. `201 PriceTier` |
| `PATCH /api/staff/pizza/tiers/:tierId` | `catalog.manage` | Com `version`; `prices`, quando enviado, substitui todos os preços da faixa |
| `POST /api/staff/pizza/flavors` | `catalog.manage` | `201 PizzaFlavor`; `tierId` inexistente → `422 tier_not_found` |
| `PATCH /api/staff/pizza/flavors/:flavorId` | `catalog.manage` | Com `version` |
| `POST /api/staff/pizza/option-groups` | `catalog.manage` | `201 OptionGroup` |
| `PATCH /api/staff/pizza/option-groups/:groupId` | `catalog.manage` | Com `version` |
| `POST /api/staff/pizza/option-groups/:groupId/items` | `catalog.manage` | Body com `prices` cobrindo todo tamanho ativo. `201 OptionItem` |
| `PATCH /api/staff/pizza/option-items/:itemId` | `catalog.manage` | Com `version`; `prices` substitui todos os preços da opção |
| `GET /api/staff/pizza/settings` | `catalog.read` | `PizzaSettings` (`version: 0` sem linha) |
| `PUT /api/staff/pizza/settings` | `catalog.manage` | Com `version` (`0` cria). `409` se não bater |

O `version` sobe quando os preços da faixa ou da opção são trocados pelo `PATCH` da entidade-mãe.

### 6.3 Preços completos

Regra: **todo par (faixa × tamanho ativo) e (opção ativa × tamanho ativo) tem preço** (o preço pode ser 0). Quem garante isso é o admin, em três pontos:

- ativar um tamanho exige preço em toda faixa e em toda opção ativa → senão, `422 prices_incomplete`, com `details: { missing: [{ tierId? , itemId? }] }`;
- criar uma faixa ou uma opção exige `prices` para todo tamanho ativo;
- reativar uma opção exige preço para todo tamanho ativo.

O `price_not_configured` do cálculo (5.2, itens 7 e 12) continua existindo como defesa e não deve aparecer na prática. Um teste prova que os três pontos acima bloqueiam.

### 6.4 Permissões

Novas entradas em `packages/contracts/src/authz.ts`:

| Papel | `catalog.read` | `catalog.manage` |
|---|---|---|
| owner | ✔ | ✔ |
| manager | ✔ | ✔ |
| attendant | ✔ | |
| kitchen | ✔ | |
| courier | | |

> Proposta de produto: dono e gerente cadastram; atendente e cozinha só consultam.

O escopo de unidade não se aplica, porque o catálogo é do tenant (decisão 61).

### 6.5 Erros novos

Vão para `packages/contracts/src/errors.ts`, todos com HTTP `422` (decisão 59): `size_not_found`, `no_flavors`, `too_many_flavors`, `invalid_fraction_positions`, `flavor_not_found`, `mixed_categories_not_allowed`, `price_not_configured`, `option_not_found`, `option_duplicated`, `option_not_allowed_per_fraction`, `option_group_min_not_met`, `option_group_max_exceeded`, `prices_incomplete`, `tier_not_found`, `catalog_limit_reached`.

### 6.6 Eventos

Nenhum nesta spec. O cache público é de 10 s e se resolve sozinho. Eventos do catálogo entram quando houver um consumidor real.

## 7. Critérios de aceite do cálculo (fatia 001a)

Dados (o mesmo seed do `forno-alto`): Média (`max_flavors` 2) e Grande (`max_flavors` 3). Tradicional: M = 4990, G = 6490. Especial: M = 5790, G = 7490. Calabresa e Margherita são Tradicional, 4 Queijos é Especial e Chocolate é uma doce Tradicional. Borda: Sem borda (0), Catupiry (M = 800, G = 1000). Adicionais, com `allowPerFraction = true`: Bacon (M = 600, G = 800).

Salvo dito o contrário, os casos usam a borda Sem borda, quantidade 1 e as configurações padrão.

Testes da função pura (`packages/pizza-pricing/test/quote.test.ts`):

| # | Cenário | Esperado |
|---|---|---|
| P1 | M, Calabresa + 4 Queijos, `highest` | base 5790 |
| P2 | Mesmo do P1, `average` | base 5390 |
| P3 | G, Calabresa + Calabresa + 4 Queijos, `average` | base `div_half_up(20470, 3)` = 6823; summary `"2/3 Calabresa · 1/3 4 Queijos"` |
| P4 | G, só Calabresa | k = 1, label `"Inteira"`, base 6490 |
| P5 | M, 3 sabores | `too_many_flavors`, `{ maxFlavors: 2 }` |
| P6 | 0 frações | `no_flavors` |
| P7 | Calabresa + Chocolate com `allowMixedCategories = false` | `mixed_categories_not_allowed` |
| P8 | Sem borda e Catupiry juntas | `option_group_max_exceeded` |
| P9 | Nenhuma borda | `option_group_min_not_met` |
| P10 | Catupiry com `fractions: [0]` | `option_not_allowed_per_fraction` |
| P11 | G, 3 frações, Bacon só na fração 0, `full` | opções +800 |
| P12 | Mesmo do P11, `proportional` | opções +`div_half_up(800, 3)` = +267 |
| P13 | Bacon na pizza inteira e Bacon na fração 0 | `option_duplicated` |
| P14 | `flavorId` que não está no catálogo | `flavor_not_found` |
| P15 | Posições `[0, 0]` ou `[0, 2]` | `invalid_fraction_positions` |
| P16 | Bacon com `fractions: [3]` num pedido de k = 3 | `invalid_fraction_positions` |
| P17 | Faixa sem preço no tamanho (catálogo montado à mão) | `price_not_configured` |
| P18 | P1 com quantidade 3 | unitário 5790, total 17370 |
| P19 | Vários erros juntos (tamanho inativo e 0 frações) | só o primeiro da ordem de 5.2: `size_not_found` |

Testes da API (`modules/pizza-catalog/__tests__/`):

| # | Cenário | Esperado |
|---|---|---|
| Q1 | `GET .../pizza/catalog` do `forno-alto` | só itens ativos; nenhum campo de `StaffPizzaCatalog` que não esteja no `PublicPizzaCatalog` (o teste compara as chaves) |
| Q2 | `POST .../pizza/quote` do P1 | `200`, igual ao resultado da função pura |
| Q3 | Quote com um sabor que existe no tenant B, feito pelo host do tenant A | `422 flavor_not_found`, resposta idêntica à de um UUID aleatório |
| Q4 | Body com um campo `unitPriceCents` inventado | ignorado pelo Zod; o preço é o do servidor |
| Q5 | Host desconhecido | `404 not_found` |
| Q6 | Quote | `Cache-Control: no-store`; catálogo: `public, max-age=10` |

## 8. Contratos (fatia 001a)

`packages/contracts/src/pizza.ts`, no formato de `units.ts` (Zod 4):

```ts
import { z } from 'zod';

const cents = z.number().int().min(0);
const position = z.number().int().min(0).max(3);

export const PizzaCategory = z.enum(['savory', 'sweet']);
export const PricingRule = z.enum(['highest', 'average']);
export const FractionOptionPricing = z.enum(['full', 'proportional']);
const SizePrice = z.object({ sizeId: z.uuid(), priceCents: cents });

// ── Entrada da loja ────────────────────────────────────────────────
export const PizzaFractionInput = z.object({ position, flavorId: z.uuid() });

export const PizzaOptionInput = z.object({
  itemId: z.uuid(),
  fractions: z.array(position).max(4).optional(), // ausente = pizza inteira
});

export const PizzaItemInput = z.object({
  sizeId: z.uuid(),
  fractions: z.array(PizzaFractionInput).max(4),   // vazio passa no Zod e vira 422 no_flavors (5.2)
  options: z.array(PizzaOptionInput).max(20).default([]),
  quantity: z.number().int().min(1).max(50),
  notes: z.string().trim().max(140).optional(),
});
export type PizzaItemInput = z.infer<typeof PizzaItemInput>;

export const PizzaQuote = z.object({
  pricingRule: PricingRule,
  baseCents: cents,
  optionsCents: cents,
  unitPriceCents: cents,
  totalCents: cents,
  summary: z.string(),                              // "2/3 Calabresa · 1/3 Margherita"
  fractions: z.array(z.object({ position, flavorId: z.uuid(), flavorName: z.string(), label: z.string() })),
  options: z.array(z.object({
    itemId: z.uuid(), name: z.string(), groupId: z.uuid(),
    fractions: z.array(position).nullable(),        // null = pizza inteira
    priceCents: cents,                              // já com a regra full/proportional aplicada
  })),
});
export type PizzaQuote = z.infer<typeof PizzaQuote>;

// ── Catálogo público ───────────────────────────────────────────────
export const PublicPizzaCatalog = z.object({
  settings: z.object({ pricingRule: PricingRule, fractionOptionPricing: FractionOptionPricing, allowMixedCategories: z.boolean() }),
  sizes: z.array(z.object({ id: z.uuid(), name: z.string(), diameterCm: z.number().int().nullable(), slices: z.number().int(), maxFlavors: z.number().int() })),
  tiers: z.array(z.object({ id: z.uuid(), name: z.string(), prices: z.array(SizePrice) })),
  flavors: z.array(z.object({ id: z.uuid(), name: z.string(), description: z.string(), category: PizzaCategory, tierId: z.uuid() })),
  optionGroups: z.array(z.object({
    id: z.uuid(), name: z.string(), minSelect: z.number().int(), maxSelect: z.number().int(), allowPerFraction: z.boolean(),
    items: z.array(z.object({ id: z.uuid(), name: z.string(), prices: z.array(SizePrice) })),
  })),
});
export type PublicPizzaCatalog = z.infer<typeof PublicPizzaCatalog>;
// Listas já ordenadas por (sort, name).
```

Os contratos do admin (fatia 001b) ficam no mesmo arquivo e seguem o molde de `Unit` / `CreateUnitInput` / `UpdateUnitInput` de 10.2:

- **Entidades:** `PizzaSize`, `PriceTier` (com `prices`), `PizzaFlavor`, `OptionGroup`, `OptionItem` (com `prices`) e `PizzaSettings`. Todas têm `id` (exceto a settings), `active`, `sort`, `version`, `createdAt` e `updatedAt`.
- **Entradas:** `Create…Input`, com os limites do DDL da seção 4, e `Update…Input`, com `version` obrigatório e pelo menos um campo além dele. `PutPizzaSettingsInput` tem os três campos e o `version`.
- **Catálogo do admin:** `StaffPizzaCatalog` tem as mesmas listas do público, com as entidades completas e inclusive os inativos.
- **Params:** `SizeIdParams`, `TierIdParams`, `FlavorIdParams`, `GroupIdParams` e `ItemIdParams`.

A 001b escreve esses schemas na primeira tarefa, e o Opus revisa antes de seguir.

## 9. Onde mora

```
packages/pizza-pricing/                 decisão 58
├─ src/quote.ts                         quotePizza (5)
├─ src/labels.ts                        frações e summary (5.3)
├─ src/index.ts
└─ test/quote.test.ts                   P1–P19

apps/api/src/modules/pizza-catalog/     copia a estrutura de modules/units/
├─ index.ts
├─ pizza-catalog.public.routes.ts       6.1 (001a)
├─ pizza-catalog.routes.ts              6.2 (001b)
├─ pizza-catalog.service.ts             monta o catálogo no withTenant e chama quotePizza; garante 6.3
├─ pizza-catalog.repository.ts
├─ pizza-catalog.mapper.ts
└─ __tests__/                           Q1–Q6, isolamento, rotas e service

apps/admin/src/modules/pizza-catalog/   001b
apps/loja/src/modules/pizza-builder/    001c
```

Regras de dependência novas (`.dependency-cruiser.cjs`, com teste em `tools/depcruise`):

- `packages/pizza-pricing` só importa `packages/contracts`;
- `apps/loja` passa a poder importar `packages/pizza-pricing`. A tabela da seção 4 da 000 ganha uma linha, e o `apps/admin` também pode importá-lo, para a pré-visualização de preço.

## 10. Fatias e aceite

### 001a — Motor de preço e leitura pública

Entrega a migration, os contratos, `packages/pizza-pricing`, o módulo `pizza-catalog` com as rotas de 6.1, os erros de 6.5, o seed e as regras de dependência.
**Aceite:** P1–P19, Q1–Q6, G1–G3 verdes nas tabelas novas e o `schema.sql` e o `types.ts` atualizados.
**Revisão Opus:** sim (migration e tenant).

### 001b — Cadastro no admin

Entrega os contratos do admin, as rotas de 6.2, as permissões de 6.4 e as telas.
**Aceite:**
- CRUD com `409` em `version` velho;
- os três bloqueios de 6.3;
- `403` para atendente em `catalog.manage`;
- isolamento: todo endpoint com `:id` de outro tenant → `404` (seção 17, passo 6, da 000);
- o teste que percorre as rotas confirma que todas declaram permissão.

Telas, no molde de 10.6:

| Rota do front | Tela | Detalhes |
|---|---|---|
| `/cardapio/pizzas` | Visão geral | Abas: Tamanhos, Faixas e preços, Sabores, Bordas e adicionais, Regras |
| aba Faixas e preços | Matriz | Linhas = faixas, colunas = tamanhos ativos, células editáveis em reais (o valor vira centavos no envio). Salva por faixa |
| aba Regras | Formulário | Os três campos de `pizza_settings`, cada um com um exemplo de preço calculado ao vivo pelo `pizza-pricing` |

Botões e itens de menu dependem de `session.can('catalog.manage')`.
**Revisão Opus:** só na primeira tarefa (contratos).

### 001c — Montador na loja

**Comportamento:**

1. **Passo 1 · Tamanho e sabores**
   - O cliente escolhe o tamanho; a quantidade de sabores vai de 1 a `maxFlavors`.
   - Salgadas e doces aparecem em abas separadas. Se `allowMixedCategories = false`, escolher um sabor de uma categoria desabilita a outra aba e mostra o motivo.
   - O mesmo sabor pode ocupar mais de uma fração. Cada fração é uma posição própria, então uma pode ter adicional e a outra não.
   - **Trocar para um tamanho menor:** se os sabores escolhidos passam do novo `maxFlavors`, o cliente vê "A Média cabe 2 sabores. Qual quer tirar?" e escolhe quais saem. Se cancelar, o tamanho não muda.
   - Só avança para o passo 2 com pelo menos 1 sabor.
2. **Passo 2 · Borda e adicionais**
   - A borda é de escolha única e obrigatória, com a opção de preço 0 pré-selecionada.
   - Nos grupos com `allowPerFraction`, o cliente escolhe entre a pizza inteira e frações específicas.
3. **Sempre visíveis:** a pizza desenhada em SVG (k setores iguais, no sentido horário a partir das 12 h, a posição 0 primeiro), o resumo e o total, recalculados localmente por `quotePizza` a cada escolha.
4. **Texto da regra de preço,** com mais de um sabor: "Você paga o preço do sabor mais caro" ou "Você paga a média dos preços".
5. **"Adicionar"** chama `/quote`.
   - Se o valor do servidor for diferente do local (o catálogo mudou), recarrega o catálogo e avisa: "Os preços foram atualizados".
   - Com o quote ok, o item vai para uma store Pinia `cart`, só em memória, com um contador no topo. O carrinho de verdade e o checkout ficam para a spec de pedidos.

**Aceite:**
- teste de componente da troca de tamanho (G com 3 sabores → M pergunta qual remover; cancelar mantém G);
- teste de componente do bloqueio de categorias;
- um caso no smoke E2E (E1 da 000) que monta Calabresa + Margherita na Média e vê o total do seed;
- zoom do celular liberado (nada de `user-scalable=no`).

**Revisão Opus:** não.

**Referência visual:** o mockup "FoodFlow — Loja e montador de pizza" (artboards Montador) precisa ser exportado para `docs/specs/001/mockups/` antes da quebra da 001c (decisão 26). O texto desta seção vale sobre a imagem.

## 11. Snapshot no pedido (contrato para a spec de pedidos)

Não é implementado aqui. Quando o pedido existir, cada item de pizza guarda o `PizzaQuote` inteiro, mais o nome do tamanho e o nome da faixa de cada fração, como snapshot (decisão 14). A criação do pedido chama o mesmo `quotePizza`. Um pedido antigo nunca é recalculado.

## 12. Fora do escopo

- Preço por sabor sobrescrevendo a faixa
- Catálogo, disponibilidade e preço por unidade (decisão 61)
- Imagem de sabor, porque upload é padrão novo e pede ADR (seção 17 da 000); o desenho é SVG por fração
- Combos, promoções e cupons
- Produtos que não são pizza (bebidas etc.), que ficam na spec de produtos simples
- Repetição de sabor como configuração; no MVP ela é sempre permitida
- Apagar itens do catálogo (decisão 61)
- Limite de requisições no `/quote` além do throttling padrão do HTTP API

## 13. Em aberto

- Limite de adicionais por fração, além do `max_select` do grupo. Por ora, não existe.
- Throttling do HTTP API (rate e burst) para as rotas públicas: definir na T15b.
