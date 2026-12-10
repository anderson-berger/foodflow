# Spec 009c — tarefas

Fonte da verdade: [`../009c-admin-layout.md`](../009c-admin-layout.md) (aprovada em 10/12/2026, decisão 158). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md).

Regra para quem executa: uma tarefa por sessão, um PR. Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate. A tela só fica pronta com captura a 1440 e a 390 px, olhada.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

## Plano

| Ordem | Tarefa (ID) | Módulo | Entrega | Depende de | Modelo |
|---|---|---|---|---|---|
| 1 | [`admin/layout-base`](admin-layout-base.md) | admin | Coluna à esquerda com 1280 px, borda única no Cardápio, `FfTabs` com três variantes, recuo do submenu | — | Sonnet |
| 2 | [`admin/cardapio-tabela`](admin-cardapio-tabela.md) | admin | `FfTable`; Tamanhos e Sabores em tabela; botões de criar no cabeçalho do cartão; contador em toda aba que é lista | 1 | Sonnet |
| 3 | [`admin/cardapio-submenu`](admin-cardapio-submenu.md) | admin | Pizzas, Produtos e Disponibilidade hoje como filhos de Cardápio no menu; sai a moldura (decisão 160) | 2 | Sonnet |

As duas tarefas foram escritas juntas, contra a `main` em `54b7e86`. A 2 usa o `FfTabs` e o `PageShell` da 1, então só começa depois do merge dela.

A tarefa 3 veio depois (decisão 160), escrita contra a `fix/admin-cardapio-mobile`, que muda o `FfTabs` e o `FlavorsTab`.
