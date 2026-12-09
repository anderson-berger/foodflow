# Spec 009b — tarefas

Fonte da verdade: [`../009b-admin-visual.md`](../009b-admin-visual.md) (aprovada em 09/12/2026). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md).

Regra para quem executa: uma tarefa por sessão, um PR. Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate. Tela só fica pronta com captura a 1440 px e a 390 px, olhada.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

**Os arquivos das tarefas** vão na branch da tarefa anterior (decisão 98). O da primeira vai junto com a spec.

## Plano

| Ordem | Tarefa (ID) | Módulo | Entrega | Depende de | Modelo |
|---|---|---|---|---|---|
| 1 | [`admin/kit-entrega`](admin-kit-entrega.md) | admin | Tema da Aparência, tokens, kit `Ff*`, menu lateral novo e a Entrega piloto | — | Sonnet |
| 2 | `admin/inicio-v3` | admin | Início no estilo v3: destaque com a capa, esperando aceite, atalhos, estado da loja no menu | 1 | Sonnet |
| 3 | `admin/loja-v3` | admin | Dados, Horários, Pagamento, Aparência e Unidades com o kit | 1 | Sonnet |
| 4 | `admin/cardapio-v3` | admin | Sabores e produtos em lista com foto; disponibilidade | 1 | Sonnet |
| 5 | `admin/pedidos-v3` | admin | Painel de pedidos com o kit; "Pedido sem resposta" sai da Entrega e vem para cá | 1 | Sonnet |
| 6 | `admin/promocoes-v3` | admin | Cupons com o kit | 1 | Sonnet |

As tarefas 2 a 6 ganham arquivo depois que a 1 for revisada: o kit pode mudar no piloto.
