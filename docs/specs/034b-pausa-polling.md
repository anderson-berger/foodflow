# 034b — A loja para de consultar com a aba escondida

Status: concluída em 15/12/2026.

Branch `feat/034b-pausa-polling`, da `main` c0e2eca, num worktree no scratchpad (outras sessões usam o diretório principal). O plano é gravado em `docs/specs/034b-pausa-polling.md`.

## Contexto

A spec 034 pede menos chamadas à API antes de ir ao ar: cada chamada custa Lambda e banco. Hoje a loja relê os dados a cada 60 s (`RELOAD_MS` em `apps/loja/src/pages/StorePage.vue`). A página do pedido consulta a cada 15 s (`POLL_MS` em `packages/store-core/src/order/useOrderTracking.ts`). As duas seguem consultando mesmo com a aba escondida ou o celular bloqueado.

## Objetivo

Com a aba escondida, a loja e o acompanhamento não consultam nada. Quando a aba volta, eles consultam na hora e o intervalo recomeça. O painel do admin não muda, porque o alarme de pedido depende dele.

## Como funciona

Um composable novo no `store-core`, `useVisibleInterval(fn, ms)`, troca o `setInterval` direto e devolve `start()` e `stop()`.
- `start()`: liga o intervalo se a aba está visível e passa a ouvir o `visibilitychange` do `document`.
- Quando a aba fica escondida, o intervalo é limpo.
- Quando a aba volta, `fn` roda uma vez na hora e um intervalo novo começa do zero.
- `stop()`: limpa o intervalo e para de ouvir o evento. O composable também chama `stop()` no `onScopeDispose`.
- `start()` repetido não cria um segundo intervalo nem um segundo listener.

## Arquivos

- **Novo:** `packages/store-core/src/polling/useVisibleInterval.ts`, com a lógica acima. Comentário de uma linha citando a 034b.
- `packages/store-core/src/index.ts`: exporta `useVisibleInterval`.
- `packages/store-core/src/order/useOrderTracking.ts`:
  - troca `timer` e `setInterval` por `const poll = useVisibleInterval(() => void refresh(), POLL_MS)`;
  - `stop()` vira `poll.stop()`;
  - no `load()`, `poll.start()` com a mesma condição de hoje (pedido aberto na tela);
  - o `onScopeDispose(stop)` sai, porque o composable já faz isso.
  - O comportamento de hoje não muda: o pedido encerrado, o 404/400 e o erro inicial continuam parando as consultas.
- `apps/loja/src/pages/StorePage.vue`:
  - troca o `setInterval`/`clearInterval` por `const reload = useVisibleInterval(() => void storefront.reloadStore(), RELOAD_MS)`;
  - chama `reload.start()` no `onMounted`;
  - o composable é criado no `setup`, então o escopo do componente o encerra. O `onUnmounted` sai.
- **Novo teste:** `packages/store-core/test/useVisibleInterval.test.ts`, com fake timers e `Object.defineProperty(document, 'visibilityState', …)` mais o `dispatchEvent(new Event('visibilitychange'))`. Casos:
  1. visível: chama a cada `ms`;
  2. escondida: nenhuma chamada, mesmo depois de vários `ms`;
  3. ao voltar: uma chamada na hora, e a próxima só `ms` depois;
  4. `start()` com a aba escondida não chama nada até ela voltar;
  5. `stop()` e o fim do escopo param tudo, inclusive a volta da aba;
  6. `start()` duas vezes: um intervalo só.
- `packages/store-core/test/useOrderTracking.test.ts`: casos novos para a aba escondida (nenhuma consulta) e para a volta (consulta na hora). Os casos de hoje não mudam de asserção.
- **Testes que podem mudar:**
  - `packages/store-core/test/index.test.ts`, se ele contar os exports;
  - os `apps/loja/src/__tests__/StorePage*.test.ts` e o `CartPanel.test.ts` não devem mudar. Se um deles depender do `setInterval`, o executor para e relata.
- **Docs:**
  - `docs/domains/loja.md` (linhas 14, 42 e 48), `docs/domains/unidades.md:98` e `docs/domains/pedidos.md:63`: acrescentar "só com a aba visível; ao voltar, consulta na hora";
  - `docs/ROADMAP.md` ("Onde estamos", linha 30): a 034a com merge no PR #223 e a 034b concluída.

## Etapas

1. Worktree e branch (Opus): `git worktree add --no-track -b feat/034b-pausa-polling <worktree> origin/main`, depois `npm ci --ignore-scripts` e `npx quasar prepare` em `apps/loja` e `apps/admin`. Gravar este plano em `docs/specs/034b-pausa-polling.md`.
2. Sonnet, em primeiro plano: composable e teste, depois `useOrderTracking` e o teste dele, depois `StorePage`, e por fim a verificação completa.
3. Opus: revisão, docs dos domínios e ROADMAP, um commit `feat(loja): pausa a consulta com a aba escondida (034b)`, e o comando de push pronto.

## Critérios de aceite

- Com a aba escondida, nenhuma consulta sai, nem da loja nem do acompanhamento.
- Ao voltar, uma consulta sai na hora e o intervalo recomeça.
- Os testes do `store-core` cobrem os dois casos, no composable e no `useOrderTracking`.
- Pedido encerrado, 404 e fim do escopo continuam parando as consultas (os testes de hoje passam sem mudança).
- O admin não muda (`git diff --stat` sem `apps/admin`).
- `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` passa.

## Como testar (você, na tela)

1. `npm run dev`, abra a loja e o DevTools na aba **Network**.
2. Espere 60 s com a aba visível: aparece a chamada da loja.
3. Troque para outra aba por uns 2 min e volte: nada saiu enquanto você estava fora, e uma chamada sai assim que você volta.
4. Faça um pedido e abra o acompanhamento. Mesmo teste: a cada 15 s com a aba visível, nada com ela escondida, uma chamada na volta.
5. O painel do admin segue tocando o alarme com a aba escondida, como hoje.

## Decisões

- Respeita as decisões 214 a 218 e o escopo da spec 034. O admin fica de fora, como a spec diz.
- Nenhuma decisão nova: é a implementação direta da linha 034b da spec. A próxima livre na `main` é a 219; as branches abertas usam a 212 e a 213.
