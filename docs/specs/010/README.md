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
| 2 | [`plataforma/restaurantes-api`](plataforma-restaurantes-api.md) | plataforma | Contratos, slugs reservados, criar (atômico, com a geração do convite: I1 a I3), listar, detalhe, editar, suspender e reativar; `ADMIN_URL`; `tenant:create` e `dev:seed` usam o serviço (P4 a P6, P9 na API, P13) | 1 | Sonnet, revisão Opus |
| 3 | [`auth/convite`](auth-convite.md) | auth, admin | Gerar outro link (`POST /platform/tenants/:id/invite`, I4), rotas `check` e `accept` (I5, I6), tela "definir senha" (P7, P8). A geração (I1 a I3) e o login sem senha já vêm da 1 e da 2 | 2 | Sonnet, revisão Opus |
| 4 | [`plataforma/app`](plataforma-app.md) | plataforma | `apps/platform`: login, lista, cadastro com link, detalhe com suspender, editar e gerar link | 2, 3 | Sonnet |
| 5 | [`plataforma/suporte`](plataforma-suporte.md) | plataforma, admin | Papel `support`, entrar e sair, faixa no admin, aviso de conta suspensa (P10, P11) | 4 | Sonnet, revisão Opus |
| 6 | [`plataforma/situacao`](plataforma-situacao.md) | plataforma, pedidos | Marca `auto_cancelled` no cancelamento automático, situação na lista e no detalhe (P12) | 4 | Sonnet |
| 7 | [`plataforma/aceite`](plataforma-aceite.md) | plataforma | Revogar desliga o suporte (A6, decisão 159), roteiro de implantação, e2e e capturas (P3, P14, P15) | todas | Sonnet, revisão Opus |

A migration vai inteira na 1 para que a 2 a 6 não disputem arquivo de migration. A 3 pode correr em paralelo com o começo da 4. A 5 e a 6 correm em paralelo depois da 4, mas mexem nos mesmos arquivos (contrato, `platform-admin`, detalhe da plataforma): em paralelo, a branch da 6 é criada em cima da 5 e o merge vai em ordem.
