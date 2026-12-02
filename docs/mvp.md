# FoodFlow — Escopo do MVP

## Objetivo

O MVP já é um produto vendável, melhor que o concorrente na experiência de pedir online e montar a pizza. Ele convive com o PDV que o restaurante já usa; não substitui o PDV.

## Dentro do escopo

| Área | O que entra |
|---|---|
| Loja pública | Cardápio, montador (tamanhos, sabores, meio a meio, bordas, complementos), carrinho, checkout, acompanhamento do pedido |
| Gestão de pedidos (admin) | Receber, aceitar/recusar e acompanhar pedidos; cadastro de catálogo; configurações da loja |
| KDS | Painel da cozinha com pedidos em tempo quase real e mudança de status de produção |
| Base da plataforma | Tenants e unidades, identidade, permissões por papel, isolamento entre tenants |

## Fora do escopo (agora)

- PDV (vem depois)
- Emissão fiscal (NFC-e/NF-e), que vem depois do PDV
- App do entregador, estoque, financeiro e caixa, relatórios avançados
- Integrações com iFood e WhatsApp
- Planos, assinaturas e cobrança do SaaS

## Preparado desde já, sem construir

- O pedido nasce com `channel` (`storefront`, `pos`, `whatsapp`, `ifood`). O PDV futuro cria pedidos pelo mesmo caso de uso que a loja.
- O snapshot do pedido guarda o que a nota fiscal vai precisar (itens, valores, descontos).

## Caminho até o produto vendável (decisão 75, 02/12/2026)

> **Substituído** pelo [`produto-v1.md`](produto-v1.md) (decisão 79). Mantido aqui até o roteiro ser refeito a partir dele; a régua abaixo não vale mais.

**A régua:** o restaurante põe o link no Instagram na segunda-feira e recebe pedidos de verdade sem perder nenhum, numa loja mais bonita e mais fácil que a do concorrente. O que não serve a isso fica para depois.

**Onde estamos (02/12/2026):** a base da plataforma (spec 000), o catálogo de pizza no admin e o montador com preço confirmado pelo servidor (spec 001) estão na `main`. O carrinho só vive em memória e não há pedido.

### Fase 0 — decisões, sem código

| Item | Recomendação | Situação |
|---|---|---|
| Nome do produto e domínio | Começar já: busca no INPI e registro têm prazo próprio, e sem domínio não há link para vender (decisão 54) | Em aberto |
| Pagamento | Na entrega (dinheiro com troco, cartão) + Pix pela chave do restaurante, confirmado à mão | Proposta (decisão 73) |
| Entrega | Taxa por bairro + retirada no balcão | Proposta (decisão 74) |
| Piloto | Qual restaurante, e o que ele ganha por ser o primeiro | Em aberto |

### Fase 1 — Vitrine

- **Loja Standard** no visual Balcão (decisões 67 e 68), com as regras do montador e do carrinho extraídas para um pacote sem visual. Spec 003 v1.
- **Catálogo geral** (decisão 71): categorias, produto simples, variações (lata ou 2 L), adicionais, "esgotado hoje", destaque e ordem do cardápio.
- **Aparência da loja:** os tokens do tema (decisão 66) e o upload de logo, capa e foto de produto (spec própria, com ADR).
- **Funcionamento da loja:** horários por dia (abre e fecha sozinha), tempo de entrega, pedido mínimo, bairros e taxas.

### Fase 2 — Pedido

- Checkout com nome e telefone (decisão 72); o servidor recalcula tudo e grava o snapshot (decisão 14).
- Painel de pedidos no admin, com alerta sonoro que só para quando alguém aceita.
- Aceitar ou recusar com motivo; mudar o status.
- Impressão da comanda (impressora térmica de 80 mm, pelo navegador).
- Acompanhamento do pedido pelo cliente, por link.
- KDS simples, por polling (decisão 20).
- **Deploy de stage**, para a reunião de venda acontecer com a loja no celular do cliente.

### Fase 3 — No ar

- Spec 002 (hardening de sessão e isolamento).
- Deploy de prod (decisões 48–57 e runbook da T15a).
- Preview do link com a marca do restaurante (pede HTML gerado na borda, por host).
- Política de privacidade e termos de uso na loja (LGPD).
- Backup, monitoramento e alerta de erro.

### Fase 4 — depois do piloto

Pix automático, login por OTP, cupons, relatórios, equipe com vários usuários, domínio próprio do restaurante, o primeiro front Custom, PDV.

**Reunião de venda:** no fim da Fase 2, com o stage publicado: o cliente faz um pedido no próprio celular e vê o pedido chegar no admin, com o alarme e a comanda.

## Em aberto

- Estabelecimento piloto: confirmar o restaurante candidato (o nome real fica fora do repositório; nos docs e no seed, usar `forno-alto` e `nonna-verde`).
- Nome do produto e domínio (Fase 0).
- Cupons: fora do MVP (Fase 4), salvo se o piloto exigir.
