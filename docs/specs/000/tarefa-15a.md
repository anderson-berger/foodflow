# T15a — Runbook de bootstrap AWS + Neon

> Spec: seção 13 (contas, banco, DNS), decisões 52–55 · Depende de: T14 · Revisão Opus: não
> **Entregável: `docs/runbooks/bootstrap-aws-neon.md`.** É um passo a passo para o dono do projeto executar à mão. A IA escreve o documento; não roda nenhum comando contra AWS ou Neon.

## O que o runbook cobre, nesta ordem

1. **AWS Organizations** na conta `foodflow-management`; criar `foodflow-stage` e `foodflow-prod`. MFA no usuário root de cada conta, e depois não usar mais o root.
2. **IAM Identity Center** na conta de gestão: um usuário para o dono, conjunto de permissões de administrador nas contas de stage e prod.
3. **Budgets:** um alarme por conta (stage e prod), com valor a definir pelo dono e e-mail de aviso.
4. **OIDC do GitHub** em stage e prod: provedor `token.actions.githubusercontent.com` e os papéis:
   - `github-deploy` (stage): trust só para `<sub-prefixo>:environment:stage`.
   - `github-deploy` (prod): trust só para `<sub-prefixo>:environment:production`.
   - O `<sub-prefixo>` é o que o GitHub informa para o repositório (`repo:<org>/<repo>`, ou a forma com IDs numéricos).
   - `github-artifacts` (prod): só a `main`, só `s3:PutObject` no bucket `foodflow-artifacts` (o bucket em si nasce na T15b).
   - Permissões dos papéis de deploy: começar amplas (o que o Serverless precisa) e anotar no runbook que serão restringidas depois do primeiro deploy, olhando o CloudTrail.
5. **GitHub:** environments `stage` e `production`, os dois limitados à branch `main` (sem aprovação obrigatória: o repositório é privado, em plano Pro ou Team); secrets `SERVERLESS_ACCESS_KEY` (repositório) e `DATABASE_URL_DIRECT` (por environment).
6. **Serverless Framework:** criar a conta/organização e gerar o access key.
7. **Neon:** projetos `foodflow-stage` e `foodflow-prod` em `aws-sa-east-1`. **Antes de criar, confirme que a região oferece Postgres 18**; se não oferecer, pare e volte para a spec (cai para 17 nos três lugares). Em prod, desligar a escala a zero se o plano permitir.
8. **Papéis do banco:** rodar o `bootstrap.sh`/`psql` com o `neondb_owner` em cada projeto. **Nunca** criar os papéis pelo console do Neon (5.1). Conferir com `select rolname, rolbypassrls from pg_roles where rolname like 'foodflow_%'` e com `select … from pg_auth_members` que eles não são membros de `neon_superuser`.
9. **SSM Parameter Store** em cada conta, em `/foodflow/<stage>/<NOME>`: `DATABASE_URL` (pooler, `foodflow_app`), `ALLOWED_ORIGINS`, `SESSION_COOKIE_NAME`, `ORIGIN_SECRET` (gerado com `openssl rand -base64 32`), `WORKER_FUNCTION_NAME`. Os valores que dependem do domínio ficam com marcador até a T15b.

Cada passo termina com uma linha "Como conferir" e uma caixa para marcar.

## Critérios de aceite

- O runbook não contém nenhum segredo, ID de conta real nem e-mail real; usa marcadores como `<ID-CONTA-STAGE>`.
- Toda permissão IAM escrita no runbook tem uma linha dizendo para que serve.

## Fora do escopo

Domínios, certificados e qualquer recurso criado pelo Serverless (T15b).
