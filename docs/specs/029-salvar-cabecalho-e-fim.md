# 029 — Salvar no cabeçalho e no fim da tela

Status: plano aprovado em 13/12/2026. Decisão nova: 208. Branch `feat/029-salvar-cabecalho`.

## Contexto

Em /loja/entrega (e nas outras telas com `FfSaveBar`) a barra de salvar fica presa no rodapé (decisão 194) e cobre o conteúdo; o usuário achou ruim. A regra nova: **toda tela com salvar tem dois botões "Salvar"**: um à direita do título da página e um no fim do conteúdo, sem barra flutuante.

## Objetivo

Trocar a barra presa no rodapé por dois pontos de salvar: o botão no cabeçalho (à direita do título) e a barra no fim do formulário, que rola junto com a página.

## Como funciona

- O `FfSaveBar` continua o único componente que as telas usam; ele passa a desenhar as duas coisas.
- No fim: a mesma barra de hoje (texto, "Descartar", ação extra, "Salvar"), mas sem `position: sticky` e sem a sombra de flutuante (fica como um cartão no fim).
- No cabeçalho: só o botão "Salvar" (mesmo rótulo, mesmo `loading`, mesmo desabilitado sem mudança, mesmo `@save`), levado com `<Teleport defer>` para um alvo no cabeçalho.
- O alvo: `PageShell` e o modal `NewProductDialog` geram um id com `useId()` e o passam por `provide`; `PageHeader` (e o cabeçalho do modal) desenha `<div :id>` nas ações, à esquerda das ações que já existem (ex.: seletor de unidade). O `FfSaveBar` faz `inject`; sem alvo, não desenha o botão de cima (nada quebra).
- `id` por instância evita dois alvos com o mesmo id quando o modal abre sobre a lista.

## Arquivos

- `apps/admin/src/components/ui/FfSaveBar.vue` — tira sticky/sombra flutuante; adiciona o `Teleport` do botão de cima; comentário cita a decisão 208.
- `apps/admin/src/components/save-target.ts` (novo) — a chave de `provide/inject` e um helper `provideSaveTarget()` que devolve o id.
- `apps/admin/src/components/PageShell.vue` — chama `provideSaveTarget()`.
- `apps/admin/src/components/PageHeader.vue` — injeta o id e desenha o alvo; a área de ações aparece também quando há alvo.
- `apps/admin/src/modules/menu/components/NewProductDialog.vue` — `provideSaveTarget()` e o alvo no `npd__head`, antes do fechar.
- Telas que usam o `FfSaveBar` (`ShiftsTab`, `DeliveryTab`, `PaymentTab`, `UnitDataForm`, `ProductForm`): só conferir; não devem precisar de mudança. Se alguma não estiver dentro de `PageShell`, ajustar a página dela.
- `apps/admin/src/__tests__/ff-kit.test.ts` — testes do `FfSaveBar` atualizados.
- Docs: `docs/specs/029-salvar-cabecalho-e-fim.md` (este plano), `docs/decisoes.md` (208; a 194 vira "Substituída pela 208"), `docs/ROADMAP.md` (uma linha da 029 no Marco 2), `docs/domains/` onde o `FfSaveBar` é descrito (grep).

## Etapas

1. Worktree a partir da `main` atualizada, branch `feat/029-salvar-cabecalho` com `--no-track`.
2. Gravar o plano em `docs/specs/029-salvar-cabecalho-e-fim.md`.
3. Sonnet implementa (save-target → PageShell/PageHeader → FfSaveBar → modal → testes → docs).
4. Verificação completa; Opus revisa e faz um commit.

## Critérios de aceite

1. Em Horários, Entrega, Pagamento, Dados da loja e Editar produto há "Salvar" à direita do título e no fim do conteúdo.
2. No modal "Novo produto" há "Criar produto" no cabeçalho do modal e no fim.
3. Os dois botões têm o mesmo estado: desabilitado sem mudança, carregando ao salvar, e um clique em qualquer um salva uma vez.
4. A barra do fim não fica mais presa no rodapé: rola com a página.
5. Em Horários, o "Pausar/Retomar" e, com várias unidades, o seletor continuam no cabeçalho, ao lado do Salvar.
6. Sem `PageShell`/modal em volta, o `FfSaveBar` mostra só a barra de baixo, sem erro.
7. Usuário sem permissão de gerenciar não vê nenhum dos dois (as telas já usam `v-if="canManage"` no `FfSaveBar`).

## Como testar

1. Abra /loja/entrega: "Salvar alterações" desabilitado à direita do título e no fim. Mude a taxa: os dois habilitam. Salve pelo de cima: os dois voltam a desabilitar.
2. Role a tela: nada fica preso no rodapé.
3. /loja/horarios com a loja aberta: Pausar e Salvar lado a lado no cabeçalho.
4. Abra "Novo produto" pela lista: "Criar produto" no topo do modal e no fim.
5. No celular (≤ 599 px): o botão de cima ocupa a largura das ações, sem quebrar o título.

## Decisões

- Nova **208**: a barra de salvar deixa de ficar presa no rodapé; toda tela com salvar tem "Salvar" à direita do título e a barra no fim do conteúdo. Substitui a 194. Motivo: a barra presa cobria o conteúdo. (208: a 207 está reservada pela spec 028, em outra sessão.)
- Respeita a 189 (salvar desabilitado em cinza), a 193 (`q-btn` direto) e a 202 (Horários segue a regra da barra).
