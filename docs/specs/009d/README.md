# Spec 009d — tarefas

Fonte da verdade: [`../009d-admin-moldura.md`](../009d-admin-moldura.md) (aprovada em 11/12/2026, decisão 187). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md).

Regra para quem executa: uma tarefa por sessão, um PR. Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate. A tela só fica pronta com captura a 1440 e a 390 px, olhada.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

## Plano

| Ordem | Tarefa (ID) | Módulo | Entrega | Depende de | Modelo |
|---|---|---|---|---|---|
| 1 | [`admin/menu-e-cabecalho`](admin-menu-e-cabecalho.md) | admin | Menu em seções planas, cabeçalho com onde estou, estado da loja e perfil; sai o `eyebrow`; Cupons vira Promoções | — | Sonnet |

As próximas (regras visuais do conteúdo e a tela "Iniciar turno") serão escritas depois do merge da 1.
