# FoodFlow — Operação

Logs, saúde, falhas, backups e monitoramento, **como estão hoje**. O sistema ainda **não está publicado**: roda só no ambiente local e no CI (decisões 62 e 75). O deploy de stage é a ordem 8 do [ROADMAP](ROADMAP.md) (Marco 2). Backup, monitoramento e alerta de erro estão na prontidão para prod (ordem 13, Marco 3), ainda sem spec.

## Ambiente local

| Comando | O que faz |
|---|---|
| `npm run dev` | Roda as migrations e o `dev:seed`, e sobe a API (3000), a loja (9002) e o admin (9000) no mesmo terminal. Se um cair, os outros também caem |
| `npm run dev:seed` | Cria o `forno-alto` e o `nonna-verde`, se ainda não existem, e apaga as imagens temporárias não confirmadas |
| `npm run tenant:create` | Cria uma empresa, o endereço da loja e o dono |
| `npm run geo:load-city -- --ibge <código>` | Carrega os bairros oficiais do IBGE de uma cidade (7 dígitos; Curitiba é 4106902) na tabela `geo_neighborhoods`. Rodar de novo troca a carga anterior da cidade. `--file <geojson>` carrega de um arquivo, sem rede. Imprime "N bairros gravados, M pulados"; cidade sem bairros grava 0 sem erro |
| `npm run db:up -w @foodflow/db` | Aplica as migrations e regenera o `schema.sql` |

Na API local, a varredura do outbox roda a cada 30 s, no mesmo processo.

## Configuração

Lida e validada em `apps/api/src/platform/config.ts`. Variável faltando ou inválida derruba a partida, e a mensagem cita o nome, nunca o valor.

| Variável | Para quê |
|---|---|
| `APP_ENV` | `local`, `test`, `stage` ou `prod` |
| `DATABASE_URL` | Conexão da API (papel `foodflow_app`). Pool de uma conexão, timeout de 5 s |
| `ALLOWED_ORIGINS` | JSON: origem → app (`admin`, `kds`, `platform`) |
| `SESSION_COOKIE_NAME`, `SESSION_COOKIE_SECURE` | O cookie da sessão |
| `STORE_BASE_DOMAIN` | O domínio das lojas (`<slug>.<domínio>`) |
| `ADMIN_URL` | A origem do admin, base do link de primeiro acesso do dono (`<ADMIN_URL>/definir-senha?token=...`). Obrigatória na API |
| `ORIGIN_SECRET` | O segredo do CloudFront. Obrigatória em `stage` e `prod` |
| `WORKER_FUNCTION_NAME`, `IMAGE_BUCKET` | Obrigatórias no Lambda |
| `IMAGE_DISK_DIR` | Pasta das imagens em dev (padrão: `apps/api/.uploads`) |

Em stage e prod, os valores ficam no SSM Parameter Store, em `/foodflow/<stage>/<NOME>` ([runbook](runbooks/bootstrap-aws-neon.md), seção 9).

## Logs

A API usa o pino (`apps/api/src/platform/log.ts`) e escreve JSON na saída padrão. Na AWS, isso vai para o CloudWatch Logs do Lambda.

| Log | Quando | Campos |
|---|---|---|
| `requisição concluída` | Toda requisição | `requestId`, método, rota, status, duração; `accountId` e `tenantId` quando há sessão |
| `erro não tratado` | Erro que vira `500` | O erro com o stack e o `requestId`. A resposta só diz `internal_error` |
| `pedido criado` | Pedido novo | Só ids e o número |
| `evento de domínio` | `unit.status_changed` | `tenantId`, tipo e `aggregateId` |
| Falha de handler do outbox | Cada falha | `warn`; na última, `error` com `status: dead` |
| `falha no worker`, `falha na varredura` | O worker não rodou | O erro |

O que **nunca** vai para o log:

- Chaves `password`, `token`, `cookie` e `authorization`, até dois níveis de profundidade (`redact` do pino).
- Telefone, nome e endereço do cliente.
- O token de acompanhamento: a rota é registrada sem ele.

**Como achar uma requisição:** toda resposta tem o header `X-Request-Id`, e o mesmo id está no log. Um `X-Request-Id` válido recebido do cliente é reaproveitado.

## Saúde

`GET /api/health` responde `{"status":"ok"}`. Ele **não** consulta o banco: diz só que a API está de pé.

## Quando algo falha

| Situação | O que acontece | O que fazer hoje |
|---|---|---|
| Handler do outbox falha | Refaz com espera que dobra, de 10 s até 1 h | Nada; ele tenta sozinho |
| Oitava falha | O evento fica `dead` | **Não há ferramenta.** Achar no log pelo `eventId`, corrigir a causa e voltar o evento para `pending` à mão, no banco. O handler é idempotente |
| Pedido não cancelado a tempo | O worker atrasou ou o evento morreu | Cancelar pelo painel. O handler ignora pedido que já saiu de `pending` |
| Migration com problema | — | `npm run db:down -w @foodflow/db` desfaz a última, em dev. Em stage e prod não há procedimento escrito |
| Conta da equipe sem acesso | Não há recuperação de senha | `npm run tenant:create` com o mesmo e-mail **não** muda a senha. Não há procedimento |

## Backup e recuperação

**Não há** backup configurado nem procedimento de restauração. O banco de stage e prod será o Neon. O backup faz parte da prontidão para prod (ROADMAP, ordem 13).

## Monitoramento e alertas

**Não há.** Sem rastreamento de erros, painel de métricas ou alerta. O que existe:

- O alarme de orçamento da AWS ([runbook](runbooks/bootstrap-aws-neon.md), seção 3), que ainda não foi executado.
- O orçamento de desempenho da loja: `npm run perf:size` no CI (decisão 126). O Lighthouse local saiu junto com o e2e (decisão 195).

## CI

`.github/workflows/ci.yml`, em todo PR e na `main`: formato, lint, typecheck, dependências, squawk, migrations com a conferência do schema e dos tipos, testes, build, tamanho da loja (`perf:size`). Não há workflow de deploy.
