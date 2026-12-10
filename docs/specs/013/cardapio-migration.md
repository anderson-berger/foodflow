# `cardapio/migration`: tabelas do cardápio novo

> Spec [013](../013-cardapio-unificado.md): seções 4.1 a 4.5 e 5, e as decisões 169 a 176.
> Depende de: `cardapio/contratos-calculo` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/cardapio-migration` · Commit: `feat(db): tabelas do cardápio novo (cardapio/migration)`
> Escrita junto com a `cardapio/contratos-calculo`, contra a `main` em `c630143`.

## Objetivo

Criar as 14 tabelas `menu_*` com RLS, abrir o `order_items` para o `kind = 'item'` e gerar o `schema.sql` e os tipos do Kysely. Esta tarefa não tem rota, serviço, seed nem tela. As tabelas antigas não mudam (convivência, README).

## Arquivos

```
packages/db/migrations/20270104000001_menu.sql          nova
packages/db/schema.sql                                    gerado (npm run db:up -w @foodflow/db)
packages/db/src/types.ts                                  gerado (npm run db:types -w @foodflow/db)
packages/db/__tests__/menu.constraints.test.ts            novo
docs/database.md                                          migration na lista e seção "Cardápio (013)"
```

Confira o nome do workspace do `packages/db` no `package.json` dele antes de rodar os scripts.

## Cabeçalho da migration

Siga o molde de `20270102000001_coupons.sql`: um comentário por regra do squawk desligada, com o motivo. Os motivos que valem aqui:
- tabelas novas e vazias;
- no `order_items`, troca de dois checks sem pedido real em stage e prod;
- os drops ficam no `migrate:down`;
- os valores em `integer`, como nas specs 001 e 004.

## Colunas comuns

Toda tabela com `id` tem:

```
id uuid not null, tenant_id uuid not null references tenants (id),
version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
primary key (id), unique (tenant_id, id)
```

As tabelas de preço e de ligação não têm `id` nem `version` (molde de `price_tier_prices` e `product_option_group_links`).

Toda tabela tem RLS ligado e forçado, com a policy `tenant_isolation`, igual às outras. Toda FK para uma tabela do tenant é composta `(tenant_id, x_id)`.

## Tabelas

**`menu_size_grids`** (4.1):
- `name` 1–40;
- `part_label` 1–20, default `'sabor'`;
- `part_label_plural` 1–20, default `'sabores'`;
- `pricing_rule` em (`highest`, `average`), default `highest`;
- `fraction_option_pricing` em (`full`, `proportional`), default `full`;
- `allow_mixed_categories` boolean, default `true`;
- `sort` integer, default 0.

**`menu_sizes`:**
- `grid_id`, FK para a grade;
- `name` 1–40;
- `diameter_cm` nulo, de 10 a 80;
- `slices` nulo, de 1 a 24;
- `max_parts` de 1 a 4, default 1;
- `sort`;
- `active`, default `false` (nasce inativo, 4.1);
- `unique (tenant_id, grid_id, id)`.

**`menu_tiers`:**
- `grid_id`, FK;
- `name` 1–40;
- `sort`;
- `unique (tenant_id, grid_id, id)`.

**`menu_tier_prices`:**
- `tenant_id`, `grid_id`, `tier_id`, `size_id`;
- `price_cents` de 0 a 1.000.000;
- `created_at` e `updated_at`;
- pk `(tenant_id, tier_id, size_id)`;
- FK `(tenant_id, grid_id, tier_id)` → `menu_tiers (tenant_id, grid_id, id)` e FK `(tenant_id, grid_id, size_id)` → `menu_sizes (tenant_id, grid_id, id)`, as duas com `on delete cascade`. É isso que garante a faixa e o tamanho na mesma grade (seção 5);
- índice em `(tenant_id, size_id)`.

**`menu_categories`:**
- `name` 1–40;
- `grid_id` nulo, FK;
- `sort`;
- `active`, default `true`.

**`menu_products`:**
- `category_id`, FK;
- `name` 1–60;
- `description` até 300, default `''`;
- `color`, nulo, com o mesmo check de `pizza_flavors.color`;
- `photo_key`, nulo, com o mesmo check do `photo_key` da migration de aparência;
- `tier_id` nulo, FK para `menu_tiers (tenant_id, id)`;
- `featured`, default `false`;
- `active`, default `true`;
- `sold_out`, default `false`, e `sold_out_until` nulo, com o check `sold_out or sold_out_until is null`;
- índices em `(tenant_id, category_id)` e `(tenant_id, tier_id)`.

**`menu_product_prices`:**
- `tenant_id`, `product_id`, `size_id`, `price_cents` (0 a 1.000.000), `created_at`, `updated_at`;
- pk `(tenant_id, product_id, size_id)`;
- FKs com `on delete cascade`;
- índice em `(tenant_id, size_id)`.

**`menu_variants`:**
- `product_id`, FK;
- `name` 1–40;
- `price_cents` de 0 a 1.000.000;
- `sort`;
- `active`;
- o esgotado, como em `menu_products`;
- índice em `(tenant_id, product_id)`.

**`menu_ingredients`:**
- `name` 1–40.
- O nome único, sem caixa e sem acento, é regra do serviço. O `unaccent` não está instalado (o molde é o comentário de `unit_neighborhoods`). Ponha um comentário igual.

**`menu_product_ingredients`:**
- `tenant_id`, `product_id`, `ingredient_id`, `sort`, `created_at`;
- pk `(tenant_id, product_id, ingredient_id)`;
- FK do produto, e FK do ingrediente **com `on delete cascade`**: apagar o ingrediente tira ele dos produtos (4.4);
- índice em `(tenant_id, ingredient_id)`.

**`menu_option_groups`:**
- `name` 1–40;
- `min_select` ≥ 0 e `max_select` ≥ 1, com `min_select <= max_select`;
- `grid_id` nulo, FK;
- `allow_per_part`, default `false`, com o check `not allow_per_part or grid_id is not null`;
- `sort`;
- `active`.

**`menu_option_items`:**
- `group_id`, FK;
- `name` nulo, 1–60;
- `price_cents` nulo, 0 a 1.000.000;
- `variant_id` nulo, FK para `menu_variants (tenant_id, id)`;
- `sort`, `active` e o esgotado.
- Checks:
  - `(name is null) <> (variant_id is null)`: nome ou variação (seção 5);
  - `variant_id is null or price_cents is not null`: o combo tem acréscimo (decisão 173);
  - o do esgotado.
- Índices em `(tenant_id, group_id)` e `(tenant_id, variant_id)`.

**`menu_option_item_prices`:**
- `tenant_id`, `item_id`, `size_id`, `price_cents`, `created_at`, `updated_at`;
- pk `(tenant_id, item_id, size_id)`;
- FKs com `on delete cascade`;
- índice em `(tenant_id, size_id)`.

**`menu_option_group_links`:**
- `id`, `tenant_id`, `group_id`, `category_id` nulo, `product_id` nulo, `sort`, `created_at`;
- check `num_nonnulls(category_id, product_id) = 1`;
- `unique (tenant_id, group_id, category_id)` e `unique (tenant_id, group_id, product_id)`;
- FKs para as três tabelas;
- índices em `(tenant_id, category_id)` e `(tenant_id, product_id)`.

**`order_items`** (decisão 176):
- Troque o check do `kind` para aceitar `'pizza'`, `'product'` e `'item'`.
- Troque o `order_items_size_check` por `(kind = 'pizza' and size_name is not null) or (kind = 'product' and size_name is null) or kind = 'item'`. No item novo, o `size_name` guarda o rótulo do tamanho ou da variação, ou nulo na variação única.
- Ache o nome do check do `kind` no `schema.sql` antes de trocar.
- O `migrate:down` volta aos dois checks antigos.

**Fora da migration** (fica para o serviço, na `cardapio/api-admin`):
- a faixa e os preços próprios do produto na grade da categoria;
- grupo de grade ligado só a categoria ou produto da mesma grade;
- grupo com opção de combo só em produto sem grade;
- preços completos;
- nome de ingrediente único.

Ponha essa lista num comentário no topo da migration.

## `migrate:down`

Apaga as 14 tabelas na ordem inversa das FKs e volta os dois checks do `order_items`. Rode `db:down` e `db:up` de novo para conferir que ida e volta funcionam.

## Testes (`menu.constraints.test.ts`)

Molde: `product-catalog.constraints.test.ts`, rodando como `foodflow_app`, sempre com rollback.

- **RLS:** em cada uma das 14 tabelas, uma linha do tenant A não aparece com o tenant B definido. O `insert` com outro `tenant_id` é recusado.
- **Grade:** um preço de faixa com um tamanho de outra grade é recusado pela FK composta.
- **Checks:**
  - `max_parts` 0 e 5 recusados;
  - `allow_per_part` sem grade recusado;
  - opção sem nome e sem variação, e opção com os dois, recusadas;
  - opção de combo sem `price_cents` recusada;
  - ligação sem alvo, e com os dois alvos, recusada;
  - `sold_out_until` sem `sold_out` recusado.
- **Cascade:** apagar um ingrediente apaga as ligações dele, e o produto continua.
- **Pedido:**
  - `kind = 'item'` com e sem `size_name` aceitos;
  - `kind = 'pizza'` sem `size_name` continua recusado.

O `guardrails.test.ts` precisa passar sem mudar: ele confere RLS e permissões em toda tabela nova.

## Verificação

```
npm run lint:sql
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
npm run db:check -w <workspace do db>
```

Sem e2e: nada no app muda.

## Pronto quando

- As 14 tabelas existem com RLS forçado, e os testes acima passam.
- O `schema.sql` e o `types.ts` batem com a migration (`db:check`).
- O `lint:sql` passa, com cada regra desligada justificada no cabeçalho.
- `db:down` seguido de `db:up` funciona.
- Nenhuma tabela, rota ou código do cardápio antigo mudou.
