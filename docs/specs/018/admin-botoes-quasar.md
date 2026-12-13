# `admin/botoes-quasar`: o `q-btn` direto, sem o `FfButton`

> Spec [018](../018-controles-quasar.md): "Botão". Decisão 193. Critérios 1, 2, 3, 6 e 7 (a parte dos botões).
> Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/018-controles-quasar` · Commit: `refactor(admin): q-btn direto no lugar do FfButton (admin/botoes-quasar)`
> Escrita contra a `main` em `b8c3242` (depois do PR #203).

## Objetivo

Trocar os 127 usos do `FfButton` por `q-btn` com as props do Quasar e apagar o `FfButton.vue`. O visual das variantes passa para o `app.css`, pelas classes do próprio Quasar. Só `apps/admin` e `docs` mudam. Se algo pedir mudança fora daí, pare e relate.

## Antes de mexer: as capturas de antes

Tire as capturas da seção "Capturas" **antes** da primeira edição, em `<scratchpad>/018-antes/`. Elas são a base da comparação desta tarefa e das outras duas.

## Arquivos

| Arquivo | O que muda |
|---|---|
| `apps/admin/src/css/app.css` | As cores das variantes, por classe do Quasar (abaixo) |
| `apps/admin/src/components/ui/FfButton.vue` | Sai |
| Os 26 arquivos que importam o `FfButton` (`grep -rln "<FfButton" apps/admin/src`), incluindo o `FfSaveBar.vue` e o `LeaveDialog.vue` | `FfButton` vira `q-btn`; sai o import |
| `apps/admin/src/__tests__/ff-kit.test.ts` | Saem os `describe('FfButton collapse')` e `describe('FfButton iconRight')` e o import |
| `apps/admin/src/__tests__/categories-tab.test.ts` | Novo: o "+" do celular (abaixo) |

## A troca, prop por prop

| `FfButton` | `q-btn` |
|---|---|
| sem `variant` ou `variant="primary"` | `color="primary" unelevated no-caps` |
| `variant="secondary"` | `outline no-caps` |
| `variant="text"` | `flat no-caps` |
| `variant="danger"` | `flat no-caps color="negative"` |
| `variant="tonal"` (só no `OrderDetailDialog.vue`) | `outline no-caps`, como o `secondary` |
| `compact` | `dense` |
| `icon-only` + `aria-label` | `round` + `aria-label`, sem `label` |
| `icon`, `icon-right`, `label`, `loading`, `disable`, `type`, `@click`, slot | iguais |

O `type` do `FfButton` tinha `button` por padrão; o do `q-btn` também é `button`. Confira os `type="submit"`: ficam como estão.

### O `collapse` (9 usos)

Em `IngredientsTab`, `TiersTab`, `ProductsPage`, `OptionsTab` (3), `SizesTab` (3) e `CategoriesTab`. O mesmo padrão em todos, com o `useQuasar()` no `<script setup>`:

```vue
<q-btn
  color="primary"
  unelevated
  no-caps
  icon="add"
  :label="$q.screen.lt.sm ? undefined : 'Nova categoria'"
  :round="$q.screen.lt.sm"
  aria-label="Nova categoria"
  @click="openDialog()"
/>
```

Mantenha a variante que cada um tem hoje. O botão redondo do celular continua com 44 px: ver o CSS abaixo.

## O CSS no `app.css`

Logo depois do bloco `.q-btn` que já existe. Os valores são os do `FfButton.vue` de hoje e as regras da decisão 189:

```css
/* Variantes do q-btn no admin (decisão 193): as cores do antigo FfButton. */
.q-btn--outline {
  color: var(--ff-text);
  background: var(--ff-surface);
}

.q-btn--outline::before {
  border: 1.5px solid var(--ff-border);
}

.q-btn--flat:not([class*='text-']) {
  color: var(--ff-text-secondary);
}

.q-btn--flat.q-btn--round:not([class*='text-']) {
  color: var(--ff-text-3);
}

