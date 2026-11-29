# FoodFlow — Registro de decisões

Uma linha por decisão. Ao virar ADR no repositório, troque "—" pelo link da ADR.
Status: **Travada** = decidida · **Proposta** = recomendada, falta confirmar.

## Produto e escopo

| # | Decisão | Status | ADR |
|---|---|---|---|
| 1 | SaaS multi-tenant, multiunidade (tenant = empresa, unidade = operação física; todo pedido pertence a uma unidade) | Travada | — |
| 2 | MVP = loja + gestão de pedidos + KDS | Travada | — |
| 3 | PDV no futuro; o pedido já nasce com `channel` | Travada | — |
| 4 | Fiscal depois do PDV, via provedor de API; o snapshot do pedido já guarda os dados | Travada | — |
| 5 | Diferencial: motor de catálogo e montador de pizza, loja com a marca do restaurante, 100% web | Travada | — |

## Arquitetura

| # | Decisão | Status | ADR |
|---|---|---|---|
| 6 | Multi-tenancy compartilhado: tabelas compartilhadas com `tenant_id` | Travada | — |
| 7 | Frontends separados (admin, loja, KDS) consumindo uma única API | Travada | — |
| 8 | PostgreSQL como banco principal | Travada | — |
| 9 | Backend: modular monolith em Node.js + TypeScript, API REST | Travada | — |
| 10 | Monorepo; apps dependem só de `packages/`, nunca uns dos outros | Travada | — |
| 11 | Isolamento em 4 camadas: contexto de tenant, autorização, repositórios com escopo obrigatório, RLS no Postgres (`SET LOCAL` por transação) | Travada | — |
| 12 | FKs compostas `(tenant_id, id)` para impedir associação entre tenants | Travada | — |
| 13 | Dinheiro em centavos (inteiro); datas em `timestamptz` UTC; IDs UUID | Travada | — |
| 14 | Pedido com snapshot de produtos e preços; status comercial, de pagamento e de produção separados | Travada | — |
| 15 | Outbox transacional para eventos (sem SQS no início) | Proposta | — |
| 16 | Loja em domínio registrável separado do admin (ex.: `foodflow.menu`); cookies do admin host-only com prefixo `__Host-` | Proposta | — |
| 17 | Identidade: `accounts` global; `tenant_memberships` (papel + status); `membership_units`; `customers` por tenant (login por telefone + OTP, sem conta global); acesso de suporte por impersonação auditada | Proposta | — |
| 18 | Papéis fixos no código (owner, gerente, atendente, cozinha, entregador); papéis customizáveis depois | Proposta | — |
| 19 | Infra: Lambda + Postgres gerenciado com pooler, em vez de ECS Fargate + ALB | Proposta | — |
| 20 | KDS por polling (~2s) com cursor `updated_since`; WebSocket fica como otimização futura | Proposta | — |
| 21 | npm workspaces (sem pnpm/Turborepo) | Proposta | — |
| 22 | Loja em Quasar (modo SSR se necessário para preview de link), sem Nuxt | Proposta | — |
| 23 | Ambientes local, stage e prod com a mesma infraestrutura como código; o mesmo artefato é promovido de stage para prod | Travada | — |

## Forma de trabalho

| # | Decisão | Status | ADR |
|---|---|---|---|
| 24 | Opus planeja e revisa; Sonnet implementa; Haiku faz tarefas mecânicas | Travada | — |
| 25 | Níveis: épico → fatia (Claude web) → tarefa (Claude Code + Opus) | Travada | — |
| 26 | Handoff sempre por arquivo no repositório (`docs/specs`, `docs/decisions`), nunca por conversa | Travada | — |
| 27 | Primeira entrega = uma base de ponta a ponta revisada a fundo, que serve de gabarito para a IA copiar | Travada | — |
| 28 | Guardrails no CI: TS strict, Zod, checagem de fronteiras entre módulos, teste de isolamento de tenant, lint de migrations | Travada | — |
