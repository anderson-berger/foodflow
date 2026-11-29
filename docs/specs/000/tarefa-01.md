# T01 — Monorepo, devcontainer, lint, testes e CI básico

> Spec: seções 4, 14 (passos 1–4 e 7) e "Versões fixadas" · Depende de: — · Revisão Opus: não

## Objetivo

Repositório vazio que compila, lint e testa no CI, com a estrutura de pastas da seção 4 e as regras de dependência gerais já ativas. Nenhuma regra de negócio.

## Arquivos

```
package.json                      npm workspaces: apps/*, packages/*; scripts typecheck, lint, format:check, depcruise, test
.nvmrc                            24
.gitignore, .editorconfig, .prettierrc
packages/config/tsconfig.base.json   strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes, module/moduleResolution NodeNext, target ES2023
packages/config/eslint.config.js     flat config, typescript-eslint (type-checked), prettier
tsconfig.json                     raiz com references para cada workspace (tsc -b)
vitest.config.ts                  projects por workspace; NÃO desligar o isolamento entre arquivos (6.4)
.dependency-cruiser.cjs           regras gerais da seção 4 (ver abaixo)
.devcontainer/devcontainer.json, Dockerfile (Node 24), docker-compose.yml (serviços app + postgres:18)
.github/workflows/ci.yml          npm ci → tsc -b → eslint → prettier --check → depcruise → vitest
packages/contracts/               package.json, tsconfig, src/index.ts (vazio exportável), um teste trivial
apps/api/                         package.json, tsconfig, src/.gitkeep
docs/specs/ docs/decisions/ docs/domains/ docs/guides/ docs/runbooks/   (com .gitkeep onde vazio)
```

- `docker-compose.yml`: o serviço `postgres` usa `postgres:18` e monta o volume em **`/var/lib/postgresql`** (5.1), não em `.../data`. A montagem do `bootstrap.sh` e as senhas entram na T02.
- `apps/admin`, `apps/loja`, `packages/db` e `packages/api-client` **não** são criados aqui; cada um nasce na sua tarefa.

## Regras do dependency-cruiser nesta tarefa

Só as que não dependem de arquivos que ainda não existem:

- `apps/*` não importa outro `apps/*`.
- `packages/contracts` só importa `zod`.
- `apps/api/src/modules/X` não importa arquivos internos de `modules/Y` (só `modules/Y/index.ts`).
- `apps/admin` e `apps/loja` não importam `packages/db` nem `apps/api`.

As regras de `kysely.ts`, `with-account.ts` e `tenant-tx.ts` entram na T04.

Cada regra precisa de um teste que prove que ela funciona: um arquivo de fixture com a importação proibida, fora do grafo normal, e um teste que roda o depcruise nele e espera a violação. Sem isso, uma regra com o caminho errado passa calada.

## Critérios de aceite

- `npm ci && npx tsc -b && npm run lint && npm run format:check && npm run depcruise && npm test` passa do zero no devcontainer e no CI.
- O teste das regras do dependency-cruiser falha se uma regra for removida.
- O devcontainer sobe com `postgres:18` acessível do container `app` (o banco ainda vazio).

## Fora do escopo

Banco, migrations, Hono, qualquer código de API, fronts, deploy.
