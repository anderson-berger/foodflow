# Spec 009d — Moldura do admin: menu lateral e cabeçalho

Status: aprovada em 11/12/2026 (decisão 188). Maquete: <https://claude.ai/artifact/Rcff8mLsy8XbmLRV5zr8vV> (proposta e captura de hoje, em 1440 e 390 px).

## Por quê

Em 11/12/2026 o usuário achou o menu lateral e o admin feios. A análise das capturas mostrou:

- o menu parece um cartão solto: canto de 28 px e sombra sobre o fundo tingido;
- um buraco no meio e um rodapé de ~250 px (cartão da loja, perfil, Sair);
- a sanfona de Cardápio e Loja: o pai não marca quando um filho está ativo, os filhos não têm ícone e têm outro recuo, e Entrega fica a dois cliques;
- ícones cheios do Material, mais pesados que o texto, numa coluna de 56 px;
- o nome da unidade ("Matriz") ainda aparece, sem sentido desde a 014;
- o menu diz "Promoções" e a tela diz "Cupons".

## Como funciona

**Desktop (1024 px ou mais)**

- O menu fica preso à borda esquerda, com 248 px, fundo branco e uma linha de 1 px à direita. Não tem sombra nem canto arredondado. Ele ocupa a altura toda; o cabeçalho começa à direita dele.
- O topo do menu tem 64 px, a altura do cabeçalho: logo (ou inicial) e o nome do restaurante.
- O menu tem **seções planas**, sem sanfona. Cada seção tem um rótulo pequeno em maiúsculas:
  - **Operação:** Início, Pedidos, Promoções;
  - **Cardápio:** Produtos, Disponibilidade hoje, Configuração;
  - **Loja:** Dados, Horários, Entrega, Pagamento, Aparência.
- Os itens têm 40 px, texto de 14 px e ícone de traço de 20 px (Material Symbols Rounded). O item ativo tem fundo `--ff-primary-soft` e texto `--ff-primary`; o hover é cinza.
- O cabeçalho tem 64 px, fundo branco e uma linha de 1 px embaixo. Nele ficam:
  - à esquerda, onde estou: "Cardápio / Produtos" (só o item, nas telas da Operação);
  - à direita, o estado da loja numa pílula ("● Aberta até 03:00" e o botão Pausar ou Retomar);
  - o perfil (avatar, nome e papel), que abre um menu com o e-mail, "Trocar de empresa" (com mais de um vínculo) e "Sair".
- A faixa do modo suporte continua no topo do cabeçalho.
- A tela perde o `eyebrow` ("Cardápio", "Loja"): o cabeçalho já diz onde se está.

**Celular (menos de 1024 px)**

- O cabeçalho tem 56 px: botão do menu, nome do restaurante, a pílula curta ("● Aberta", "● Pausada", "● Fechada") e o avatar.
- Tocar na pílula abre um menu com o texto inteiro do estado e o Pausar ou Retomar.
- O menu abre por cima, com as mesmas seções e itens de 44 px.

**Nomes:** a tela de cupons se chama **Promoções**, como no menu.

## Fora desta spec

- Contador de pedidos novos no item Pedidos: precisa de consulta fora da tela de Pedidos.
- "Ver minha loja": o admin não conhece o endereço da loja.

## Regras visuais do conteúdo (decisão 189)

Aprovadas em 12/12/2026 sobre a página "Conteúdo (tarefa 2)" da maquete. Detalhe em [`009d/admin-regras-visuais.md`](009d/admin-regras-visuais.md).

- **Verde só onde importa:** na ação principal, no item ativo, na opção escolhida, na chave ligada e no passo concluído. Ícones de ação e botões de texto em cinza; a estrela de destaque em âmbar.
- **Cartão:** borda de 1 px, raio de 16 px, sem sombra.
- **Largura:** toda tela ocupa a coluna inteira; não há mais tela de 800 px.
- **Tela de configuração** (Dados, Horários, Entrega, Pagamento, Aparência): o título e a frase de cada seção numa coluna de 280 px à esquerda, o cartão à direita; numa coluna estreita, o título fica em cima.
- **Tela de lista** (Início, Pedidos, Promoções, Produtos, Disponibilidade hoje, Configuração): cartões na largura toda, com o título dentro.
- **Título da tela:** 28 px (24 px no celular).
- **Produtos no celular:** foto, nome, preço, chave e "⋯" (Editar, Destacar).

## Turno de Pedidos (decisão 190)

- "Iniciar turno" deixa de ser tela cheia: vira o cartão "O som está desligado" no topo de Pedidos, com menu, cabeçalho e painel à vista.
- Saem o "Continuar sem som" e o aviso "Sem som".
- Com o turno iniciado, o cabeçalho mostra "Turno iniciado · som ligado".
- O turno vale só com a tela aberta. Sai o nome da unidade solto no cabeçalho. Plano em [`022-turno-pedidos.md`](022-turno-pedidos.md).

## Tarefas

Em [`009d/README.md`](009d/README.md).
