# `admin/loja-v3` — Dados, Horários, Pagamento, Aparência e Unidades com o kit

> Spec [009b](../009b-admin-visual.md): seções Como funciona, Tema e Kit; critérios 3, 5 e 6; decisão 145 · Depende de: `admin/kit-entrega` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-loja-v3` · Commit: `feat(admin): telas da loja com o kit v3 (admin/loja-v3)`
> Escrita contra a `main` em `25b499c`.

## Objetivo

As telas do grupo Loja, menos a Entrega (já feita), seguem o padrão da Entrega piloto: cartões `FfCard`, um assunto por cartão, campos `FfField` e um Salvar só na `FfSaveBar`. Sair com mudança não salva pede confirmação.

Referência visual: a maquete (link na spec), quadro `Horarios` (página "v1"; o desenho vale, o estilo é o da página "Design system (v3)") e a própria Entrega já pronta. Use a maquete como desenho, não copie o HTML dela.

## Arquivos

```
apps/admin/src/components/ui/FfSaveBar.vue          + prop saveLabel (padrão "Salvar alterações")
apps/admin/src/composables/useLeaveGuard.ts         novo: o "Sair sem salvar?" da Entrega, tirado para reuso
apps/admin/src/modules/units/tabs/DeliveryTab.vue   passa a usar o useLeaveGuard (sem mudar o que faz)
apps/admin/src/modules/units/components/StoreScreen.vue        moldura das telas de operação com o kit
apps/admin/src/modules/units/components/UnitDataForm.vue       Dados com o kit
apps/admin/src/modules/units/pages/StoreDataPage.vue
apps/admin/src/modules/units/pages/UnitFormPage.vue
apps/admin/src/modules/units/pages/UnitsListPage.vue           lista com o kit
apps/admin/src/modules/units/tabs/ShiftsTab.vue                Horários com o kit
apps/admin/src/modules/units/tabs/PaymentTab.vue               Pagamento com o kit
apps/admin/src/modules/units/shifts-form.ts                    + o que precisar para o "sujo" e o Descartar
apps/admin/src/modules/appearance/pages/AppearancePage.vue     Aparência com o kit
apps/admin/src/__tests__/leave-guard.test.ts                   novo, se a regra tiver lógica além do diálogo
apps/admin/src/__tests__/shifts-form.test.ts                   novo ou ampliado
```

Se o `depcruise` reclamar do lugar de algum arquivo, ajuste e diga no relatório. Não crie regra nova.

## Passos

### 1. Peças comuns

- `FfSaveBar` ganha `saveLabel`. O padrão continua "Salvar alterações": a Entrega não muda.
- `useLeaveGuard(dirty: Ref<boolean>)`: o `onBeforeRouteLeave` com o diálogo "Sair sem salvar?" que hoje está na `DeliveryTab`. Leve-o para cá e faça a Entrega usá-lo, com o mesmo texto e o mesmo comportamento.
- O seletor de unidade das telas de operação (`StoreScreen`) vira um `FfField` com `q-select`. O rótulo continua "Unidade": o `smoke.spec.ts` procura por ele.

### 2. Dados

- Um `FfCard` por assunto, na ordem que o formulário já tem (identificação; endereço; contato, se houver). Sem campo novo.
- **Editar** unidade: `FfSaveBar` com "Salvar alterações", Descartar e `useLeaveGuard`.
- **Nova unidade** (`UnitFormPage` sem id): continua com o botão "Salvar" no fim do último cartão (`FfButton` `primary`), sem a barra. Criar não é "alteração não salva".
- Os rótulos de hoje ficam (o `smoke.spec.ts` procura "Nome" e o botão "Salvar").

### 3. Horários

Como o quadro `Horarios`: um cartão "Horários" com a ajuda ("Quando a loja recebe pedidos…"); cada dia é uma linha com o nome, a chave "Abre neste dia" (`FfSwitchRow` ou a chave sozinha) e os turnos (abre / até / fecha), com "+ turno" e remover. Dia sem turno mostra "Fechado".

- Mantenha o que a tela faz hoje: os limites de turnos, o "Copiar para todos os dias", a regra da meia-noite e as mensagens de erro de `shifts-form.ts`.
- Ligar "Abre neste dia" num dia sem turno cria um turno vazio para preencher; desligar remove os turnos do dia (com Descartar para voltar).
- Salvar na `FfSaveBar` com `saveLabel="Salvar semana"`; a mensagem de sucesso continua "Semana salva.".
- O `smoke.spec.ts` usa: `group` com nome do dia ("domingo"), botão "+ turno", rótulos "Abre, turno 1" e "Fecha, turno 1", botão "Copiar para todos os dias", botão "Salvar semana" e o texto "Semana salva.". **Nada disso muda.**
- No celular, os turnos de um dia ficam um embaixo do outro; nada de rolagem lateral.

### 4. Pagamento

Um cartão por forma (dinheiro e troco; cartão na entrega; Pix com a chave e a prévia), na ordem de hoje. Cada forma ligada por `FfSwitchRow`. A prévia do Pix continua como ação imediata (botão `secondary`). Salvar na `FfSaveBar` com o `saveSettings` de hoje, Descartar volta ao gravado e `useLeaveGuard`.

### 5. Aparência

- Cada envio de imagem (Logo, Capa, …) vira um `FfCard` com o título igual ao de hoje (h2). O envio continua imediato, com o botão "Salvar" da imagem dentro do cartão: o `aparencia.spec.ts` procura `section` com o heading "Logo", o `input[type=file]`, a imagem "Prévia: Logo", o botão "Salvar" e depois a imagem "Logo". O `FfCard` já é um `section`.
- **Tema**: `FfCard` "Tema" com a cor e a fonte. Cor e fonte em `FfField` com `q-select` e as opções com a amostra, como hoje. O rótulo "Cor" e as opções por nome ficam (o e2e usa). O botão "Salvar tema" continua no cartão (não use a barra aqui: a tela tem vários salvamentos independentes e a barra confundiria). Depois de salvar, o `themeStore.apply` como hoje.
- Uma prévia pequena da cor escolhida (botão de exemplo e o fundo tingido) ao lado dos campos, se couber sem esforço. Se não couber, pule e diga.

### 6. Unidades

- `PageHeader` "Unidades" com "Nova unidade" (link, `FfButton` `primary`) nas ações. O `smoke.spec.ts` procura o heading "Unidades" e o link "Nova unidade".
- A lista num `FfCard` `flush`: cada unidade é uma linha com o nome, o endereço curto e um `FfTag` do estado (aberta, pausada, fechada), e leva à edição. No celular, linha de toque inteira.
- Vazio: o `EmptyState` de hoje.

## Testes

- `shifts-form.test.ts`: sujo e não sujo (mudar e voltar ao gravado); ligar dia cria um turno vazio; desligar dia limpa os turnos; os testes que já existirem continuam.
- Se o `useLeaveGuard` tiver regra própria (por exemplo, não pedir confirmação ao salvar e navegar), teste essa regra. Só o diálogo, sem regra, não precisa de teste.

## Testes que mudam

- `e2e/tests/smoke.spec.ts` e `e2e/tests/aparencia.spec.ts` passam por estas telas e **não mudam**: os textos que eles usam estão listados acima.
- `delivery-form.test.ts`, `unit-operation.test.ts`, `units.test.ts`, `appearance.test.ts`: nenhuma asserção muda.
- Qualquer teste que precise mudar de **asserção**: pare e relate.

## Capturas (obrigatório)

Como na `admin/kit-entrega` (portas livres; ocupadas, **não mate o processo**, pule e diga; login `dono@forno-alto.test`; script Playwright no scratchpad). A 1440 px e a 390 px:

1. Dados, com uma mudança (a barra aparecendo).
2. Nova unidade.
3. Horários, com um dia fechado, um dia de um turno e um de dois turnos, e uma mudança para a barra aparecer.
4. Pagamento, com o Pix ligado.
5. Aparência, rolada para mostrar o Tema.
6. Unidades, com as duas unidades do seed.
7. O diálogo "Sair sem salvar?" numa delas.

Desfaça tudo o que você mudou no banco para capturar. Olhe as imagens, corrija o que estiver quebrado e liste os caminhos absolutos no relatório. Pare os servidores que você subiu.

## Antes do commit

- `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` na raiz.
- `npm run e2e` (Postgres do devcontainer): o `smoke` e o `aparencia` passam por estas telas.
- `git status --short --ignored`: nada que o teste precise pode ficar fora do commit.
- Não faça push.

## Critérios desta tarefa

Critérios 3, 5 e 6 da spec, para estas cinco telas. Cada tela cabe a 390 px sem rolagem lateral. A Entrega continua igual.
