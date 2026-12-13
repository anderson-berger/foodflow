# 018 — Controles do Quasar direto no admin

Status: **em revisão** (12/12/2026; as 3 tarefas estão na branch; vira concluída depois do merge). Decisão 193. Branch única: `feat/018-controles-quasar` (decisão 187). Tarefas em [`018/README.md`](018/README.md).

## Por que

No admin, o select é o `q-select` direto, mas o campo de texto, o botão e a chave passam por capas do kit: `FfField`, `FfButton` e `FfSwitchRow`. Assim, cada controle tem dois jeitos de ser escrito, e quem lê uma tela não sabe qual vale. A regra passa a ser uma só: no admin, o controle é o do Quasar.

## Como funciona

- **Botão:** o `q-btn` direto. A pílula, os 48 px e o texto sem maiúsculas já vêm do `app.css`. A variante passa a ser uma prop do Quasar:

  | Hoje (`FfButton`) | Depois (`q-btn`) |
  |---|---|
  | `primary` | `color="primary" unelevated` |
  | `secondary` | `outline` |
  | `text` | `flat` |
  | `danger` | `flat color="negative"` |
  | `tonal` (1 uso, `OrderDetailDialog.vue`) | `outline`, como o `secondary` |
  | `compact` | `dense` |
  | `icon-only` | `round` com `aria-label` |
  | `collapse` (9 usos) | `round` e sem `label` abaixo de 600 px (`$q.screen.lt.sm`), com o rótulo no `aria-label` |

  As cores do `outline`, do `flat` e do `negative` vêm do `app.css`, pelas classes do Quasar (`.q-btn--outline`, `.q-btn--flat`, `.text-negative`), com os tokens `--ff-*` de hoje. As regras valem para todo `q-btn` do admin, sem classe extra. Os `q-btn` que já existiam e mudaram de cor (o ☰, o perfil, o "Cancelar" do logo, o "Sair") voltam ao visual de antes com `text-color="dark"`; a cor `dark` do Quasar passa a ser o `--ff-text`. O "Trocar" e o "Remover" de Aparência passam a seguir o padrão do admin, como o "Fechar" e o "Recusar" (aceito em 12/12/2026). O hover passa a ser o do Quasar (a camada clara por cima), no lugar dos tons `--ff-primary-hover` e `--ff-primary-pressed`.

- **Campo:** o `q-input` direto, `outlined`, com o rótulo do Quasar (`label` com `stack-label`), a ajuda em `hint` e o erro em `error` e `error-message`. **O rótulo fica dentro da borda, no alto**, e não mais acima do campo. Os 28 usos que hoje passam outro controle pelo slot do `FfField` (13 arquivos, quase todos `q-select` e `q-input`) ganham o rótulo, a ajuda e o erro no próprio controle. O `q-btn-toggle` não tem rótulo no Quasar: ele fica com um texto acima e o `aria-label` no grupo. A altura de 48 px e a fonte de 15 px vão para o `app.css`.

- **Chave:** o `FfSwitchRow` vira um `q-item tag="label"`, com o título em `q-item-label`, a ajuda em `q-item-label caption` e o `q-toggle` num `q-item-section side`. Clicar em qualquer ponto da linha liga ou desliga a chave.

- **O que não muda:** o resto do kit (`FfCard`, `FfTable`, `FfTabs`, `FfSaveBar`, `FfNotice`, `FfTag`, `FfOptionCards`, `FfListRow`), a cor do tema (`setCssVar('primary', …)` em `stores/theme.ts`), a loja (decisão 127) e a plataforma (decisão 156).

## Decisões

| # | Resumo |
|---|---|
| 193 | **Nova:** no admin, `q-btn`, `q-input` e `q-toggle` direto; saem `FfButton`, `FfField` e `FfSwitchRow`; o visual v3 fica no `app.css`, pelas classes do Quasar; o rótulo do campo é o do Quasar. O resto do kit fica. Alternativas descartadas: um `FfSelect` (mais uma capa); trocar o kit inteiro (mudança grande, arrisca o visual da 009b) |

A decisão 145 continua valendo para as cores, os raios e a pílula. Muda só o meio: o CSS global no lugar das capas. As regras da 189 (o verde só na ação principal e o cinza nos botões de texto) continuam valendo, agora pelo `app.css`.

## Tamanho

Hoje: 127 usos do `FfButton` em 26 arquivos, 68 do `FfField` em 16 arquivos e 8 do `FfSwitchRow` em 6 arquivos. A troca é mecânica e vem numa tarefa por controle.

## Critérios de aceite

1. Nenhum `FfButton`, `FfField` ou `FfSwitchRow` em `apps/admin/src`. Os três arquivos saem de `components/ui/`.
2. `npm run typecheck`, `npm run lint`, `npm test` e `npm run e2e` passam. Os testes que achavam o campo pelo rótulo (`getByLabelText`) continuam achando, agora pelo rótulo do Quasar.
3. Os testes do `FfButton` no `ff-kit.test.ts` saem. O caso do `collapse` vira um teste do `CategoriesTab`: abaixo de 600 px, o "Nova categoria" não tem texto e tem o `aria-label`.
4. O erro do campo aparece no lugar da ajuda, como hoje, e é lido pelo leitor de tela (o `error-message` do Quasar tem `role="alert"`; se não tiver, a tarefa diz o que faz no lugar).
5. A chave liga e desliga clicando no título, e o `q-toggle` tem o nome acessível do título.
6. O botão principal continua na cor do tema da loja. Trocar a cor em Aparência troca a cor do botão sem recarregar.
7. Capturas em 1440 e 390 px, antes e depois, de: Produtos (lista e modal de produto novo), Pedidos (detalhe com "Recusar"), Entrega, Dados da loja e um diálogo de cupom. A diferença esperada é só o rótulo dentro da borda e o hover; qualquer outra vai para a revisão.

## Fora do escopo

- Os outros componentes do kit.
- A loja e a plataforma.
- Mudar a cor, o raio ou o tamanho dos controles.
- Um componente novo de qualquer tipo.
