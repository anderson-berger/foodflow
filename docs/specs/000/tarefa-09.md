# T09 — Worker do outbox e disparo pela API

> Spec: seção 11 (inteira), 6.1 (esboço do `trigger.ts`), 6.4, 15 (O1–O6) · Depende de: T08 · **Revisão Opus: sim**

## Arquivos

```
apps/api/src/platform/outbox/trigger.ts         completa o arquivo da T04: middleware outboxTrigger, interface WorkerTrigger,
                                                LambdaWorkerTrigger, InProcessWorkerTrigger
apps/api/src/platform/outbox/handlers.ts        registro type → handler[]; handler de log para 'unit.status_changed'
apps/api/src/platform/outbox/worker-loop.ts     runWorker({ clock, handlers, deadlineMs }): processa até esvaziar ou 50 s
apps/api/src/platform/outbox/sweep.ts           varredura: runWorker + throttleRepo.cleanupExpired (janela vencida há mais de 1 dia)
apps/api/src/platform/outbox/outbox.repo.ts     global: claimNext (select … for update skip locked), markProcessed, markFailed
apps/api/src/worker.ts                          handler Lambda; o mesmo para invocação assíncrona e agendamento
apps/api/src/local.ts                           usa InProcessWorkerTrigger; varredura a cada 30 s
apps/api/src/app.ts                             registra outboxTrigger logo depois do requestId (7.5)
apps/api/src/platform/outbox/__tests__/*.test.ts
apps/api/src/platform/outbox/__tests__/worker.concurrency.test.ts   O3
```

## Detalhes que não podem variar

- Middleware: `await outboxPending.run(store, () => next())`, nunca `enterWith`. Depois do `next()`, se `store.pending`, chama `workerTrigger.trigger()` uma vez e **espera** a chamada voltar antes de responder. Erro no disparo → só log.
- `LambdaWorkerTrigger`: `@aws-sdk/client-lambda`, `InvocationType: 'Event'`, função em `WORKER_FUNCTION_NAME`. O cliente é criado uma vez por instância, fora do handler.
- `InProcessWorkerTrigger`: chama `runWorker` sem `await` e loga erro. Só para `local.ts`.
- Loop: um evento por transação, nos 6 passos de 11. O handler roda num `SAVEPOINT` com o `TenantTx` de `bindTenant`. Falha: `n = attempts + 1`, `next_attempt_at = agora + min(10 s × 2^(n−1), 1 h)`, `n = 8` → `dead`. `last_error` guarda a mensagem, truncada em 2 000 caracteres.
- `claimNext` é uma consulta global (o worker não sabe o tenant antes de travar). O `bindTenant` vem logo depois, na mesma transação.
- Nenhum `systemClock` importado fora de `worker.ts` e `local.ts` (6.3).

## Critérios de aceite

- O1–O6 passam. O O3 roda dois `runWorker` em paralelo, com pool maior, sobre 20 eventos, e confere que cada evento foi processado exatamente uma vez.
- O5 usa um `WorkerTrigger` falso que conta chamadas: requisição com evento → 1; sem evento → 0; com transação que falhou → 0; duas transações com evento na mesma requisição → 1.
- O handler de log registra `tenantId`, `type` e `aggregateId`, e nada do payload além disso.

## Fora do escopo

O `serverless.ts` (agendamento, `reservedConcurrency`, permissão IAM) é da T15b; aqui só o código.
