# Spec 009d — tarefas

Fonte da verdade: [`../009d-admin-moldura.md`](../009d-admin-moldura.md) (aprovada em 11/12/2026, decisão 188). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md).

Regra para quem executa: uma tarefa por sessão, um PR. Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate. A tela só fica pronta com captura a 1440 e a 390 px, olhada.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

## Plano

| Ordem | Tarefa (ID) | Módulo | Entrega | Depende de | Modelo |
|---|---|---|---|---|---|
| 1 | [`admin/menu-e-cabecalho`](admin-menu-e-cabecalho.md) | admin | Menu em seções planas, cabeçalho com onde estou, estado da loja e perfil; sai o `eyebrow`; Cupons vira Promoções | — | Sonnet |

| 2 | [`admin/regras-visuais`](admin-regras-visuais.md) | admin | Verde só na ação principal, cartões com borda, uma largura só, telas de configuração com o título à esquerda, Produtos no celular em lista (decisão 189) | 1 | Sonnet |

A próxima (a tela "Iniciar turno") será escrita depois do merge da 2.
