# Spec 010 — tarefas

Fonte da verdade: [`../010-admin-plataforma.md`](../010-admin-plataforma.md). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md).

Regra para quem executa: uma tarefa por sessão, um PR. Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate. Tela só fica pronta com captura a 1440 px e a 390 px, olhada.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Com migration, também `npm run lint:sql`.

**Os arquivos das tarefas** vão na branch da tarefa anterior (decisão 98). O da primeira vai junto com a spec.

## Plano

| Ordem | Tarefa (ID) | Módulo | Entrega | Depende de | Modelo |
|---|---|---|---|---|---|
| 1 | [`plataforma/acesso`](plataforma-acesso.md) | plataforma | Migration inteira da 010 (seção 5), CLI `platform:operator-add` e `-revoke`, login da origem `platform`, `platformContext`, auditoria, testes de isolamento (P1 a P3) | — | Sonnet, revisão Opus |
| 2 | `plataforma/restaurantes-api` | plataforma | Contratos, slugs reservados, criar (atômico), listar, detalhe, editar, suspender e reativar; `tenant:create` usa o serviço (P4 a P6, P9 na API, P13) | 1 | Sonnet, revisão Opus |
| 3 | `auth/convite` | auth, admin | Convite (I1 a I6), rotas `check` e `accept`, login sem senha, tela "definir senha" (P7, P8) | 2 | Sonnet, revisão Opus |
| 4 | `plataforma/app` | plataforma | `apps/platform`: login, lista, cadastro com link, detalhe com suspender, editar e gerar link | 2, 3 | Sonnet |
| 5 | `plataforma/suporte` | plataforma, admin | Papel `support`, entrar e sair, faixa no admin, aviso de conta suspensa (P10, P11) | 4 | Sonnet, revisão Opus |
| 6 | `plataforma/situacao` | plataforma, pedidos | Marca `auto_cancelled` no cancelamento automático, situação na lista e no detalhe (P12) | 4 | Sonnet |
| 7 | `plataforma/aceite` | — | Roteiro de ponta a ponta e e2e (P14, P15) | todas | Sonnet |

A migration vai inteira na 1 para que a 2 a 6 não disputem arquivo de migration. A 3 pode correr em paralelo com o começo da 4. A 5 e a 6 correm em paralelo depois da 4.
