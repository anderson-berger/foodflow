# FoodFlow — Banco de dados

O modelo de dados **de hoje**, conferido no `packages/db/schema.sql`. Esse arquivo é gerado: ele é a referência de colunas, checks e índices. Aqui fica o mapa. Como criar uma tabela nova está no [guia de módulo](guides/novo-modulo.md), seção 1.

## Ferramentas

| O quê | Onde |
|---|---|
| Postgres 18 | Devcontainer e CI. Em stage e prod, Neon ([runbook](runbooks/bootstrap-aws-neon.md)) |
| Migrations em SQL puro, com o dbmate | `packages/db/migrations/` |
| Schema gerado | `packages/db/schema.sql` (`npm run db:dump`) |
| Tipos do Kysely gerados | `packages/db/src/types.ts` (`npm run db:types`) |
| Lint das migrations | squawk (`npm run lint:sql`) |
| Conferência no CI | `npm run db:check`: o schema e os tipos commitados batem com as migrations |

## Convenções

- Toda tabela de restaurante tem `tenant_id`, chave única `(tenant_id, id)` e chaves estrangeiras compostas `(tenant_id, x_id)`. Assim, uma linha não aponta para outra empresa.
- Toda tabela de restaurante tem RLS **forçado**, com a política `tenant_isolation` (`tenant_id = app_current_tenant()`). O tenant vem do `app.tenant_id`, que só vale dentro da transação. Veja [plataforma](domains/platform.md#isolamento-entre-empresas).
- As tabelas sem RLS estão em `packages/db/global-tables.txt`, cada uma com o motivo.
- Dois papéis: `foodflow_owner` roda as migrations; `foodflow_app` é a API e não ignora o RLS. Os guardrails de `packages/db/__tests__/guardrails.test.ts` conferem isso em toda tabela.
- Dinheiro em centavos (`integer`, `*_cents`). Datas em `timestamptz`.
- Enumerações são `text` com `check`, não tipos do Postgres.
- Linha editável tem `version`. A API confere e sobe o `version` e o `updated_at` na gravação; não há gatilho no banco.
- Nada é apagado nas tabelas de negócio: item sai com `active = false`, cupom com `archived_at`.
- Regras que o banco consegue garantir viram `check` (total do pedido, Pix só com Pix, motivo na recusa...). Os testes de `packages/db/__tests__/*.constraints.test.ts` conferem cada uma.

## Migrations

| Arquivo | O que cria |
|---|---|
| `20261201000001_platform_globals.sql` | `tenants`, `tenant_domains`, `accounts`, `sessions`, `auth_throttle`, `outbox_events` e as funções `app_current_tenant()` e `app_current_account()` |
| `20261201000002_tenant_tables.sql` | `tenant_memberships`, `units`, `membership_units` |
| `20261210000001_pizza_catalog.sql` | O catálogo de pizza (saiu na `20270105000001`) |
| `20261220000001_product_catalog.sql` | O catálogo geral (saiu na `20270105000001`; o `catalog_settings` saiu na `20270107000001`) |
| `20261230000001_unit_operation.sql` | Funcionamento da unidade: configurações, turnos e bairros |
| `20261231000001_orders.sql` | Pedidos |
| `20270101000001_appearance.sql` | Aparência da loja |
| `20270102000001_coupons.sql` | Cupons e as colunas do cupom no pedido |
| `20270104000001_menu.sql` | O cardápio unificado (spec 013): 14 tabelas `menu_*` e o `kind = 'item'` no `order_items` |
| `20270105000001_drop_old_catalog.sql` | Apaga as 14 tabelas do catálogo de pizza e do catálogo geral. O `order_items` fica |
| `20270105000002_first_unit.sql` | Só dados: uma unidade, com o nome do tenant, para cada tenant que não tinha nenhuma (spec 014) |
| `20270106000001_drop_product_color.sql` | Tira a coluna `color` de `menu_products` (decisão 182) |
| `20270107000001_sold_out_manual.sql` | O esgotado não volta sozinho (decisão 196): libera os vencidos, tira `sold_out_until` e apaga o `catalog_settings` |
| `20270112000001_delivery_cities.sql` | Cidade em `unit_neighborhoods`: `kind` (`neighborhood` ou `city`), `city_ibge_code`, `city_name` e `state`; cidade inteira sem contorno; linhas antigas recebem a cidade da unidade (o `FORCE RLS` sai só durante o backfill, na mesma transação). `geo_lookups.kind` aceita `cities` e `neighborhoods` (spec 032, decisão 211) |
| `20270111000001_geo_neighborhoods.sql` | A tabela global `geo_neighborhoods` (malha de bairros do IBGE por cidade) e `unit_neighborhoods.ibge_code`, preenchido se e só se `area_source = 'ibge'` (spec 031, decisão 210) |
| `20270110000001_neighborhood_area.sql` | Contorno do bairro em `unit_neighborhoods`: `area` (GeoJSON `Polygon`, `jsonb`, até 40000 bytes) e `area_source` (`drawn` ou `ibge`), as duas nulas ou as duas preenchidas (spec 028, decisão 207) |
| `20270109000001_order_address.sql` | Endereço do pedido em campos em `orders` (CEP opcional, rua, número, bairro, cidade, UF e IBGE), com CHECK de completude e a retirada sem endereço (spec 025, decisão 198) |
| `20270108000001_unit_address.sql` | Endereço estruturado em `units` (CEP, rua, número, complemento, bairro, cidade, UF, IBGE, latitude e longitude, com CHECK de completude) e a tabela global `geo_lookups`, o cache de CEP e geocodificação (spec 023, decisão 198) |

As datas no nome só ordenam as migrations; não são datas reais.

## As tabelas

### Plataforma (globais, sem RLS)

| Tabela | O que guarda | Relações |
|---|---|---|
| `tenants` | A empresa: `slug`, nome, `status` (`active`, `suspended`) e fuso (`time_zone`) | — |
| `tenant_domains` | Endereço da loja (`host`, minúsculo) → empresa. `kind`: `platform` ou `custom` | `tenant_id` → `tenants` |
| `accounts` | A conta: e-mail (único), nome e hash da senha | — |
| `sessions` | Sessão da equipe: hash do token, app (`admin`, `kds`), empresa ativa, validade | `account_id` → `accounts` (cascade); `active_tenant_id` → `tenants` |
| `auth_throttle` | Limite de tentativas por chave e janela (login, pedido, prévia de cupom, CEP por IP e consulta ao Nominatim) | — |
| `geo_lookups` | Cache de 30 dias da consulta de CEP, da localização de endereço, da lista de municípios por UF e da marca "cidade já buscada no IBGE": `kind` (`cep`, `geocode`, `cities` ou `neighborhoods`), `key`, `payload` (jsonb). Chave primária `(kind, key)`; só a API lê e grava | — |
| `geo_neighborhoods` | Bairros oficiais do IBGE (Censo 2022) por cidade: `code` (10 dígitos, chave primária), `city_ibge_code`, `city_name`, `state`, `name` e `area` (`Polygon`, até 500 pontos). Carregada por `npm run geo:load-city` ou na hora, quando o dono abre a cidade na Entrega; só a API lê e grava | — |
| `outbox_events` | Eventos de domínio: tipo, payload, status (`pending`, `processed`, `dead`), tentativas e próxima tentativa | `tenant_id` → `tenants` |
| `schema_migrations` | Controle do dbmate | — |

### Empresa e equipe

| Tabela | O que guarda | Relações |
|---|---|---|
| `tenant_memberships` | O membro: papel (`owner`, `manager`, `attendant`, `kitchen`, `courier`) e `status` | → `tenants`, → `accounts`. Única por `(tenant_id, account_id)` |
| `units` | A unidade: nome, telefone, endereço, `is_open` e `paused_until` | → `tenants` |
| `membership_units` | Quais unidades o membro vê | → `tenant_memberships`, → `units` (cascade) |

### Funcionamento da unidade ([unidades](domains/unidades.md))

| Tabela | O que guarda | Relações |
|---|---|---|
| `unit_settings` | Entrega (`delivery_mode`: `fixed`, `neighborhoods`, `off`), retirada, pedido mínimo, prazos, formas de pagamento, chave Pix e `auto_cancel_minutes` | 1 por unidade (cascade) |
| `unit_shifts` | Turnos: dia da semana, abre e fecha | N por unidade (cascade) |
| `unit_neighborhoods` | Bairros com taxa | N por unidade |
| `unit_order_counters` | O último número de pedido da unidade | 1 por unidade |

### Cardápio ([cardápio](domains/cardapio.md))

O catálogo de pizza e o geral saíram na `20270105000001`. O esgotado é só a coluna `sold_out` (decisão 196).

| Tabela | O que guarda | Relações |
|---|---|---|
| `menu_size_grids` | Grades: nome do sabor, regra da divisão e da opção por parte | — |
| `menu_sizes` | Tamanhos da grade: diâmetro, fatias, máximo de partes e `active` (nasce falso) | → `menu_size_grids` |
| `menu_tiers` | Faixas de preço da grade | → `menu_size_grids` |
| `menu_tier_prices` | Preço da faixa em cada tamanho | → `menu_tiers` e → `menu_sizes`, as duas pela mesma grade (cascade) |
| `menu_categories` | Categorias, com a grade opcional | → `menu_size_grids` |
| `menu_products` | Produtos: descrição, foto, faixa, destaque e esgotado | → `menu_categories`, → `menu_tiers` |
| `menu_product_prices` | Preço próprio do produto por tamanho | → `menu_products`, → `menu_sizes` (cascade) |
| `menu_variants` | Variações com preço, em produto sem grade | → `menu_products` |
| `menu_ingredients` | Ingredientes do tenant | — |
| `menu_product_ingredients` | Ingredientes de cada produto, em ordem | → `menu_products`, → `menu_ingredients` (cascade) |
| `menu_option_groups` | Grupos de opções, com grade e escolha por parte opcionais | → `menu_size_grids` |
| `menu_option_items` | Opções: nome ou variação (combo), com esgotado | → `menu_option_groups`, → `menu_variants` |
| `menu_option_item_prices` | Preço da opção por tamanho | → `menu_option_items`, → `menu_sizes` (cascade) |
| `menu_option_group_links` | Grupo ligado a uma categoria ou a um produto | → `menu_option_groups`, → `menu_categories`, → `menu_products` |

O banco segura: faixa e tamanho de um preço na mesma grade (FK composta), opção com nome ou variação, combo com acréscimo, ligação com um só alvo, mínimo ≤ máximo e esgotado com prazo só se `sold_out`. O resto é regra do serviço: preços completos, faixa e preço próprio, grupo de grade ligado só à mesma grade, combo só em produto sem grade e nome de ingrediente único.

O `order_items.kind` aceita `'item'`; nele o `size_name` guarda o rótulo do tamanho ou da variação, ou nulo na variação única.

### Aparência ([aparência](domains/aparencia.md))

| Tabela | O que guarda | Relações |
|---|---|---|
| `tenant_appearance` | Cor, fundo, fonte, cantos, logo e capa (chaves no armazenamento de imagens) | 1 por empresa |

### Pedidos e cupons ([pedidos](domains/pedidos.md), [cupons](domains/cupons.md))

| Tabela | O que guarda | Relações |
|---|---|---|
| `orders` | O pedido: número, status, pagamento, cliente, endereço, valores, prazo, Pix, cupom, hash do token e chave de idempotência | → `units`, → `unit_neighborhoods`, → `coupons` |
| `order_items` | Os itens: nome, tamanho, preços, `input` e `quote` (JSON) | → `orders`. Até 30 por pedido |
| `coupons` | O cupom: código, tipo, valor, datas, limites, `featured` e `archived_at` | — |

Chaves únicas que valem regra de negócio:

- `orders (tenant_id, unit_id, number)`: número sequencial por unidade.
- `orders (tenant_id, idempotency_key)`: a repetição do envio.
- `orders (tracking_token_hash)`: um token por pedido.
- `coupons_code_key`: código único entre os não arquivados.
- `coupons_featured_key`: um cupom divulgado por empresa.

## O diagrama

Só as tabelas de negócio. Todas, menos as globais, também apontam para `tenants`.

```mermaid
erDiagram
  tenants ||--o{ tenant_domains : ""
  tenants ||--o{ tenant_memberships : ""
  accounts ||--o{ tenant_memberships : ""
  accounts ||--o{ sessions : ""
  tenants ||--o{ units : ""
  tenant_memberships ||--o{ membership_units : ""
  units ||--o{ membership_units : ""
  units ||--|| unit_settings : ""
  units ||--o{ unit_shifts : ""
  units ||--o{ unit_neighborhoods : ""
  units ||--|| unit_order_counters : ""
  menu_size_grids ||--o{ menu_sizes : ""
  menu_size_grids ||--o{ menu_tiers : ""
  menu_size_grids |o--o{ menu_categories : ""
  menu_categories ||--o{ menu_products : ""
  menu_tiers |o--o{ menu_products : ""
  menu_products ||--o{ menu_product_prices : ""
  menu_products ||--o{ menu_variants : ""
  menu_products ||--o{ menu_product_ingredients : ""
  menu_ingredients ||--o{ menu_product_ingredients : ""
  menu_option_groups ||--o{ menu_option_items : ""
  menu_option_items ||--o{ menu_option_item_prices : ""
  menu_option_groups ||--o{ menu_option_group_links : ""
  units ||--o{ orders : ""
  unit_neighborhoods |o--o{ orders : ""
  coupons |o--o{ orders : ""
  orders ||--|{ order_items : ""
```

## O que ainda não existe

- Tabela de clientes: nome e telefone ficam no pedido (decisão 109; a 010 cria os clientes).
- Histórico de mudanças de status: o pedido guarda só os instantes (`accepted_at`, `finished_at`, `paid_at`). Os eventos do outbox registram cada mudança.
- Backup e restauração: veja [operação](operacao.md).
