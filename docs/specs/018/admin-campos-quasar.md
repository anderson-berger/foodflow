# `admin/campos-quasar`: o `q-input` direto, sem o `FfField`

> Spec [018](../018-controles-quasar.md): "Campo". Decisão 193. Critérios 1, 2, 4 e 7 (a parte dos campos).
> Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/018-controles-quasar` · Commit: `refactor(admin): rótulo do Quasar no lugar do FfField (admin/campos-quasar)`
> Depende de `admin/botoes-quasar`, na mesma branch.

## Objetivo

Trocar os 68 usos do `FfField` (16 arquivos) pelo controle do Quasar com o rótulo, a ajuda e o erro dele, e apagar o `FfField.vue`. O rótulo fica dentro da borda, no alto (`stack-label`). Só `apps/admin`, `e2e` e `docs` mudam. Se algo pedir mudança fora daí, pare e relate.

## A troca

### Sem slot (40 usos): vira `q-input`

```vue
<!-- antes -->
<FfField v-model="form.name" label="Nome" help="Aparece na loja." :error="errors.name" prefix="R$" inputmode="decimal" />

<!-- depois -->
<q-input
  v-model="form.name"
  outlined
  stack-label
  label="Nome"
  hint="Aparece na loja."
  :error="!!errors.name"
  :error-message="errors.name ?? undefined"
  prefix="R$"
  inputmode="decimal"
/>
```

- `help` → `hint`; `error` → `:error` + `:error-message`; `prefix`, `suffix`, `type`, `inputmode`, `disable` iguais.
- Campo sem `help`: acrescente `hide-bottom-space`, para não reservar o espaço da ajuda.

### Com slot (28 usos, 13 arquivos): o rótulo vai para o controle de dentro

O `FfField` some; o `q-select` ou `q-input` de dentro ganha `outlined`, `stack-label`, `label`, `hint`, `error` e `error-message`, como acima, e perde o `:for="id"` e o `aria-describedby` que vinham do slot. Os outros casos:
- `q-btn-toggle` (1 uso): o Quasar não tem rótulo nele. Um `<div class="text-caption">` com o texto acima, e `role="group"` com `aria-label` no `q-btn-toggle`.
- `FfOptionCards`, `FfSwitchRow` ou outro componente dentro do slot: o rótulo vira um `<div class="text-caption">` acima, e o componente fica como está. Se for mais que 3 casos, pare e relate: a spec não previu.

### CSS no `app.css`

O `FfField` dava 48 px de altura e fonte de 15 px. No `app.css`, junto do bloco `.q-field--outlined` que já existe:

```css
.q-field--outlined .q-field__control {
  min-height: 48px;
  background: var(--ff-surface);
}

.q-field__native,
.q-field__prefix,
.q-field__suffix {
  font-size: 15px;
}
```

Sem `height` fixo: com `stack-label`, o Quasar precisa de altura para o rótulo, e o `q-select` múltiplo cresce. Confira na captura.

## Testes

### Testes que mudam

- `product-form-page.test.ts:81-90` e `new-product-dialog.test.ts:94`: o ajudante `field(label)` procura `label.ff-field__label`. Ele passa a achar o campo pelo rótulo do Quasar: o `<label>` do `q-field` tem `for` apontando para o `id` do controle. Se não tiver (`grep` no DOM montado), use o `.q-field__label` com o texto e suba até `.q-field`, descendo ao `input`. Mesma asserção, outro seletor.
- `new-product-dialog.test.ts:133` e `:267` usam `.q-field__native` e `.q-field`: devem continuar valendo.
- Qualquer outro teste que cite `ff-field` (`grep -rn "ff-field" apps/admin/src/__tests__`). Se um teste fora desta lista precisar mudar de asserção, **pare e relate**.

### Testes novos

Em `ff-kit.test.ts` não há mais o que testar do `FfField`. Um caso em `new-product-dialog.test.ts`: com o nome vazio e "Criar produto", o erro aparece no lugar da ajuda e o elemento do erro tem `role="alert"`. Se o `error-message` do Quasar não tiver `role="alert"`, **pare e relate** antes de inventar um jeito (critério 4 da spec).

### e2e

O admin é achado pelo rótulo em `e2e/tests/*.spec.ts` (`getByLabel('Código')`, `getByLabel('Percentual', { exact: true })`, `getByLabel('Unidade')` e outros). O `getByLabel` do Playwright acha o `q-input` pelo `<label for>` do Quasar. Rode o `npm run e2e` inteiro, com as portas livres (como na `admin/botoes-quasar`). Se um `getByLabel` quebrar porque o nome acessível agora inclui o prefixo ou a ajuda, troque por `{ exact: true }` ou pelo papel com o nome, e liste no relatório.

### Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

## Capturas

As mesmas telas da `admin/botoes-quasar`, em `<scratchpad>/018-campos/`, mais Loja › Dados da loja e Aparência. Compare com `<scratchpad>/018-antes/`. A diferença esperada: o rótulo dentro da borda, no alto. Campo mais alto ou mais baixo que 48 px, texto cortado ou erro fora do lugar é defeito.

## Docs

- Mesma nota curta nos docs que descrevem o `FfField` como vivo (`grep -rn FfField docs --include=*.md`).
- `docs/ROADMAP.md`: a `admin/campos-quasar` concluída na branch.

## Fora do escopo

O `FfSwitchRow` (é a próxima tarefa) e o resto do kit. O `q-select` que já é usado sem `FfField` fica como está.

## Ao terminar

Relatório como na `admin/botoes-quasar`. Commit local, sem push.
