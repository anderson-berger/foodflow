# 022 — "Iniciar turno" num cartão, sem cobrir a tela (009d, tarefa 3)

## Contexto

Hoje, ao abrir Pedidos, um `q-dialog` `persistent maximized` cobre a tela inteira, com menu e cabeçalho. Só sai por "Iniciar turno" ou "Continuar sem som". Depois de "Continuar sem som" aparece um aviso laranja, e o nome da unidade ("Matriz") fica solto ao lado do botão de cancelamento automático.

A tarefa foi escrita em 12/12 no processo antigo (branch local `feat/admin-turno-pedidos`, commit 94749da, sem push; maquete na página "Turno de Pedidos (tarefa 3)" de https://claude.ai/artifact/Rcff8mLsy8XbmLRV5zr8vV). Este plano a refaz no processo v2 (decisão 195): número próprio, sem e2e, sem captura, uma branch nova da `main`. O conteúdo de tela é o mesmo da maquete.

**Objetivo:** o turno vira um cartão "O som está desligado" no topo de Pedidos, com o menu, o cabeçalho e o painel à vista; com o turno iniciado, o cabeçalho mostra "Turno iniciado · som ligado".

## Estado conferido (13/12/2026)

- `main` = d336ef4 (PR #205). O `OrdersPage.vue` não mudou desde a spec antiga.
- Decisão **190** livre na `main` e nas branches abertas (a 018 usa a 193). Spec **022** livre (020 e 021 estão em branches abertas).
- Nenhum teste unitário cita `OrdersPage`, `start-shift` ou "Continuar sem som". Não há mais e2e.
- **Risco de conflito:** a branch local `feat/018-controles-quasar` (sem push) troca `FfButton`/`FfField` por `q-btn`/`q-select` no mesmo `OrdersPage.vue`. Este plano parte da `main` (com `FfButton`). Quem entrar depois resolve: se a 018 entrar primeiro, o botão do cartão vira `q-btn color="primary" unelevated no-caps`, como os outros da 018.

## Arquivos

| Arquivo | O que muda |
|---|---|
| `apps/admin/src/modules/orders/pages/OrdersPage.vue` | Sai o `q-dialog`, o `askShift`, a `beginShift`, o `FfNotice` "Sem som", o `<span v-else>{{ unitName }}</span>` e o `unitName`. Entra o cartão do turno e a pílula "Turno iniciado". Colunas e "Encerrados" com borda |
| `docs/specs/022-turno-pedidos.md` | Novo: este plano |
| `docs/decisoes.md` | Decisão 190 (Aceita), entre a 189 e a 191 |
| `docs/specs/009d-admin-moldura.md` | Seção "Turno de Pedidos (decisão 190)" apontando a 022; sai a linha "A tela 'Iniciar turno'… próxima tarefa" do fora do escopo |
| `docs/specs/006-pedido.md` (~linha 252) | No fim do item "Iniciar turno": "A partir da decisão 190, é um cartão no topo da tela de Pedidos, e não tela cheia." |
| `docs/ROADMAP.md` | Linha 3 na tabela da 009d (`022-turno-pedidos`, Concluída ao fechar o PR) e "Onde estamos" |

`useOrderAlarm.ts`, `browser-alarm.ts`, `OrderCard` e `OrderDetailDialog` não mudam.

## O cartão do turno

Aparece com `!alarm.shiftStarted.value`, logo abaixo do `PageHeader`, antes dos outros avisos:

```html
<section v-if="!alarm.shiftStarted.value" class="shift" aria-labelledby="shift-title">
  <span class="shift__icon" aria-hidden="true"><q-icon name="notifications_off" size="22px" /></span>
  <div class="shift__text">
    <h2 id="shift-title" class="shift__title">O som está desligado</h2>
    <p class="shift__description">
      Inicie o turno para o alarme tocar a cada pedido novo e a tela ficar acesa.
    </p>
  </div>
  <FfButton label="Iniciar turno" icon="notifications_active" data-testid="start-shift"
    class="shift__action" @click="alarm.startShift" />
</section>
```

- `.shift`: flex, `align-items: center`, `gap: 16px`, `padding: 18px 20px`, `margin-bottom: 20px`, fundo `--ff-surface`, borda `1px solid var(--ff-border)`, raio `--ff-radius-card`.
- `.shift__icon`: 44 × 44, raio 12 px, fundo `--ff-warning-bg`, cor `--ff-warning`, centrado, `flex: none`.
- `.shift__text`: `flex: 1; min-width: 0`. Título `--ff-font-display`, 17 px, 700, `margin: 0`. Frase 13.5 px, `--ff-text-3`, `line-height: 1.45`, `margin: 2px 0 0`.
- Botão `primary` (padrão do `FfButton`), sem `compact`.
- Abaixo de 600 px: `flex-wrap: wrap; padding: 16px; gap: 14px`; o botão vai para a linha de baixo com `width: 100%`.

## Turno iniciado

No slot `actions` do `PageHeader`, antes do `AutoCancelDialog`:

```html
<span v-if="alarm.shiftStarted.value" class="shift-on" role="status">
  <span class="shift-on__dot" aria-hidden="true"></span>Turno iniciado · som ligado
</span>
```

- `.shift-on`: inline-flex, `gap: 8px`, `height: 40px`, `padding: 0 14px`, raio 999 px, fundo `--ff-success-bg`, cor `--ff-success`, 13.5 px, 600, `white-space: nowrap`.
- `.shift-on__dot`: 8 × 8, redondo, `--ff-success-dot`.
- O aviso "As notificações estão bloqueadas neste navegador." fica como está.

## Colunas

- `.board__column`: mais `border: 1px solid var(--ff-border)`.
- "Encerrados": o `q-expansion-item` dentro de um contêiner com a mesma borda, raio `--ff-radius-card`, fundo `--ff-surface`, `overflow: hidden`, `margin-top: 20px` (sai o `q-mt-md`). Rótulo 14.5 px, 600.

## Etapas

1. Worktree `<scratchpad>/wt-022` com `git worktree add -b feat/022-turno-pedidos <dir> origin/main` e `--no-track` (há outras sessões abertas); `npm ci` nela.
2. Gravar este plano em `docs/specs/022-turno-pedidos.md`.
3. Sonnet implementa o `OrdersPage.vue` e as edições de docs (006, 009d).
4. Opus revisa o diff, confere os critérios, escreve a decisão 190 e o ROADMAP, faz **um commit**: `feat(admin): iniciar turno num cartão da tela de Pedidos (022)`, e entrega o comando de push.
5. A branch antiga `feat/admin-turno-pedidos` (só local) fica como está; apagar é com você.

## Critérios de aceite

1. `grep -n "q-dialog\|Continuar sem som\|Sem som\|askShift\|beginShift\|unitName" apps/admin/src/modules/orders/pages/OrdersPage.vue` vazio.
2. O cartão aparece com `!alarm.shiftStarted.value`; o botão chama `alarm.startShift` direto.
3. A pílula "Turno iniciado · som ligado" aparece só com `alarm.shiftStarted.value`.
4. O seletor de unidade (mais de uma unidade) continua; com uma só, não aparece nada no lugar.
5. `.board__column` e o contêiner do "Encerrados" têm borda.
6. Decisão 190 no `decisoes.md`, 006 e 009d atualizadas, ROADMAP com a linha da 022.
7. Verificação da raiz passa: `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test`.

## Como testar (você, na tela)

1. Abra `/pedidos`: o menu, o cabeçalho e as colunas estão à vista; o cartão "O som está desligado" está no topo; não há "Matriz" solto.
2. Clique em "Iniciar turno" (aceite a notificação): o cartão some, e "Turno iniciado · som ligado" aparece no cabeçalho. Um pedido novo toca o alarme.
3. Vá para outra tela e volte a Pedidos: o cartão volta (o turno vale só com a tela aberta, como hoje).
4. No celular (ou DevTools a 390 px): o botão ocupa a largura do cartão e o texto não corta; as abas funcionam.
5. A 1440: as colunas e o "Encerrados" têm borda.

## Decisões

- Respeita: 188 (moldura), 189 (verde só na ação principal, cartões com borda), 195 (processo v2) e o alarme da 006, seção 11.1 (turno só com a tela aberta).
- Nova: **190** — O "Iniciar turno" de Pedidos deixa de ser tela cheia: vira um cartão no topo da tela ("O som está desligado"), com o painel, o menu e o cabeçalho à vista. Saem o "Continuar sem som" e o aviso "Sem som"; com o turno iniciado, o cabeçalho mostra "Turno iniciado · som ligado". O turno continua valendo só enquanto a tela está aberta. Sai o nome da unidade solto ao lado do cancelamento automático.

## Fora do escopo

Guardar o turno ao trocar de tela; `useOrderAlarm`, som e Wake Lock; `OrderCard` e `OrderDetailDialog`; contador de pedidos no menu.
