# 024 — Horários: tela nova no desktop e status no fuso da loja

> Status: **em revisão** nesta branch (`feat/024a-horarios-desktop`). A 024b (celular e bottom sheet) fica para outra sessão. Decisão: **202**.

Branch: `feat/024a-horarios-desktop`, criada da `main` atualizada (`8f88a31`), com `--no-track` e em worktree.

## Contexto

O handoff "Redesign da tela Loja › Horários" (canvas no claude.ai) aponta estes problemas: a tela desperdiça largura, o toggle "Abre neste dia" briga com o "+ turno", o estado vazio é fraco e não há ação em lote. O domínio já existe desde a spec 005 e não muda: `@foodflow/opening-hours` (D1: até 3 turnos, sobreposição contando a meia-noite, 24 h quando abre = fecha), `PUT /shifts` com a semana inteira e a pausa (decisão 93).

O handoff também revelou um defeito: o texto do status, no admin ([unit-status.ts](../../apps/admin/src/modules/units/unit-status.ts)) e na loja ([status-text.ts](../../packages/store-core/src/operation/status-text.ts), [conditions.ts](../../packages/store-core/src/operation/conditions.ts) `weekRows`), calculava "hoje", "amanhã" e a hora no **fuso do navegador**.

O que o usuário decidiu: manter a 194 (barra sempre visível); abrir uma exceção à 189 (4) só para Horários; ligar "Pausar" à pausa que já existe; sem duração mínima; modelos fixos; dividir em 024a e 024b.

## O que muda

### 1. Status no fuso da loja (contrato, API, admin e loja)

- `OpeningStatus` ([operation.ts](../../packages/contracts/src/operation.ts)) ganha o campo `timeZone: string`. Ele vale para o admin (`Unit`, `UnitOperation`) e para a loja (`PublicStore`).
- `toOpeningStatus(state, timeZone)` ([units.mapper.ts](../../apps/api/src/modules/units/units.mapper.ts)): os 3 pontos que chamam a função (`units.service.ts` duas vezes e `units.operation.service.ts`) já têm o fuso à mão.
- Admin: `unitStatusText` usa `status.timeZone`. A hora vem de `Intl.DateTimeFormat` com `timeZone`, e o "dia de calendário" também, no lugar de `getHours`/`getDay`. Os textos atuais ficam ("Aberta até 23:30", "Fechada · sem horário").
- Loja: `statusText` e `weekRows` recebem o fuso do status. O store-core não pode depender de `opening-hours` (regra `store-core-only-allowed` do depcruise), então o ajudante do fuso (`zoned-time.ts`) entra em `store-core/src/operation/`.
- As fixtures de teste com `OpeningStatus` ganham `timeZone: 'America/Sao_Paulo'`.

### 2. Regras do formulário ([shifts-form.ts](../../apps/admin/src/modules/units/shifts-form.ts), funções puras)

- `setDayOpen`: desligar guarda os turnos num cache da sessão (`Map<dia, ShiftRow[]>`, de quem chama) e esvazia o dia. Ligar restaura o que foi guardado ou cria `18:00–23:00`.
- `dayErrors(week): (string | null)[]` faz a mensagem inline por dia:
  - hora inválida;
  - "Turnos se sobrepõem" (no mesmo dia);
  - "Começa antes de fechar o turno de <dia anterior>" (a parte depois da meia-noite do dia anterior, com sábado → domingo incluído).

  Ela reaproveita `shiftsError` do `opening-hours` sobre o dia e sobre o par (dia anterior, dia). O `toShifts` segue como barreira final antes do PUT.

- `weeklySummary(week)` → "6 dias abertos · 36,5 h por semana" (24 h conta 24).
- `timelineBars(rows)` → `{ left, width }` em %, na janela 06:00–06:00. A parte antes das 06:00 é cortada: a linha do tempo é decorativa.
- `copyDays(week, from, to[])` substitui o `copyToAllDays`.
- `TEMPLATES`, fixos:
  - Só jantar: ter–dom, 18:00–23:30;
  - Almoço e jantar: seg–sáb, 11:00–14:30 e 18:00–23:00.

  Mais `applyTemplate(id)` → `WeekForm`.

- `localNow(timeZone, now)` → `{ weekday, minute }`, para o selo "Hoje" e o marcador laranja da hora atual.

### 3. Tela ([ShiftsTab.vue](../../apps/admin/src/modules/units/tabs/ShiftsTab.vue), quebrada em componentes em `units/components/`)

- **Cabeçalho** ([StoreOperationPage.vue](../../apps/admin/src/modules/units/pages/StoreOperationPage.vue)): título "Horários de atendimento". O [StoreScreen.vue](../../apps/admin/src/modules/units/components/StoreScreen.vue) aceita ações extras no slot `#actions`, ao lado do seletor de unidade.
- **Botão Pausar/Retomar** no cabeçalho: usa `useActiveUnitStore().setPaused`, como o [StoreStatusPill.vue](../../apps/admin/src/components/StoreStatusPill.vue).
  - Aparece só com a loja aberta (Pausar) ou pausada (Retomar).
  - Exige a permissão `units.toggle_open`.
