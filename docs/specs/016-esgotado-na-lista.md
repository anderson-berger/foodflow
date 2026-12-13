# 016 — Esgotado na lista

> **Desde a spec 020 (decisão 196):** o esgotado não volta sozinho. Saíram o modo (`catalog_settings`), a hora de volta (`sold_out_until`) e o "hoje" dos textos. O que esta spec diz sobre isso é histórico.

Status: concluída em 12/12/2026 (PR #200). Realiza a decisão 183 e a 191. Branch única: `feat/016-esgotado-na-lista` (decisão 187). Tarefa em [`016/README.md`](016/README.md).

## Por que

O admin tem duas listas do mesmo cardápio: **Produtos**, onde o dono ativa e desativa, e **Disponibilidade hoje**, onde se marca o esgotado. O esgotado de uma opção fica numa terceira lista, separada da aba Adicionais. Quem atende o telefone precisa saber qual tela abrir, e o dono vê o mesmo produto em dois lugares, com dois interruptores parecidos.

A decisão 183 junta tudo: o esgotado fica onde o item é listado.

## Como funciona

- **Saem** a tela Disponibilidade hoje e o item dela no menu lateral. O menu fica Cardápio › Produtos e Configuração. Quem abrir `/cardapio/disponibilidade` cai em `/cardapio/produtos`.
- **Produtos:**
  - a tabela ganha a coluna **Esgotado**, com um interruptor, entre Destaque e Ativo;
  - um produto com mais de uma variação ativa ganha uma linha por variação, logo abaixo dele, só com o nome da variação e o interruptor de esgotado;
  - um item esgotado mostra a etiqueta "Esgotado · Volta às 05:00" ou "Esgotado · Até reativar", embaixo do nome.
- **Configuração › Adicionais:** a tabela de cada grupo ganha a coluna **Esgotado** para as opções. A opção de combo não tem interruptor: ela segue o produto e a variação (decisão 173), e a célula diz "Segue o produto".
- **Item inativo** não tem interruptor de esgotado: ele já não aparece na loja.
- **Quando o esgotado volta** (`next_day` ou `manual`): vira a aba **Esgotado** da Configuração, a última e sem contador. O dono escolhe; os outros papéis só leem (decisão 191).
- **Atendente e cozinha** (`catalog.read` e `catalog.toggle_availability`, sem `catalog.manage`) veem Produtos e Configuração como hoje, só para leitura, e mudam só o esgotado.
- Nada muda na API, no banco, nos contratos ou na loja.

## Decisões

| # | Resumo |
|---|---|
| 183 | Já aprovada: sai a Disponibilidade hoje; o esgotado fica onde o item é listado |
| 191 | **Nova:** o modo do esgotado vira a aba "Esgotado" da Configuração, a última e sem contador. Ele é escolhido uma vez, fora do dia a dia, como tamanhos e faixas. Alternativa descartada: um seletor no topo de Produtos, que empurraria a lista para baixo para uma escolha que quase nunca muda |

## Critérios de aceite

1. O menu lateral não tem Disponibilidade hoje; `/cardapio/disponibilidade` leva a Produtos.
2. Em Produtos, esgotar um produto e uma variação marca o item e mostra a etiqueta com a volta; reativar tira a etiqueta.
3. Em Configuração › Adicionais, esgotar uma opção funciona igual; a opção de combo mostra "Segue o produto", sem interruptor.
4. Item inativo não tem interruptor de esgotado.
5. Na aba Esgotado da Configuração, o dono troca o modo; o atendente lê o modo e não troca.
6. Logado como atendente: em Produtos e em Adicionais, o esgotado muda; ativo, destaque, editar e criar continuam bloqueados.
7. O e2e `disponibilidade.spec.ts` passa pelo caminho novo: esgotar a Coca-Cola 2 L em Produtos esgota a variação e a opção do combo na loja (C5 da 013).
8. Capturas em 1440 e 390 px de Produtos (com uma variação esgotada), de Configuração › Adicionais e da aba Esgotado.

## Fora do escopo

- A hora da etiqueta usa o fuso fixo `America/Sao_Paulo`, como a tela de hoje (`availabilityLabel`). O servidor usa o fuso do restaurante. Corrigir isso exige o fuso no contrato: fica para depois.
- Esgotar pelo celular da cozinha com uma tela própria, ou esgotar por ingrediente (decisão 164).
- Mudar a API do esgotado (`catalog-availability`).
