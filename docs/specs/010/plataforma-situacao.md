# `plataforma/situacao` — Situação de cada restaurante

> Spec [010](../010-admin-plataforma.md): seções 4.5, 6, 8, 10 e 11 (P12); decisões 150 e 154 · Depende de: `plataforma/app` · Modelo: Sonnet · Revisão Opus: não (revisão da condutora)
> Branch: `feat/plataforma-situacao` · Commit: `feat(plataforma): situação de cada restaurante na lista e no detalhe (plataforma/situacao)`

## Objetivo

O operador abre a lista e vê, em cada restaurante: último pedido, pedidos no mês, cancelados por falta de aceite no mês, falhas do sistema nos últimos 7 dias, o selo "acesso pendente" (dono sem senha) e o selo "suporte ativo". O detalhe mostra os mesmos números num cartão "Situação". O cancelamento automático passa a gravar a marca `orders.auto_cancelled` (154). A coluna já existe, com backfill, desde a `plataforma/acesso`; falta quem a grave.

## Ordem com a `plataforma/suporte`

As duas mexem em `packages/contracts/src/platform.ts`, no serviço e no mapper do `platform-admin`, no `TenantDetailPage.vue`, nas fixtures do `apps/platform` e no `endpoints.test.ts`. Se correrem ao mesmo tempo, a branch desta é criada **em cima** da `feat/plataforma-suporte` e o merge vai em ordem. Sem a suporte, `activeSupport` vem sempre vazio, e está certo: ninguém tem a membership `support`.

## Regras (da spec, 4.5)

Calculada na hora, um `withTenant` por restaurante, dentro da RLS. "Mês" é o mês corrente **no fuso do tenant** (`tenants.time_zone`).

| Campo de `TenantSituation` | Origem |
|---|---|
| `lastOrderAt` | `max(orders.created_at)`, ou `null` |
| `ordersThisMonth` | `count(*)` de `orders` criados no mês |
| `autoCancelledThisMonth` | `count(*)` de `orders` do mês com `auto_cancelled` (154) |
| `failures7d` | `outbox_events` do tenant (tabela global) com `occurred_at` nos últimos 7 dias e `status = 'dead'` ou `attempts > 0` |
| `ownerAccess` | `pending` se a conta do dono tem `password_hash` nulo; senão `active` |
| `activeSupport` | Memberships `support` com `status = 'active'`, com o nome da conta: `[{ accountId, name }]` |

- Os números de pedido vêm do módulo `orders`, por uma função exportada no `index.ts` dele (ex.: `ordersSituation(tx, { monthStart })`). O `platform-admin` chama essa função dentro do `withTenant`; não consulta `orders` direto.
- `failures7d` é lida direto, porque `outbox_events` é global (`packages/db/global-tables.txt`), sempre filtrada por `tenant_id`.
- Todo endpoint que devolve `PlatformTenant` traz `situation`: a lista, o detalhe e as respostas de criar, editar, suspender e reativar. Restaurante recém-criado: zeros, `lastOrderAt: null`, `ownerAccess` conforme o convite.

## Arquivos

| Arquivo | O que muda |
|---|---|
| `packages/contracts/src/platform.ts` | `TenantSituation` como na spec, seção 6; `PlatformTenant` ganha `situation` |
| `apps/api/src/modules/orders/orders.auto-cancel.ts` e o repositório que ele usa | O `update` do cancelamento automático grava `autoCancelled: true`. O `AUTO_CANCEL_REASON` continua, só como texto |
| `apps/api/src/modules/orders/` (função nova + `index.ts`) | `ordersSituation(tx, { monthStart })`: `{ lastOrderAt, ordersThisMonth, autoCancelledThisMonth }` |
| `apps/api/src/modules/platform-admin/` | Monta a situação de cada tenant (um `withTenant` por restaurante) e a põe na lista, no detalhe e nas respostas de mudança. O início do mês sai do fuso do tenant: reuse `platform/db/global-repos/tenant-time-zone.ts` ou o que os outros módulos usam |
| `apps/platform/src/tenants/situation-text.ts` (novo) | Textos testáveis: último pedido ("hoje, 20:15", "ontem", "há 5 dias", "nunca"), os números e os selos |
| `apps/platform/src/components/TenantTable.vue` | As colunas novas entram na lista única de colunas: "Último pedido", "No mês", "Sem aceite", "Falhas 7d", e os selos "Acesso pendente" e "Suporte ativo" junto do status. A 390 px, os cartões mostram os mesmos campos |
| `apps/platform/src/pages/TenantDetailPage.vue` | Cartão "Situação" com os números e, em "Suporte ativo", os nomes dos operadores |
| `docs/domains/` | Uma linha sobre a situação no `platform.md` e, no domínio de pedidos, a marca `auto_cancelled` |

