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
| 2 | [`admin/inicio-v3`](admin-inicio-v3.md) | admin | Início no estilo v3: destaque com a capa, esperando aceite, atalhos; estado da loja e perfil no menu | 1 | Sonnet |
| 3 | [`admin/loja-v3`](admin-loja-v3.md) | admin | Dados, Horários, Pagamento, Aparência e Unidades com o kit; `useLeaveGuard` e `saveLabel` na barra | 1 | Sonnet |
| 4 | [`admin/pizzas-v3`](admin-pizzas-v3.md) | admin | Moldura do Cardápio, `FfTabs` e `FfListRow`; as cinco abas de Pizzas, sabores com foto | 1 | Sonnet |
| 5 | [`admin/produtos-v3`](admin-produtos-v3.md) | admin | Produtos (lista com foto e diálogo) e Disponibilidade hoje com o kit | 4 | Sonnet |
| 6 | [`admin/pedidos-v3`](admin-pedidos-v3.md) | admin | Painel de pedidos com o kit; "Pedido sem resposta" sai da Entrega e vem para cá | 1 | Sonnet |
| 7 | [`admin/promocoes-v3`](admin-promocoes-v3.md) | admin | Cupons com o kit; lista de toque no celular | 4 | Sonnet |

Os arquivos das tarefas 2 a 7 foram escritos juntos, depois do merge da 1 (PR #136), contra a `main` em `25b499c`. O Cardápio virou duas tarefas (Pizzas e Produtos): cada parte tem perto de mil linhas de tela.

Ordem sugerida: 2, 3, 4 e 6 dependem só da 1 e podem andar em paralelo (cada uma mexe em arquivos próprios). A 5 e a 7 usam o `FfTabs` e o `FfListRow` da 4: só começam depois do merge dela.
