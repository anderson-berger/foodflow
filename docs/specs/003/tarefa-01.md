# T01 — Pacote `store-core` vazio e as regras de fronteira

> Spec 003: seções 4.2 e 4.3 · README: ajustes 3 e 4 · Depende de: — · Modelo: Sonnet · **Revisão Opus: sim**

## Objetivo

O pacote `@foodflow/store-core` existe, compila, tem um projeto no Vitest e está protegido por regras do dependency-cruiser, cada uma com teste. Ele ainda não exporta nada: as tarefas seguintes movem o código para dentro dele.

## Arquivos

```
packages/store-core/package.json                 novo
packages/store-core/tsconfig.json                novo
packages/store-core/src/index.ts                 novo
packages/store-core/test/index.test.ts           novo (ver critérios)
tsconfig.json                                    + referência ao pacote
vitest.config.ts                                 + projeto store-core
apps/loja/package.json                           + dependência
.dependency-cruiser.cjs                          + 3 regras, 1 regra alterada
tools/depcruise/rules.test.ts                    + casos
tools/depcruise/fixtures/...                     + arquivos abaixo
package-lock.json                                atualizado pelo npm install
```

Módulo de referência: `packages/pizza-pricing` (pacote) e as regras `pizza-pricing-only-contracts` e `frontends-no-backend` (fronteiras).

## Passo a passo

### 1. `packages/store-core/package.json`

```json
{
  "name": "@foodflow/store-core",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts",
    "./testing": "./testing/index.ts"
  },
  "dependencies": {
    "@foodflow/api-client": "*",
    "@foodflow/contracts": "*",
    "@foodflow/pizza-pricing": "*",
    "pinia": "^4.1.0",
    "vue": "^3.5.46"
  },
  "devDependencies": {
    "happy-dom": "^21.0.4"
  }
}
```

As versões de `pinia`, `vue` e `happy-dom` são as mesmas de `apps/loja/package.json`. Se lá estiverem diferentes, copie de lá.

A pasta `testing/` só nasce na T02. A entrada `./testing` aponta para um arquivo que ainda não existe, e isso não quebra nada enquanto ninguém a importar.

### 2. `packages/store-core/tsconfig.json`

```json
{
  "extends": "../config/tsconfig.base.json",
  "compilerOptions": {
    "rootDir": ".",
    "outDir": "dist",
    "tsBuildInfoFile": "dist/tsconfig.tsbuildinfo",
    // Roda no navegador: location, localStorage e fetch vêm do DOM, e nada do Node pode entrar.
    "lib": ["ES2023", "DOM"],
    "types": []
  },
  "include": ["src/**/*", "test/**/*", "testing/**/*"],
  "references": [
    { "path": "../contracts" },
    { "path": "../api-client" },
    { "path": "../pizza-pricing" }
  ]
}
```

### 3. `packages/store-core/src/index.ts`

```ts
// O comportamento da loja, sem visual (spec 003, seção 4; decisão 76). Um front da loja
// importa daqui e só daqui; nenhum .vue e nenhum CSS entram neste pacote.
export {};
```

### 4. `tsconfig.json` (raiz)

Acrescente `{ "path": "packages/store-core" }` em `references`, logo depois de `packages/api-client`.

### 5. `vitest.config.ts`

Acrescente este projeto logo depois do `api-client`:

```ts
      {
        // Os stores usam location e localStorage: precisam de um DOM, mas não montam tela.
        test: {
          name: 'store-core',
          root: 'packages/store-core',
          include: ['test/**/*.test.ts'],
          environment: 'happy-dom',
          environmentOptions: { happyDOM: { url: 'http://forno-alto.loja.localhost:9002/' } },
        },
      },
```

A URL é a mesma do projeto `loja`: os testes que vêm de lá conferem o hostname `forno-alto.loja.localhost`.

### 6. `apps/loja/package.json`

Acrescente `"@foodflow/store-core": "*"` em `dependencies`, em ordem alfabética. Depois rode `npm install` na raiz, para o workspace criar o link, e faça o commit do `package-lock.json`.

### 7. Regras em `.dependency-cruiser.cjs`

Acrescente as três regras abaixo depois de `api-client-only-contracts-zod`:

