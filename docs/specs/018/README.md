# 018 — Controles do Quasar direto no admin · tarefas

Spec: [`018-controles-quasar.md`](../018-controles-quasar.md). Branch única: `feat/018-controles-quasar`, com um PR só no fim (decisão 187).

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus |
|---|---|---|---|---|---|
| 1 | [`admin/botoes-quasar`](admin-botoes-quasar.md) | admin | — | Sonnet | ✔ |
| 2 | [`admin/campos-quasar`](admin-campos-quasar.md) | admin, e2e | 1 | Sonnet | ✔ |
| 3 | [`admin/chaves-quasar`](admin-chaves-quasar.md) | admin | 2 | Sonnet | |

- **1, botões:** o CSS das variantes no `app.css`, a troca dos 127 `FfButton` e a remoção do `FfButton.vue` e dos testes dele. É a maior e a que mais muda o visual; as capturas de antes são tiradas antes dela.
- **2, campos:** a troca dos 68 `FfField`, os 28 controles que passam pelo slot e a altura no `app.css`. Os testes por rótulo e o e2e são conferidos aqui.
- **3, chaves:** a troca dos 8 `FfSwitchRow` por `q-item` e as capturas finais (critério 7).
