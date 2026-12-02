# Spec 002 — Hardening de sessão e isolamento

> Épico: Plataforma · Versão: v1 (01/12/2026) · Status: aprovada para **depois** da demonstração do montador (nada desta spec entra antes dela)
> Gabarito: Spec 000 v3.6. Tudo que esta spec não diz segue a 000.
> Origem: a revisão de isolamento entre tenants de 01/12/2026, feita no código da `main` (`1c64758`).

## 1. Objetivo

Fechar quatro pontos que a revisão encontrou. Nenhum deles é um vazamento entre tenants hoje. Eles servem para que o isolamento e a sessão continuem corretos quando o sistema for publicado e quando vierem módulos novos. Três outros pontos ficam registrados para decidir na spec de pedidos e KDS (seção 5).

## 2. Decisões novas que esta spec propõe

Aceitas em 01/12/2026: estão no `decisoes.md` como Aceita.

| # | Proposta | Por quê, em uma linha |
|---|---|---|
| 65 | `POST /api/auth/tenant` troca o token: cria uma sessão nova com o tenant escolhido, revoga a antiga e grava o cookie novo. A validade absoluta continua a da sessão original | Um token que mudou de contexto não sobrevive à troca, e trocar de empresa não estende a sessão |
| 66 | O tema por loja é feito **só de tokens validados**: cores `#rrggbb`, fonte de uma lista fechada e textos sempre escapados. O tenant nunca envia CSS, JS ou HTML (ADR-001) | O tema é dado do tenant renderizado na loja de todos os clientes; tokens validados não abrem espaço para injeção |

## 3. O que a revisão conferiu

### 3.1 FKs entre tabelas de tenant

As checagens de FK do Postgres ignoram o RLS. Por isso, uma FK simples (`x_id references t (id)`) aceitaria um id de outro tenant. Conferido nas migrations de `packages/db/migrations/`: **todas as FKs entre tabelas de tenant já são compostas** (`(tenant_id, x_id) references t (tenant_id, id)`).

| Tabela | FK | Referencia |
|---|---|---|
| `membership_units` | `(tenant_id, membership_id)` | `tenant_memberships (tenant_id, id)` |
| `membership_units` | `(tenant_id, unit_id)` | `units (tenant_id, id)` |
| `price_tier_prices` | `(tenant_id, tier_id)` | `price_tiers (tenant_id, id)` |
| `price_tier_prices` | `(tenant_id, size_id)` | `pizza_sizes (tenant_id, id)` |
| `pizza_flavors` | `(tenant_id, tier_id)` | `price_tiers (tenant_id, id)` |
| `option_items` | `(tenant_id, group_id)` | `option_groups (tenant_id, id)` |
| `option_item_prices` | `(tenant_id, item_id)` | `option_items (tenant_id, id)` |
| `option_item_prices` | `(tenant_id, size_id)` | `pizza_sizes (tenant_id, id)` |

As FKs simples que existem apontam para tabelas **globais** e estão corretas: `tenant_id → tenants (id)` nas tabelas de tenant e `tenant_memberships.account_id → accounts (id)`.

A trava contra FK simples também já existe. O guardrail **G2** (`packages/db/__tests__/guardrails.test.ts`) lê o `pg_catalog` e reprova toda FK entre tabelas de tenant que não ligue `tenant_id` a `tenant_id`. Ele tem um teste negativo ("G2 acusa FK sem tenant_id") e roda no CI. Uma regra no squawk seria mais fraca: o squawk lê o SQL arquivo por arquivo e não sabe quais tabelas têm `tenant_id`.

**O que falta:** só 2 das 8 FKs têm um teste que prove, no banco, que um id de outro tenant é recusado (I5 e `pizza-catalog.constraints.test.ts`). A T01 cria um teste genérico que descobre as FKs pelo `pg_catalog` e cobre todas, inclusive as futuras.

### 3.2 Estado aberta/fechada da unidade na loja

Ele vem do `GET /api/public/stores/by-host/:host`, que responde `cache-control: public, max-age=10` (`units.public.routes.ts`). Além disso, a loja carrega esse dado **uma vez por página**: o `load()` do `storefront` não recarrega depois do estado `ready` (`packages/store-core/src/storefront/storefront.ts`). Uma unidade fechada no admin continua "Aberta" na loja até o cliente recarregar a página.

Hoje isso é só visual, porque não existe pedido. A seção 5.1 faz da recusa no servidor um requisito obrigatório da spec de pedidos.

## 4. Tarefas

Em [`002/README.md`](002/README.md): T01 (testes de FK por tenant), T02 (config de cookie em stage e prod), T03 (token novo ao trocar de empresa) e T04 (ADR-001).

## 5. Para a spec de pedidos e KDS

### 5.1 Requisito obrigatório

**A API recusa, no momento de gravar, o pedido para uma unidade fechada.** A conferência é feita na mesma transação que grava o pedido, com a linha da unidade travada (`for update`), como o `setUnitOpen` já faz. Assim, um fechamento que chega ao mesmo tempo não deixa passar um pedido. O estado que a loja mostra não vale para isso.

A spec de pedidos não é aprovada sem:

- esse requisito, com o código de erro (`422`, decisão 59);
- um teste de rota: com a unidade fechada, o pedido é recusado e nada é gravado;
- um teste de concorrência (`*.concurrency.test.ts`): fechar a unidade e gravar um pedido ao mesmo tempo nunca termina com a unidade fechada **e** um pedido aceito depois do fechamento.

O cache do estado na loja (3.2) é um ajuste de exibição, listado em 5.2, e não substitui este requisito.

### 5.2 Pendentes

Cada item precisa de uma decisão antes de virar tarefa.

| Item | Situação hoje | Proposta para decidir |
|---|---|---|
| Expiração por inatividade | Só 30 dias absolutos. O `last_seen_at` é gravado (a cada 5 min, no máximo), mas nenhuma regra o usa | 7 dias sem uso **ou** 30 dias absolutos, o que vencer primeiro. O KDS, que fica ligado o dia inteiro, talvez precise de outra regra |
| "Sair de todos os dispositivos" | Não existe. O logout revoga só a sessão do cookie | Uma rota que revoga todas as sessões da conta. Entra junto com a troca de senha, que também deve revogá-las |
| Bloqueio de login por e-mail | O limite de 30 tentativas por e-mail por hora (spec 000, 7.4) deixa qualquer pessoa travar o login de uma conta por até 1 hora | Avaliar se o limite por e-mail continua, se ele passa a valer só com IPs variados, ou se a conta ganha outro caminho de entrada (link por e-mail) |
| Aberta/fechada na loja (3.2) | O dado fica preso na página aberta | `no-store` (ou `max-age` menor) para o estado da unidade, e a loja reconsulta antes do checkout. É só exibição: a garantia é o requisito de 5.1 |

## 6. Fora do escopo

- Mudar a regra de CSRF (spec 000, 7.2) ou a do `POST` público do checkout (decisão 60), que continua para a spec de pedidos.
- Upload de logo ou imagem no tema: é um padrão novo e pede ADR própria (seção 17 da 000).
- Infra de deploy (T15b da 000). A T02 desta spec só faz a API recusar uma config errada.
