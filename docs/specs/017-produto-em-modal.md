# 017 — Produto novo em modal, com rascunho

Status: **em aprovação** (12/12/2026). Decisão 192. Branch única: `feat/017-produto-em-modal` (decisão 187). Tarefa em [`017/README.md`](017/README.md).

## Por que

Hoje "Novo produto" sai da lista e abre `/cardapio/produtos/novo`. Quem é interrompido no meio (o telefone toca, a pizza sai do forno) perde o que digitou, ou responde ao "Sair sem salvar?". Ao voltar, começa do zero e não vê mais a lista.

## Como funciona

- **"Novo produto" abre um modal** por cima de Produtos: no cabeçalho, no "+" do celular e no link do fim de cada categoria. A lista continua atrás.
- **O modal está na URL:** `/cardapio/produtos?novo=1`, com `&categoria=<id>` quando vem de uma categoria. O "voltar" do navegador fecha o modal, e recarregar a página o abre de novo.
- **O endereço antigo** `/cardapio/produtos/novo` leva para `?novo=1`, mantendo a `categoria`.
- **Tamanho:** a partir de 1024 px, o modal é largo e mostra a prévia da loja ao lado (decisão 185). Abaixo disso, ele ocupa a tela inteira, sem a prévia.
- **O formulário é o mesmo da 015:** o essencial primeiro, as seções recolhidas, a foto ao criar, "Criar produto", "Criar e cadastrar outro" e "Nova categoria".
- **Rascunho:** enquanto a pessoa digita, o formulário fica guardado no navegador (`localStorage`). Quem fecha o modal, sai da tela ou fecha o navegador encontra tudo de volta ao abrir "Novo produto".
  - É um rascunho por pessoa e por restaurante. Quem divide o computador não vê o rascunho do outro.
  - **A foto não entra no rascunho.** Ao voltar com rascunho, o lugar da foto mostra "Escolha a foto de novo", se havia uma escolhida.
  - Ao abrir, o rascunho é conferido contra o cardápio atual. Categoria, faixa, tamanho ou adicional que sumiu ou foi desativado sai do rascunho; a categoria volta para a padrão. Se algo saiu, aparece o aviso "Parte do rascunho mudou no cardápio. Confira os campos.".
  - **Apagado** quando o produto é criado, ou em "Descartar rascunho" (com confirmação).
  - **Na lista:** com rascunho, o botão do cabeçalho vira "Continuar produto". Se o rascunho já tem nome, ele aparece no rótulo: "Continuar: Calabresa".
  - Sem `localStorage` (navegação privada, cota cheia), tudo funciona, só sem lembrar o rascunho.
- **Fechar o modal não pergunta nada:** o rascunho já está guardado. O "Sair sem salvar?" fica só na edição.
- **Depois de criar:** "Criar produto" fecha o modal e mostra "Produto criado." na lista. Se a foto falhar ou a gravação parar no meio, o fluxo da 015 continua: vai para a edição do produto, com o erro.
- **Editar um produto** continua em `/cardapio/produtos/:id`, como página, sem rascunho.

## Decisões

| # | Resumo |
|---|---|
| 192 | **Nova:** criar produto é um modal sobre Produtos (`?novo=1`), com um rascunho no `localStorage` por conta e por tenant, sem a foto. A edição continua página. Alternativas descartadas: rascunho no servidor (serve para continuar em outro aparelho, mas pede tabela e API para um caso que não temos); a foto no IndexedDB (mais código e mais teste para um arquivo que se escolhe de novo em segundos); a edição também em modal (é longa, tem a prévia e o link direto para o produto) |

As decisões 184, 185 e 186 (spec 015) continuam valendo. Muda só onde o formulário de criar aparece e o fim do "Criar produto": ele fecha o modal em vez de navegar para a lista.

## Critérios de aceite

1. "Novo produto", no cabeçalho, no "+" do celular e no fim de uma categoria, abre o modal sem sair de Produtos. Vindo de uma categoria, ela já vem escolhida.
2. `/cardapio/produtos/novo?categoria=<id>` leva para `/cardapio/produtos?novo=1&categoria=<id>`, com o modal aberto.
3. O "voltar" do navegador fecha o modal. Recarregar com `?novo=1` abre o modal com o rascunho.
4. Preencher nome, preço e um adicional, fechar e reabrir: os campos voltam. Recarregar a página: também voltam.
5. A foto escolhida não volta. Com rascunho, o lugar dela mostra "Escolha a foto de novo".
6. Com o rascunho guardado, desativar a categoria dele em Configuração e reabrir: a categoria padrão no lugar, e o aviso.
7. "Criar produto" fecha o modal, mostra "Produto criado." e o produto está na lista. O rascunho some, e o botão volta a "Novo produto".
8. "Criar e cadastrar outro" deixa o modal aberto, limpa os campos (mantém a categoria) e não deixa o produto criado como rascunho.
9. "Descartar rascunho" pede confirmação, limpa os campos e apaga o rascunho.
10. Outra conta, no mesmo navegador e no mesmo restaurante, não vê o rascunho.
11. Editar um produto continua em página, com o "Sair sem salvar?".
12. Capturas em 1440 e 390 px: o modal vazio, o modal com rascunho e a lista com "Continuar: …".

## Fora do escopo

- Rascunho da edição de um produto.
- Rascunho no servidor, para continuar em outro aparelho.
- A foto no rascunho.
- Mais de um rascunho por pessoa.
