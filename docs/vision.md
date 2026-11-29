# FoodFlow — Visão do SaaS

> Nome provisório.

## O que é

Uma plataforma SaaS multi-tenant de gestão e operação para food service. Cada estabelecimento tem:

- uma **loja pública própria** (cardápio, montador, carrinho, checkout, acompanhamento);
- uma **área administrativa** (pedidos, catálogo, clientes, configurações e, no futuro, estoque, financeiro e relatórios);
- **aplicações operacionais** (KDS da cozinha e, no futuro, PDV e entregador).

Todos os apps consomem uma única API e as mesmas regras de negócio. Um pedido é criado uma vez só, com as mesmas regras, venha de onde vier.

## Concorrente de referência

**Consumer + MenuDino.** O Consumer é um sistema de gestão desktop (instalador Windows) que existe desde 2010. O MenuDino é a loja online acoplada a ele. Ponto forte: amplitude (fiscal NFC-e/SAT/NF-e, impressoras, caixa, estoque, iFood, app de entregador com rotas, cardápio grátis, sem taxa por venda). Análise feita numa loja real de pizzaria no MenuDino (não identificada aqui).

Fraquezas observadas na loja deles:

- Categorias do cardápio fechadas em acordeão.
- Meio a meio confuso: lista única com salgadas e doces misturadas, preço cheio por sabor, regra de preço invisível e nenhum visual da pizza dividida.
- Complementos sem regras: dá para escolher várias bordas, e os itens são duplicados por tamanho ("(grande)" no nome).
- O preview do link compartilhado mostra a marca MenuDino, não a da pizzaria.
- Zoom bloqueado no celular.

## Onde vamos ser claramente melhores

1. **Motor de catálogo e montador de pizza.** O tamanho define quantos sabores cabem; a regra de preço é configurável (sabor mais caro ou média das frações; adicional numa fração cobra cheio ou proporcional); borda é um grupo de escolha única; complementos têm preço por tamanho sem cadastro duplicado; o cliente vê a pizza dividida enquanto monta.
2. **Loja com a marca do restaurante.** Preview do link com a identidade dele, carregamento rápido e domínio próprio.
3. **100% web.** Sem instalação; o dono gerencia pelo celular e o KDS roda em qualquer tablet.

No resto, empatar no básico. Não vamos competir em amplitude no início.

## Evolução prevista (fora do MVP)

PDV → emissão fiscal (via provedor de API de NF-e) → entregador → estoque e fichas técnicas → financeiro e caixa → integrações (iFood, WhatsApp) → relatórios → planos e cobrança do SaaS.
