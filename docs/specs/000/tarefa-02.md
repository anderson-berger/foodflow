# T02 — Papéis do Postgres, migrations, tipos e guardrails

> Spec: seções 5 (inteira), 14 (passos 5–6), 15 (G1–G6) · Depende de: T01 · **Revisão Opus: sim**

## Objetivo

Banco criado do zero por script, com os dois papéis, as duas migrations, os tipos gerados e os guardrails que reprovam qualquer tabela de tenant mal feita no futuro.

## Arquivos

```
packages/db/package.json             scripts db:up, db:down, db:dump, db:types, db:check (CI)
packages/db/bootstrap.sql            exatamente o bloco de 5.1 (sem os privilégios padrão)
packages/db/bootstrap.sh             chama psql -v owner_password=… -v app_password=… -f bootstrap.sql
packages/db/migrations/20261201000001_platform_globals.sql   privilégios padrão + revoke em schema_migrations + 5.3 + tabelas globais de 5.4; down na ordem inversa
packages/db/migrations/20261201000002_tenant_tables.sql      units, tenant_memberships, membership_units + RLS de 5.5 (as duas policies); down na ordem inversa
packages/db/schema.sql               gerado por dbmate dump
packages/db/src/types.ts             gerado por kysely-codegen --camel-case
packages/db/src/index.ts             export type { DB } from './types'
packages/db/global-tables.txt        tenants, tenant_domains, accounts, auth_throttle, sessions, outbox_events, schema_migrations — uma por linha, com justificativa
packages/db/__tests__/guardrails.test.ts   G1–G6
.devcontainer/docker-compose.yml     monta bootstrap.sh em /docker-entrypoint-initdb.d e bootstrap.sql em /bootstrap; senhas por env
.squawk.toml (ou equivalente)
.github/workflows/ci.yml             + serviço postgres:18, bootstrap, dbmate up, db:check, squawk
```

## Variáveis de ambiente

| Variável | Papel | Uso |
|---|---|---|
| `DATABASE_URL` | `foodflow_app` | API, worker, testes de integração |
| `DATABASE_URL_DIRECT` | `foodflow_owner` | dbmate (migrations) e o G6 |

Os mesmos nomes valem em stage/prod (seção 13). Local usa `sslmode=disable`.

## Detalhes

- **CI:** o serviço de container do GitHub Actions não monta arquivos no `initdb.d`. Rode o `bootstrap.sh` num passo do job, com `psql` contra o serviço, como `postgres`.
- **`db:check`** (CI): depois do `dbmate up`, roda `dbmate dump` e `kysely-codegen` e falha se `schema.sql` ou `types.ts` mudarem (`git diff --exit-code`).
- **squawk:** se uma regra não fizer sentido numa tabela criada na mesma migration (ex.: índice não concorrente em tabela nova), desligue a regra **só naquele arquivo**, com comentário explicando. Nunca desligue globalmente.
- **G4:** use `pg_has_role('foodflow_app', r.oid, 'member')` sobre `pg_roles` com `rolsuper or rolbypassrls`; mesma checagem para `foodflow_owner`.
- **G6:** cria uma tabela temporária de teste conectado como `foodflow_owner` (`DATABASE_URL_DIRECT`), confere os privilégios do `foodflow_app` em `information_schema.role_table_grants` e apaga a tabela.
- **G2 e G3** leem `pg_constraint`/`information_schema` e comparam com `global-tables.txt`; o arquivo é lido pelo teste, não duplicado em código.

## Critérios de aceite

- Banco novo → `bootstrap.sh` → `dbmate up` → `dbmate down` duas vezes → `dbmate up` funciona sem erro (o down é real).
- G1–G6 passam. Para provar que pegam erro: num teste extra, uma migration de mentira com tabela de tenant **sem** `force row level security` faz o G1 falhar (rodar numa transação revertida, sem deixar resto no banco).
- `db:check` falha se alguém editar o `schema.sql` à mão.

## Fora do escopo

Qualquer código TypeScript além dos tipos gerados e dos testes. Repositórios e `withTenant` são da T04.