.q-btn--flat.text-negative {
  color: var(--ff-error) !important;
}

/* O redondo de ícone tem 44 px de alvo de toque. */
.q-btn--round:not(.q-btn--dense) {
  min-width: 44px;
  min-height: 44px;
}
```

Confira na captura se o `!important` é preciso (o Quasar põe `color` pela classe `text-negative`); se não for, tire. O hover passa a ser o do Quasar (a camada `q-focus-helper`); não recrie os tons `--ff-primary-hover` e `--ff-primary-pressed`. Não apague essas variáveis: o `deriveTheme` do `store-core` as gera e a loja usa.

## Testes

### Testes que mudam

- `ff-kit.test.ts`: saem os dois `describe` do `FfButton` e o import. Os outros ficam.
- Nenhum outro teste cita `FfButton` ou `.ff-btn` (`grep -rn "ff-btn\|FfButton" apps/admin/src/__tests__` antes e depois). Os testes que acham botão pelo texto ou pelo papel continuam valendo: o DOM é o mesmo `q-btn`. Se um teste fora desta lista precisar mudar de asserção, **pare e relate**.

### Testes novos

`categories-tab.test.ts`: monta o `CategoriesTab` com um `state` mínimo (o que o componente lê de `props.state`; pode ser `as unknown as MenuConfigState`) e o `canManage` verdadeiro. Use o `resize` do `ff-kit.test.ts` (copie a função).
1. Em 1024 px, o botão "Nova categoria" mostra o texto.
2. Em 390 px, o botão não tem o texto, tem `aria-label="Nova categoria"` e a classe `q-btn--round`.

### e2e

Nenhum e2e usa `.ff-btn`. Os que clicam em botão pelo nome (`getByRole('button', { name })`) continuam valendo. Rode o `npm run e2e` mesmo assim, com as portas livres (confira com `ss -ltnp` e `readlink /proc/<pid>/cwd`; não mate processo de ninguém). Se as portas estiverem ocupadas por outra sessão, espere num laço; se for o dev do usuário, relate e não rode.

### Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

## Capturas

Playwright, 1440 e 390 px, logado como `dono@forno-alto.test` (senha do seed, nos e2e). Se o dev do usuário estiver no ar, suba o admin do worktree em outra porta (`cd apps/admin && npx quasar dev -p 9050`), faça o login em `localhost:9000` e navegue para a `9050`.
- Início;
- Produtos (a lista) e o modal "Novo produto";
- Cardápio › Configuração, aba Categorias (o "+" a 390 px);
- Pedidos, com o detalhe de um pedido aberto ("Recusar" e "Aceitar");
- Loja › Entrega;
- Promoções, com o diálogo de cupom aberto;
- a barra de Salvar (mude um campo da Entrega sem salvar).

Antes em `<scratchpad>/018-antes/`, depois em `<scratchpad>/018-botoes/`, com o mesmo nome de arquivo. Compare par a par. A diferença esperada é só o hover. Botão que mudou de cor, de tamanho ou de borda é defeito: corrija no `app.css` ou relate.

## Docs

- `docs/specs/009b-admin-visual.md` e os outros docs que descrevem o `FfButton` como componente vivo (`grep -rn FfButton docs --include=*.md`, fora de `specs/0*/` de tarefas já feitas): uma nota curta de que a 018 trocou o `FfButton` pelo `q-btn` (decisão 193). Não reescreva specs antigas.
- `docs/ROADMAP.md`: a `admin/botoes-quasar` em execução, depois concluída na branch (o PR é um só, no fim da 018).

## Fora do escopo

O `FfField`, o `FfSwitchRow` e o resto do kit. Cor, raio ou tamanho novo de botão.

## Ao terminar

Relatório com: cada critério da tarefa, com o teste ou a captura que o prova; os testes que mudaram e por quê; os pares de capturas (caminho e o que mudou); a saída da verificação e do e2e. Confira `git status --short --ignored`. Commit local, sem push.