## Telas

- **Lista a 1440 px:** colunas novas depois de "Modelo". Número zero aparece como "0", não vazio. "Sem aceite" e "Falhas 7d" maiores que zero ficam em destaque (cor de alerta do Quasar).
- **Lista a 390 px:** nos cartões, os selos ao lado do status; os números numa linha só ("Último pedido: ontem · 12 no mês · 1 sem aceite · 0 falhas").
- **Detalhe:** o cartão "Situação" fica antes da "Auditoria".

## Testes

- `apps/api/src/modules/platform-admin/__tests__/platform-admin.situation.test.ts` (novo):
  - P12: pedidos em dois tenants; cada linha conta só os seus. Um pedido auto-cancelado conta pela coluna, mesmo com `status_reason` de outro texto.
  - Virada de mês no fuso do tenant: pedido às 23:30 do último dia do mês em `America/Sao_Paulo` (02:30 UTC do dia 1º) conta no mês anterior.
  - `failures7d`: conta `dead` e `attempts > 0` dentro de 7 dias; não conta evento de 8 dias nem de outro tenant.
  - `ownerAccess`: `pending` com o dono sem senha; `active` depois do aceite.
  - `activeSupport`: membership `support` ativa aparece; `disabled` não aparece. Crie a membership direto no banco (o papel já está no check), para não depender da `plataforma/suporte`.
- `apps/api/src/modules/orders/__tests__/orders.auto-cancel.test.ts`: uma asserção nova, `autoCancelled: true`.
- `apps/platform/src/__tests__/situation-text.test.ts`: cada texto e cada selo.
- Testes de componente: lista com os números e os selos; detalhe com o cartão.

### Testes que mudam

- `apps/platform/src/__tests__/fixtures.ts`: o `tenant()` ganha `situation`.
- `packages/api-client/__tests__/endpoints.test.ts`: as respostas de exemplo de `PlatformTenant` ganham `situation` (o cliente valida com o contrato).
- `apps/api/src/modules/platform-admin/__tests__/platform-admin.routes.test.ts`: só se uma asserção comparar o `PlatformTenant` inteiro; nesse caso, inclua `situation` e diga no relatório.
- `apps/api/src/modules/orders/__tests__/orders.auto-cancel.test.ts`: só a asserção nova.

Antes de fechar: `grep -rn "PlatformTenant\|storeModel:" --include=*.ts apps packages | grep __tests__ | grep -v node_modules` para achar corpos montados à mão. Se outro teste precisar mudar de asserção, pare e relate.

## Capturas

Como na `plataforma/app`: API e `apps/platform` do worktree em outras portas, só por linha de comando; banco próprio e descartável. Crie pedidos de teste em dois restaurantes `cap-`, um auto-cancelado (marque a coluna direto no banco descartável) e um evento `dead` no outbox. A 1440 px e a 390 px: a lista com números e selos, e o detalhe com o cartão. Salve em `<scratchpad>/capturas-plataforma-situacao/` e olhe cada imagem.

## Fora do escopo

- Função agregada para mais de 100 restaurantes (spec, 12).
- Andamento da implantação (roteiro do Início).
- Filtro ou ordenação pela situação.
- Entrar e sair do suporte (`plataforma/suporte`).

## Ao terminar

Relatório da etapa 5: cada linha da tabela de regras com o teste que a cobre; P12; as capturas (caminhos e o que se viu); a verificação completa. Commit local, sem push.
