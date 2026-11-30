# T01 — Migration do catálogo de pizza

> Spec 001: seção 4 (inteira) · Spec 000: 5.2, 5.5, 5.6, 15 (G1–G3) · Depende de: 000/T02 · **Revisão Opus: sim**

## Objetivo

As oito tabelas do catálogo existem com RLS forçado, FKs compostas e os checks da seção 4. Os tipos gerados estão atualizados.

## Arquivos

```
packages/db/migrations/20261210000001_pizza_catalog.sql   8 tabelas + RLS; down na ordem inversa
packages/db/schema.sql                                    regenerado (dbmate dump)
packages/db/src/types.ts                                  regenerado (npm run db:types)
packages/db/__tests__/pizza-catalog.constraints.test.ts  testes abaixo
```

## Detalhes

- **Escreva o DDL por extenso.** As linhas abreviadas da seção 4 (`id, tenant_id, sort, ...`) seguem exatamente o molde de `pizza_sizes`: `sort integer not null default 0`, `active` com o padrão indicado em cada tabela, `version integer not null default 1`, `created_at` e `updated_at` com `default now()`, `primary key (id)` e `unique (tenant_id, id)`.
- **FKs.** Toda FK para tabela de tenant é composta `(tenant_id, x_id)`, e `tenant_id` referencia `tenants (id)`, como em `units`.
  - `pizza_flavors.tier_id` → `price_tiers` **sem** cascade: uma faixa com sabores não pode ser apagada, e no MVP nada é apagado (decisão 61).
  - `option_items.group_id` → `option_groups` também sem cascade.
  - As tabelas `*_prices` usam `on delete cascade`, como na seção 4.
- **Cor do sabor (decisão 63).** `pizza_flavors.color text` **nula**, com `check (color ~ '^#[0-9a-f]{6}$')`, como na seção 4. Sem default.
- **RLS.** Copie o bloco de 5.5 nas **oito** tabelas, `pizza_settings` inclusive.
- **Índices.** As FKs compostas já ficam cobertas pelas PKs e pelos `unique`, exceto estas, que ganham índice:
  - `pizza_flavors (tenant_id, tier_id)`;
  - `option_items (tenant_id, group_id)`;
  - `price_tier_prices (tenant_id, size_id)`;
  - `option_item_prices (tenant_id, size_id)`.

  Tabela nova não precisa de `concurrently`. Se o squawk reclamar, desligue a regra **só neste arquivo**, com comentário (mesma regra da T02 da 000).
- **Nenhuma** tabela nova entra em `global-tables.txt`.

## Critérios de aceite

- G1–G3 passam sem mudança nos testes de guardrail (eles já leem o catálogo do Postgres).
- `dbmate up` → `down` → `up` funciona; `db:check` e `squawk` verdes.
- `pizza-catalog.constraints.test.ts`, como `foodflow_app` e dentro de `withTenant` (ou com `set_config` numa transação, se o teste for do pacote `db`, que não enxerga a API):
  - preço de faixa do tenant A apontando para um tamanho do tenant B → erro de FK;
  - `max_flavors = 5` → erro de check;
  - `min_select = 2, max_select = 1` → erro de check;
  - `category = 'salty'` → erro de check;
  - `color` igual a `'red'`, `'#ABCDEF'` (maiúsculo) ou `'#abc'` → erro de check; `null` e `'#b45309'` passam;
  - `pizza_settings` com `pricing_rule = 'proportional'` → erro de check;
  - sem tenant definido, `select` em cada tabela devolve 0 linhas.

## Fora do escopo

Repositórios, contratos e seed (T02–T05).
