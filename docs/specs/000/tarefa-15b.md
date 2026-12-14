# T15b — Infra Serverless e deploy de stage

> Spec: seção 13 (serviços do Compose, artefatos), 11 (agendamento, concorrência, permissão), 7.4 (medir o login) · Depende de: T15a **e do nome e domínios definidos** · **Revisão Opus: sim**

> **Endereços e acréscimos (14/12/2026):** esta tarefa é a 034c. Valem os endereços da [spec 034](../034-colocar-no-ar.md) (decisão 215), e o `serverless.ts` ganha a retenção de logs e os alarmes da decisão 216.

## Arquivos

```
infra/serverless-compose.yml
infra/certs/serverless.ts      ACM em us-east-1: admin[.stage].<dominio-admin> e *.[stage.]<dominio-loja>; validação por DNS
infra/api/serverless.ts        Lambda API (nodejs24.x, arm64, 1024 MB) + HTTP API; Lambda worker (reservedConcurrency 2,
                               agendamento rate(10 minutes) em prod e rate(6 hours) em stage); API com lambda:InvokeFunction só no ARN do worker;
                               env do SSM; package.artifact apontando para o api.zip baixado
infra/web/serverless.ts        S3 privado + CloudFront por front; comportamento /api/* com a origin request policy própria e o
                               header x-origin-secret (13); comportamento padrão no S3 com a CloudFront Function de reescrita
infra/artifacts/serverless.ts  bucket foodflow-artifacts (conta de prod): versionamento, expiração em 1 ano, bucket policy de leitura para o github-deploy de stage
apps/api/build.ts              esbuild → api.zip (handlers lambda e worker); sem dependências nativas
.github/workflows/ci.yml       na main: build + upload de <sha>/api.zip, admin.tar.gz, loja.tar.gz, migrations.tar.gz
.github/workflows/deploy-stage.yml
```

## `deploy-stage.yml`

Na ordem da seção 13: baixa os artefatos do SHA → `dbmate up` com `DATABASE_URL_DIRECT` → deploy de `api` → sync dos `dist/` → invalidação do CloudFront → smoke em `https://admin.stage.<dominio>/api/health` **pelo CloudFront**.

## Pontos que já deram problema no papel (seção 13)

- A origin request policy **não** pode repassar o `Host`, e precisa listar `Origin`, `Content-Type`, `Accept`, `User-Agent`, `X-Request-Id` e `CloudFront-Viewer-Address` explicitamente. A gerenciada `AllViewerExceptHostHeader` não serve.
- Métodos do `/api/*`: todos (`GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE`); cache `CachingDisabled`.
- `ORIGIN_SECRET` chega ao CloudFront como header de origem e à API pelo SSM; nunca escrito no repositório.

## Critérios de aceite

- Merge na `main` → stage atualizado sem passo manual.
- O fluxo vertical (seção 1, itens 1–4) funciona em stage, criando o tenant com `tenant:create` rodado pelo runbook.
- Chamada direta na URL do API Gateway → `403`.
- **Medição do login** (7.4): p50 e p95 de 20 logins em stage, anotados no PR. Se o p95 passar de 1 s, abrir ADR antes de seguir para a T16.

## Fora do escopo

Prod (T16), domínio próprio de restaurante, WAF.