```js
    {
      name: 'store-core-only-allowed',
      comment:
        'O store-core roda no navegador e não tem visual: só contracts, api-client, pizza-pricing, vue, pinia e zod (os testes e o apoio de testes ficam de fora).',
      severity: 'error',
      from: {
        path: '^packages/store-core/',
        pathNot: '^packages/store-core/(test|testing)/|\\.test\\.ts$',
      },
      // O prefixo ../ aparece nas fixtures do teste, que resolvem para o pacote real.
      to: {
        pathNot:
          '^packages/store-core/|^(\\.\\./)*packages/(contracts|api-client|pizza-pricing)/|(^|/)node_modules/(zod|vue|pinia|@vue)/|^(zod|vue|pinia|@foodflow/(contracts|api-client|pizza-pricing))(/|$)',
      },
    },
    {
      name: 'store-core-no-visual-files',
      comment: 'Nenhum .vue nem folha de estilo no store-core, nem dentro do próprio pacote.',
      severity: 'error',
      from: { path: '^packages/store-core/' },
      to: { path: '\\.(vue|css|scss|sass)$' },
    },
    {
      name: 'store-core-public-entry',
      comment:
        'Um app importa o store-core só pela entrada pública. O /testing é só para os testes.',
      severity: 'error',
      from: { path: '^apps/', pathNot: '/__tests__/|\\.test\\.ts$' },
      to: {
        path: '^(\\.\\./)*packages/store-core/|^@foodflow/store-core/',
        pathNot: '^(\\.\\./)*packages/store-core/src/index\\.ts$',
      },
    },
```

E altere o `from` de `frontends-no-backend`, para valer em todo front da loja, inclusive os Custom futuros (`apps/loja-<nome>`):

```js
      from: { path: '^apps/(admin|loja[^/]*)/' },
```

Atualize o `comment` dela para: `'Os fronts (admin e todo apps/loja*) não importam o banco nem a API.'`

### 8. Fixtures e testes das regras

Crie em `tools/depcruise/fixtures/`, no molde das fixtures do `pizza-pricing`:

| Arquivo | Conteúdo | Deve violar |
|---|---|---|
| `packages/store-core/src/ok.ts` | `export const ok = 'ok';` | — |
| `packages/store-core/src/imports-allowed.ts` | importa `@foodflow/contracts`, `@foodflow/api-client`, `@foodflow/pizza-pricing`, `vue`, `pinia`, `zod` e `./ok.js` | nada |
| `packages/store-core/src/imports-quasar.ts` | `import { Notify } from 'quasar'; export const x = Notify;` | `store-core-only-allowed` |
| `packages/store-core/src/imports-library.ts` | `import { readFileSync } from 'node:fs'; export const x = readFileSync;` | `store-core-only-allowed` |
| `packages/store-core/src/imports-db-package.ts` | importa `@foodflow/db` | `store-core-only-allowed` |
| `packages/store-core/src/imports-vue-file.ts` | `import Comp from './Comp.vue'; export const x = Comp;` (sem criar o `.vue`) | `store-core-no-visual-files` |
| `packages/store-core/src/imports-css.ts` | `import './style.css';` (sem criar o `.css`) | `store-core-no-visual-files` |
| `apps/loja/src/imports-store-core.ts` | `import { formatCents } from '@foodflow/store-core'; export const x = formatCents;` | nada (ver nota) |
| `apps/loja/src/imports-store-core-deep.ts` | `import { x } from '@foodflow/store-core/src/format.js'; export const y = x;` | `store-core-public-entry` |
| `apps/loja/src/imports-store-core-testing.ts` | `import { x } from '@foodflow/store-core/testing'; export const y = x;` | `store-core-public-entry` |
| `apps/loja-exemplo/src/imports-db-package.ts` | o mesmo conteúdo de `apps/loja/src/imports-db-package.ts` | `frontends-no-backend` |

**Nota:** o `formatCents` só passa a existir na T02. Nesta tarefa, `imports-store-core.ts` pode importar só o módulo (`import '@foodflow/store-core';`). O typecheck não alcança as fixtures (o `tools/tsconfig.json` não as inclui); o depcruise só olha o caminho.

Em `tools/depcruise/rules.test.ts`, acrescente as linhas de "Deve violar" ao primeiro `it.each`, e `packages/store-core/src/imports-allowed.ts` e `apps/loja/src/imports-store-core.ts` ao segundo (os que não violam nada).

Se uma fixture não violar o que devia, rode o depcruise com `--output-type json` na pasta das fixtures e veja o `resolved` da dependência. **Ajuste o regex da regra, nunca a fixture nem o teste.** Descreva o ajuste no PR.

## Critérios de aceite

- `packages/store-core/test/index.test.ts` com um teste só: `import * as core from '../src/index.js'` e `expect(Object.keys(core)).toEqual([])`. A T02 troca esse teste pela lista do que o pacote exporta.
- `npx vitest run --project store-core` roda e passa.
- `npm run typecheck` verde, com o pacote no `tsc -b`.
- `npm run depcruise` verde no repositório real.
- `npx vitest run --project tools` verde, com os 8 casos novos de violação e os 2 de permissão.
- Nenhuma mudança em `apps/loja/src`.

## Fora do escopo

Mover qualquer arquivo da loja (T02–T04). A pasta `testing/` (T02).
