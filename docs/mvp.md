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

## Em aberto

- Estabelecimento piloto: confirmar a pizzaria candidata (o nome real fica fora do repositório; nos docs e no seed, usar `forno-alto` e `nonna-verde`).
- Pagamento no MVP: só na entrega/retirada, ou já Pix online?
- Cupons no MVP? (o concorrente tem cupom e cashback)
