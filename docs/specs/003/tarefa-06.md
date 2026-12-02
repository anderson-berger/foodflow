# T06 — Nome do produto num lugar só

> Decisão 82 · `produto-v1.md`: seção 9 · Depende de: — · Modelo: Haiku

## Objetivo

O nome que o usuário vê ("FoodFlow") fica numa constante só. Trocar o nome do produto passa a ser editar uma linha. Um lint impede que o nome volte a ser escrito à mão nos apps.

**O que não muda:** os identificadores internos (`@foodflow/*`, `foodflow_app`, `foodflow_owner`, os bancos `foodflow_*`, as variáveis `FOODFLOW_*`). Eles não aparecem para o usuário, e a decisão 82 os deixa como estão. Os domínios também não mudam: o da loja já vem de `STORE_BASE_DOMAIN` na API e de `STORE_HOSTS` no `quasar.config.ts`.

## Onde o nome aparece hoje

```
apps/admin/src/layouts/MainLayout.vue:29    <q-toolbar-title>FoodFlow</q-toolbar-title>
apps/admin/src/pages/LoginPage.vue:45       <h1 class="text-h5 q-my-none">FoodFlow</h1>
apps/admin/index.html:4                     <title>FoodFlow Admin</title>
```

Confira com `grep -rn "FoodFlow" apps --include=*.vue --include=*.ts --include=*.html | grep -v node_modules`. Se aparecer algum lugar a mais, trate-o do mesmo jeito e cite no PR.

## Arquivos

```
packages/contracts/src/brand.ts            novo
packages/contracts/src/index.ts            + export
apps/admin/src/layouts/MainLayout.vue      usa BRAND.name
apps/admin/src/pages/LoginPage.vue         usa BRAND.name
apps/admin/index.html                      <title>Admin</title>
apps/admin/src/App.vue                     define o título da aba
tools/lint/brand.ts                        novo
tools/lint/brand.test.ts                   novo
package.json                               + o lint novo no script "lint"
```

Módulo de referência: `tools/lint/colors.ts` e `tools/lint/colors.test.ts`.

## Código

### `packages/contracts/src/brand.ts`

```ts
// O nome do produto que aparece para o usuário (decisão 82). Trocar o nome é editar só aqui.
// Os identificadores internos (@foodflow/*, papéis e bancos foodflow_*) não seguem este valor.
export const BRAND = { name: 'FoodFlow' } as const;
```

O `contracts` é o único pacote que a API, o admin e a loja já importam, e ele não tem dependência além do `zod`. Por isso a constante mora nele.

Em `packages/contracts/src/index.ts`, acrescente `export * from './brand.js';` no mesmo estilo dos outros exports.

### Admin

- `MainLayout.vue` e `LoginPage.vue`: `import { BRAND } from '@foodflow/contracts';` no `<script setup>` e `{{ BRAND.name }}` no lugar do texto.
- `index.html`: `<title>Admin</title>`. É só o título enquanto o JS não carrega.
- `App.vue` ganha um `<script setup>`:

  ```vue
  <script setup lang="ts">
  import { BRAND } from '@foodflow/contracts';

  document.title = `${BRAND.name} Admin`;
  </script>
  ```

### `tools/lint/brand.ts`

No molde do `colors.ts`: percorre as pastas recebidas na linha de comando e reprova o texto `FoodFlow` (maiúsculas e minúsculas exatamente assim) em arquivos `.vue`, `.ts`, `.js` e `.html`.

- Pula `node_modules`, `dist`, `.quasar` e `__tests__`.
- **Não** pega `@foodflow/...` nem `foodflow_app`: a busca diferencia maiúsculas de minúsculas.
- Mensagem: `<arquivo>:<linha>  nome do produto escrito à mão: use BRAND.name (packages/contracts/src/brand.ts)`.
- Exporta `findBrand(source, file)` e `checkBrand(dir)`, como o `colors.ts`, para o teste.

No `package.json` da raiz, no fim do script `lint`, acrescente:

```
 && node tools/lint/brand.ts apps/admin apps/loja apps/api/src
```

O `apps/api/src` vai sem o resto de `apps/api` para não varrer configurações e testes. Se o `checkBrand` só aceitar uma pasta por vez, aceite várias (`process.argv.slice(2)`).

## Critérios de aceite

Em `tools/lint/brand.test.ts`:

- `findBrand` acha `FoodFlow` num `<h1>`, num template string e num `<title>`.
- `findBrand` **não** acha nada em `import { x } from '@foodflow/contracts'`, em `foodflow_app` nem em `FOODFLOW_APP_PASSWORD`.
- `checkBrand` numa pasta temporária ignora um arquivo dentro de `__tests__/` e acha o de `src/`, com o número da linha certo. Copie o molde da pasta temporária do `colors.test.ts`.

E também:

- `npm run lint` verde no repositório real, com o lint novo rodando.
- Trocar à mão o valor de `BRAND.name` para `Teste` e abrir o admin mostra `Teste` no login, na barra e na aba. Volte para `FoodFlow` antes do commit e diga no PR que conferiu.
- `npm run typecheck` e `npm test` verdes.

## Fora do escopo

O `productName` dos `package.json` dos apps (`"FoodFlow Admin"`, `"FoodFlow Loja"`): o Quasar não mostra esse valor em lugar nenhum hoje, e o lint não olha `package.json`. Domínio de prod, e-mails e textos legais: entram quando existirem, já usando o `BRAND`.
