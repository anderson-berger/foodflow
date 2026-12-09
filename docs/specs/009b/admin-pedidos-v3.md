# `admin/pedidos-v3` — Painel de pedidos com o kit; "Pedido sem resposta" vem para cá

> Spec [009b](../009b-admin-visual.md): seções Como funciona, Kit e Entrega (item 5); critérios 3, 5 e 6; decisão 145 · Depende de: `admin/kit-entrega` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-pedidos-v3` · Commit: `feat(admin): painel de pedidos com o kit v3 (admin/pedidos-v3)`
> Escrita contra a `main` em `25b499c`.

## Objetivo

1. O painel de pedidos (colunas no desktop, abas no celular), o cartão do pedido e os diálogos (detalhe e motivo) com o kit.
2. "Cancelar pedido sem resposta" sai da Entrega e vem para Pedidos, como a spec manda.

Nenhuma regra do painel muda: colunas, consulta periódica, alarme, ações e textos dos `.ts` de `modules/orders/` ficam como estão.

Referência visual: a página "Design system (v3)" da maquete (link na spec). Não há quadro de Pedidos na maquete: siga o padrão da Entrega e do design system.

## Arquivos

```
apps/admin/src/modules/orders/pages/OrdersPage.vue               painel com o kit; botão "Pedido sem resposta"
apps/admin/src/modules/orders/components/OrderCard.vue           cartão no estilo v3
apps/admin/src/modules/orders/components/OrderDetailDialog.vue   diálogo com o kit
apps/admin/src/modules/orders/components/ReasonDialog.vue        diálogo com o kit
apps/admin/src/modules/orders/components/AutoCancelDialog.vue    novo: o tempo do "sem resposta"
apps/admin/src/modules/orders/auto-cancel.ts                     novo: texto do botão a partir dos minutos (função pura)
apps/admin/src/modules/units/tabs/DeliveryTab.vue                sai o cartão "Pedido sem resposta"
apps/admin/src/__tests__/auto-cancel.test.ts                     novo
```

Se o `depcruise` reclamar do lugar de algum arquivo, ajuste e diga no relatório. Não crie regra nova.

## Passos

### 1. Painel

- Avisos de hoje ("Sem som…", notificações bloqueadas, sem conexão, erro) com `FfNotice`: "Sem som" e notificações em `attention`, sem conexão e erro em `error`. "Iniciar turno" vira `FfButton` no slot do aviso.
- Seletor de unidade no cabeçalho com `FfField` + `q-select`, rótulo "Unidade" (o mesmo de hoje).
- Desktop (`gt.sm`): as três colunas abertas lado a lado, cada uma um painel com fundo `--ff-surface`, raio 22 px, título com o contador ("Novos (2)"); "Encerrados" embaixo, recolhido como hoje. A coluna "Novos" com pedido ganha o título na cor de atenção.
- Celular: as abas com o `FfTabs` se a `admin/pizzas-v3` já estiver na `main`; se não, `q-tabs` com o estilo das pílulas por CSS. Diga no relatório qual usou.
- Vazio por coluna: "Nenhum pedido." em texto 3, como hoje.

### 2. Cartão do pedido

`OrderCard` com o visual do kit: fundo branco, raio 18 px, sombra leve; número em `--ff-font-display`; cliente; tipo (entrega ou retirada) e a hora num `FfTag` `neutral`; total à direita; o tempo até o cancelamento automático (o que o `cardView` já dá) num `FfTag` `attention`. Toque no cartão abre o detalhe, como hoje. Nada de cor fixa: estados pelas variáveis.

### 3. Diálogos

`OrderDetailDialog` e `ReasonDialog` com o kit: título h2, seções com subtítulo, `FfButton` nas ações (aceitar e avançar `primary`; recusar e cancelar `danger`; fechar `secondary`), `FfField` no motivo. No celular, o detalhe ocupa a tela (`maximized` abaixo de 600 px) com as ações presas embaixo. As ações e as confirmações de hoje não mudam.

### 4. "Pedido sem resposta" em Pedidos

- Quem tem `units.update` vê, no cabeçalho do painel, um botão `secondary` compacto com o ícone de relógio e o texto de `auto-cancel.ts`: "Sem resposta: nunca cancela" ou "Sem resposta: cancela em N min" (use os rótulos do `AUTO_CANCEL_OPTIONS` para não ter dois textos).
- O botão abre o `AutoCancelDialog`: título "Pedido sem resposta", ajuda "Pedido que ficar em Novos esse tempo é cancelado sozinho." e o `q-select` com o `AUTO_CANCEL_OPTIONS`, rótulo "Cancelar pedido sem resposta". Salvar usa o `useUnitOperation(unitId)` da unidade do painel: carrega, troca só o `autoCancelMinutes` no formulário e chama o `saveSettings` de hoje (versão e conflito como ele já trata). Sucesso fecha o diálogo; erro fica no diálogo com `FfNotice` `error`.
- Trocar de unidade no painel troca a unidade do botão.
- Na Entrega, o cartão "Pedido sem resposta" sai. O campo continua no formulário de configurações (`settings-form.ts`), só não aparece mais na Entrega: salvar a Entrega manda o valor gravado de volta, sem mudar. Confira isso no `delivery-form.test.ts` (já deve passar sem mudança).

## Testes

- `auto-cancel.test.ts`: texto do botão com `null` e com cada valor do `AUTO_CANCEL_OPTIONS`.
- Se o salvar do diálogo tiver regra além de chamar o `saveSettings` (por exemplo, montar o formulário com só um campo trocado), tire para uma função pura e teste.

## Testes que mudam

- `order-board.test.ts`, `order-actions.test.ts`, `order-alarm.test.ts`, `order-board-polling.test.ts`, `order-items.test.ts`, `order-totals.test.ts`, `delivery-form.test.ts`, `unit-operation.test.ts`: nenhuma asserção muda.
- Nenhum e2e passa pelo painel de pedidos do admin hoje (`grep` feito em `e2e/tests`).
- Qualquer teste que precise mudar de **asserção**: pare e relate.

## Capturas (obrigatório)

Como na `admin/kit-entrega` (portas livres; ocupadas, **não mate o processo**, pule e diga; login `dono@forno-alto.test`; script Playwright no scratchpad). Crie pedidos pela loja para ter ao menos um em Novos e um em Em preparo. A 1440 px e a 390 px:

1. O painel com os pedidos (no celular, a aba Novos).
2. O detalhe de um pedido novo.
3. O diálogo de motivo (recusar).
4. O diálogo "Pedido sem resposta".
5. A Entrega sem o cartão "Pedido sem resposta".

Olhe as imagens, corrija o que estiver quebrado e liste os caminhos absolutos no relatório. Pare os servidores que você subiu. Desfaça o que mudou no banco.

## Antes do commit

- `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` na raiz.
- `git status --short --ignored`: nada que o teste precise pode ficar fora do commit.
- Não faça push.

## Critérios desta tarefa

Critérios 3, 5 e 6 da spec, para Pedidos. O tempo do "sem resposta" muda por Pedidos e vale para o cancelamento automático (confira com um pedido real, se o seed permitir, ou diga que não conferiu). A Entrega tem quatro cartões.