- **Cartão "Semana padrão"** em largura inteira (`FfCard` sem `aside`, exceção da decisão 202):
  - no topo, o resumo, `Copiar horários` e `Aplicar modelo` (`q-btn-dropdown`);
  - o cabeçalho de colunas `DIA | ABERTO | TURNOS | 06h 12h 18h 00h 06h`.
- **Linha do dia** (`ShiftDayRow.vue`):
  - o nome e o selo "Hoje";
  - o `q-toggle` com `aria-label` "Abrir/Fechar domingo";
  - os turnos inline `[18:00] – [23:30]` com `q-input type="time"`, o selo "+1 dia" (`FfTag`), o "24 horas" mantido, o `×` com `aria-label` e o "+ turno" até 3;
  - a linha do tempo, com `aria-hidden`;
  - o menu `⋯` com "Copiar para…" e "Limpar".

  Dia fechado: fundo cinza claro, nome cinza e "Fechado o dia todo". O erro do dia aparece embaixo da linha. Abaixo de ~900 px, as colunas quebram (grid com `grid-template-areas`). Nenhuma largura fixa passa de 360 px.

- **Rodapé do cartão:** "Um dia só fica aberto se tiver turno. Turnos que passam da meia-noite contam para o dia em que começam."
- **Copiar** (`CopyDaysDialog.vue`): escolhe o dia de origem (já preenchido quando vem do `⋯`) e marca os dias de destino. Altera só o estado local.
- **Estado vazio** (`ShiftsEmptyState.vue`): aparece quando a semana gravada não tem turno e o dono ainda não escolheu nada.
  - 3 cartões selecionáveis ("Só jantar" com o selo "Comum em pizzarias", "Almoço e jantar", "Do zero").
  - O botão "Continuar com este modelo" preenche o editor **sem salvar**: a barra fica com "Alterações não salvas".
- **Barra de salvar:** `FfSaveBar` como está (decisão 194). O rótulo vira "Salvar alterações".
  - Salvar fica bloqueado com erro de dia: o aviso aponta o primeiro.
  - Depois de salvar, `useActiveUnitStore().load()` atualiza a pílula do cabeçalho e o ponto do menu.
  - O `useLeaveGuard` fica.
- **Ponto laranja no menu "Horários"** ([MainLayout.vue](../../apps/admin/src/layouts/MainLayout.vue) e [menu.ts](../../apps/admin/src/layouts/menu.ts), com o campo opcional `attention` no item): aparece quando a unidade ativa está `!open && !paused && opensAt === null`, ou seja, sem nenhum turno.
- Visual: só os tokens do tema atual (`--ff-*`). Horários com `font-variant-numeric: tabular-nums`.

## Fora da 024a

- Celular de verdade (faixa da semana, lista, bottom sheet, barra numa linha): fica para a 024b. Na 024a o celular só não pode quebrar, nem rolar para o lado.
- Datas especiais, prévia da vitrine, "parar 15 min antes" e configuração de fuso (propostas da seção 3 do handoff).
- Duração mínima de turno; mudança na D1; contagem "N alterações" (a 194 mantém o texto).

## Decisão 202 (texto proposto)

A tela de Horários sai da regra (4) da 189: o cartão "Semana padrão" ocupa a largura toda, sem a coluna de título de 280 px, porque a linha do tempo de cada dia precisa de espaço. Um dia está aberto se e só se tem turno: o toggle é atalho (desligar guarda os turnos na sessão; ligar restaura ou cria 18:00–23:00). Os modelos do estado vazio são fixos. O status (admin e loja) é calculado e escrito no fuso do restaurante, que passa a vir no `OpeningStatus`. A barra de salvar segue a 194. A D1 não muda (24 h continua valendo, sem duração mínima).

## Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Sem migration.

## Critérios de aceite

- [ ] Unidade sem turno: o estado vazio, o ponto laranja no menu "Horários" e a pílula "Fechada · sem horário".
- [ ] "Só jantar" → o editor preenchido e a barra com "Alterações não salvas"; Descartar volta ao estado vazio.
- [ ] Sexta 18:00–00:30 mostra "+1 dia"; sábado 00:00–02:00 mostra erro inline e bloqueia o salvar.
- [ ] O toggle desliga e religa um dia: os turnos voltam.
- [ ] "Copiar para…", "Limpar" e "Aplicar modelo" mudam só o formulário; Salvar grava; a pílula do cabeçalho atualiza.
- [ ] Pausar/Retomar no cabeçalho funciona com a loja aberta (ou pausada) e exige `units.toggle_open`.
- [ ] Janela em 360 px: sem rolagem lateral.
- [ ] Loja pública: "abre hoje/amanhã às" igual ao admin; trocar o fuso do navegador no DevTools não muda o texto.
- [ ] Os testes novos das funções puras (semana vazia, noturno, sábado → domingo, 3 turnos, toggle, modelo, `copyDays`, `timelineBars`, fuso `America/Manaus`) passam.
- [ ] A verificação (`format:check`, `lint`, `typecheck`, `depcruise`, `test`) passa.
