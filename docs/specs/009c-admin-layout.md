# 009c — Layout do admin e Cardápio em tabela

Status: aprovada em 10/12/2026 (decisão 158). Tarefas em [`009c/README.md`](009c/README.md).

## Por que

Uma análise da tela do Cardápio (aba Tamanhos, a 1920 px) achou sete problemas. Seis se confirmaram no código:

1. O conteúdo fica centralizado em 1120 px e sobram faixas vazias dos lados (`PageShell`).
2. O título "Cardápio" e as abas começam 40 px à direita das sub-abas e do cartão. A moldura do `CatalogPage` põe o padding dentro da largura máxima, e o `PageShell` da aba põe fora.
3. O menu lateral, as abas, as sub-abas e o filtro de Sabores usam a mesma pílula com fundo suave (`FfTabs`).
4. "Novo tamanho" ocupa uma linha sozinho. O mesmo acontece em Bordas e adicionais, Categorias, Adicionais e Produtos.
5. Tamanhos e Sabores são listas altas, e os números (cm, fatias, sabores) ficam num subtítulo cinza.
6. Os filhos de "Loja" no menu começam à esquerda do texto do pai (`content-inset-level="0.5"`).

O sétimo, os contadores das abas, era intencional, mas fica uniforme: toda aba que é lista tem contador.

"Faixas e preços" já é a matriz faixa × tamanho e não muda.

## Como funciona

As regras da decisão 158 valem para todas as telas do admin:

- **Coluna:** o conteúdo fica alinhado à esquerda, com padding de 32 px (16 px abaixo de 600 px) e sem largura máxima: ocupa o que sobra do menu (decisão 161; antes, 1280 px). As telas `narrow` (formulários) ficam em 800 px, também à esquerda. O título, as abas, as sub-abas e os cartões começam no mesmo x.
- **Ação principal:** fica no cabeçalho da tela (`PageHeader`, slot `actions`) ou do cartão (`FfCard`, slot `actions`), na linha do título. Na mesma linha de um filtro, também vale. Nunca fica sozinha.
- **Navegação, um estilo por nível:**

  | Nível | Onde | Estilo |
  |---|---|---|
  | 1 | Menu lateral | Fundo suave no item ativo (como hoje) |
  | 2 | Abas da tela (Pizzas · Produtos · Disponibilidade hoje; colunas do painel de pedidos no celular) | Texto com sublinhado de 2 px na cor principal |
  | 3 | Sub-abas (Tamanhos, Faixas…; Produtos, Categorias…) | Controle segmentado pequeno: trilho neutro, a ativa num botão branco |
  | Filtro | Categoria em Sabores | Pílula (o estilo de hoje) |

- **Menu lateral:** o texto dos filhos de um grupo começa alinhado com o texto do pai, depois do ícone.
- **Registros com os mesmos atributos:** ficam numa tabela, com linhas de ~48 px, o nome na primeira coluna, os números alinhados à direita e o status num toggle sem rótulo visível (a coluna se chama "Ativo"). A edição continua no lápis e no clique da linha. No celular, cada linha vira um cartão com o nome em cima e os atributos rotulados embaixo, sem rolagem lateral.
- **Contador:** aparece em toda aba que é lista. Aba que não é lista (Regras, Disponibilidade hoje) fica sem.

## Cardápio no menu (decisão 160)

Pizzas, Produtos e Disponibilidade hoje são filhos de Cardápio no menu lateral, como os de Loja. A moldura com o título e as abas sai, e cada tela tem o próprio `PageHeader` com `eyebrow="Cardápio"`. As rotas não mudam. As sub-abas (Tamanhos…; Categorias…) continuam como controle segmentado. O sublinhado fica para as abas da tela que ainda existem (o painel de pedidos no celular).

## Fora do escopo

- Nenhuma mudança na API, no banco ou nos contratos.
- Arrastar para ordenar. A ordem continua no campo "Ordem" do formulário.
- Menu ⋯ com Duplicar e Excluir.
- A matriz de "Faixas e preços", a lista de Produtos e os grupos de Bordas e adicionais continuam no formato de hoje. Só o botão de criar muda de lugar.
- A loja (`apps/loja`) não muda.

## Critérios de aceite

1. A 1440 e a 1920 px, em toda tela do menu, o conteúdo começa a 32 px do menu lateral e vai até 32 px da borda direita (decisão 161).
2. No Cardápio, o título, as abas, as sub-abas e o cartão começam no mesmo x (medido na captura).
3. Nenhum nível de navegação usa o estilo de outro (tabela acima).
4. Nenhum botão de criar fica sozinho numa linha.
5. Os filhos de "Loja" começam alinhados com o texto de "Loja" ou à direita dele.
6. Tamanhos e Sabores são tabelas a 1440 px e cartões a 390 px, sem rolagem lateral da página.
7. Capturas a 1440 e a 390 px de cada tela tocada, olhadas antes de dar por pronta. Para o critério 1, também a 1920 px.
8. `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` passam, e o `npm run e2e` passa antes do push.
9. No menu, Cardápio abre com Pizzas, Produtos e Disponibilidade hoje, e nenhuma tela do Cardápio tem abas sublinhadas (decisão 160).
