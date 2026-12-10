# Spec 013 — tarefas

Fonte da verdade: [`../013-cardapio-unificado.md`](../013-cardapio-unificado.md). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md). Estudo: [`estudo.md`](estudo.md).

Regra para quem executa: uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções da spec que ela cita. Se precisar inventar estrutura, pare e pergunte. Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Com migration, rode também `npm run lint:sql`. Nas tarefas que pedem, rode `npm run e2e`.

**Os arquivos das tarefas (`<modulo>-<nome>.md`)** vão na branch da tarefa anterior (decisão 98). O da primeira, `cardapio/contratos-calculo`, vai no PR da spec.

**Convivência:** até a tarefa 9, o cardápio antigo e o novo existem juntos. A loja lê o antigo até a tarefa 7. Nenhuma tarefa antes da 9 apaga código, tabela ou rota do antigo.

## Plano

| Ordem | Tarefa (ID) | Módulo | Entrega | Depende de | Modelo | Revisão Opus | Critérios |
|---|---|---|---|---|---|---|---|
| 1 | [`cardapio/contratos-calculo`](cardapio-contratos-calculo.md) | cardápio | `contracts/src/menu.ts` (parte da loja), códigos de erro e o pacote `menu-pricing` com `quoteItem` e os casos traduzidos | — | Sonnet | ✔ | C1, 4.6 |
| 2 | [`cardapio/migration`](cardapio-migration.md) | cardápio | Migration `menu` (seção 5), RLS, guardrails, tipos do banco e `order_items.kind = 'item'` | 1 | Sonnet | ✔ | Seção 5 |
| 3 | `cardapio/api-admin` | cardápio | Contratos do admin, módulo `menu` (CRUD, ordem, ligações, foto, trava, preços completos, modelo de pizzaria) e `api-client` | 2 | Sonnet | ✔ | C3, C4, C7 (API), C8 (API) |
| 4 | `cardapio/api-publica` | cardápio, pedidos | Leitura e cotação públicas, `kind: 'item'` no `placeOrder` e no painel, seed novo | 2 | Sonnet | ✔ | C2, C5 (API), C9 (API) |
| 5 | `admin/cardapio-configuracao` | admin | Configuração: Categorias, Tamanhos, Faixas, Adicionais e Ingredientes | 3 | Sonnet | | Seção 8, C11 |
| 6 | `admin/cardapio-produtos` | admin | Lista por categoria, formulário do produto, cardápio vazio com o modelo e o menu lateral novo | 3, 5 | Sonnet | ✔ | C6 (admin), C7, C8, C11 |
| 7 | `loja/cardapio-unificado` | loja | Cardápio, página do produto, montador, combo, carrinho v2, checkout com `kind: 'item'` e os e2e | 4 | Sonnet | ✔ | C5, C6 (loja), C9, C11, C12 |
| 8 | `cardapio/disponibilidade` | cardápio, admin | Alvos novos do esgotado e a Disponibilidade hoje lendo o cardápio novo | 3, 7 | Sonnet | | Seção 7 |
| 9 | `cardapio/remover-antigos` | todos | Apaga os motores antigos: tabelas, módulos, pacotes, telas e rotas | 6, 7, 8 | Sonnet | ✔ | C10 |
| 10 | `cardapio/aceite` | — | Roteiro de ponta a ponta, `docs/domains/cardapio.md` no lugar de `catalogo.md` e `produtos.md`, capturas | todas | Sonnet | ✔ | C1 a C12 |

## Ordem e paralelismo

```
contratos-calculo ─ migration ─┬─ api-admin ─┬─ admin/configuracao ─ admin/produtos ─┐
                               │             └──────────────────────────┐             │
                               └─ api-publica ─ loja/cardapio-unificado ┴─ disponib. ─┴─ remover-antigos ─ aceite
```

- Depois da `cardapio/migration`, a `api-admin` e a `api-publica` correm juntas: uma faz o admin, a outra a loja e o pedido.
- A trilha do admin (5 → 6) corre junto com a da loja (7).
