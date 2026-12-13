# FoodFlow — Produto v1

> Versão: **v0** (02/12/2026) · Status: em discussão.
> Define o que vai ao ar (decisão 79); substituiu o antigo `mvp.md` e as fases da decisão 75. O roteiro até a v1 e o status de cada tarefa estão no [`ROADMAP.md`](ROADMAP.md).
> O nome real do cliente piloto fica fora do repositório. Aqui ele é "o piloto"; no seed, `forno-alto` e `nonna-verde`.

## 1. O que é a v1

A v1 é a primeira versão publicada do FoodFlow, a que é levada aos restaurantes para vender: **uma plataforma SaaS de delivery que substitui o MenuDino na operação de uma pizzaria**. Não é só um cardápio digital.

**A régua:** uma pizzaria que usa o MenuDino troca para o FoodFlow e continua operando: recebe, aceita, prepara e entrega os pedidos sem voltar ao sistema antigo. Para isso, a v1 precisa:

1. ter **paridade** com o que a pizzaria usa de fato no MenuDino;
2. ser **claramente melhor** nas dores que ela relata: visual, velocidade, estabilidade, facilidade de uso e cupons.

O que não serve a nenhum dos dois fica para depois da v1.

## 2. Para quem

- **Primeiro cliente:** uma pizzaria que usa o MenuDino e está insatisfeita com ele (o piloto). Dores relatadas pelo dono: interface ultrapassada, lentidão, instabilidade e quedas, uso complicado para o restaurante e para o consumidor, dificuldade de gerenciar cupons e promoções.
- **Segmento inicial:** pizzarias, porque o montador de pizza é o nosso diferencial.
- **Depois:** hamburguerias, açaiterias, restaurantes e marmitarias. Por isso o catálogo não é só pizza (decisão 71) e nada no pedido, na entrega ou no pagamento pode assumir que o produto é pizza.

## 3. As quatro partes do produto

| Parte | Quem usa | Para quê |
|---|---|---|
| **Loja** | O consumidor final | Ver o cardápio, montar o pedido, pagar e acompanhar |
| **Admin do restaurante** | Dono e atendentes | Operar os pedidos e configurar a loja |
| **Admin da plataforma** | Nós (implantação e suporte) | Criar e acompanhar os restaurantes clientes |
| **API** | Todos os apps acima | Uma regra só, venha o pedido de onde vier (decisão 7) |

### 3.1 Dois modelos de loja (decisão 67)

- **Standard:** o nosso front, moderno, responsivo e reutilizável. Cada restaurante põe a sua identidade por configuração: logo, capa, fotos, cores e fonte (decisão 66).
- **Custom:** uma identidade visual própria para o restaurante (cores, tipografia, componentes, imagens, animações e navegação), sobre as mesmas regras e a mesma API. É serviço cobrado à parte.

## 4. O fluxo da operação

1. **O cliente entra na loja** do restaurante, com a marca dele, e navega pelo cardápio.
2. **Ele monta o pedido:** pizzas no montador, outros produtos com variações e adicionais, quantidades. Tudo vai para um carrinho que não se perde ao fechar o navegador.
3. **Checkout:** nome, telefone, entrega ou retirada, endereço, forma de pagamento, cupom e observação. O servidor recalcula tudo antes de gravar (decisão 14).
4. **O restaurante recebe o pedido** no painel de pedidos, com alerta sonoro que só para quando alguém o atende.
5. **O restaurante processa o pedido:** aceita com o tempo estimado ou recusa com motivo, imprime a comanda e avança o status (em preparo → saiu para entrega ou pronto para retirada → concluído).
6. **O cliente acompanha** por um link que se atualiza sozinho.
7. **Finalização:** o pedido entregue ou retirado fica no histórico do restaurante e do cliente.

**O painel de pedidos é a parte central do admin.** Não é uma lista de registros: é a tela que fica aberta a noite inteira no balcão, com os pedidos organizados por status, ação em um toque e leitura de longe.

## 5. Escopo da v1

Coluna "Hoje": o que já está na `main` em 02/12/2026.

### 5.1 Loja

| Item | O que a v1 tem | Hoje |
|---|---|---|
| Identidade do restaurante | Logo, capa, cores, fonte e fotos dos produtos | Só o nome |
| Cardápio | Categorias com navegação fixa no topo, produtos com foto, destaques, "esgotado" (fica até alguém desmarcar) | Só pizzas |
| Montador de pizza | Tamanhos, sabores, meio a meio com a foto de cada sabor, bordas, adicionais, regra de preço | **Pronto** (spec 001) |
| Produtos simples | Bebidas, sobremesas etc., com variações (lata, 2 L) e adicionais | Não existe |
| Carrinho | Persistente no aparelho; editar, remover, desfazer | Só em memória |
| Funcionamento | Aberta ou fechada pelo horário, tempo estimado, pedido mínimo | Não existe |
| Cupom | Aplicado no checkout (decisão 138), com o motivo claro quando não vale | Não existe |
| Cashback | Mostra quanto o pedido rende e o saldo; usar o saldo pede o código por SMS (H10) | Não existe |
| Checkout | Ver o fluxo, passo 3 | Não existe |
| Acompanhamento | Página do pedido por link, atualizada sozinha | Não existe |
| Repetir pedido | A partir dos pedidos feitos naquele aparelho (hipótese H6) | Não existe |
| Qualidade | Mobile primeiro, desktop bom, rápida em 4G, zoom liberado, acessível | Parcial |

### 5.2 Admin do restaurante

| Item | O que a v1 tem | Hoje |
|---|---|---|
| **Painel de pedidos** | Pedidos por status, alerta sonoro e notificação do navegador, aceitar (com tempo) ou recusar (com motivo), avançar status, detalhe completo, imprimir comanda | Pronto, menos a comanda (spec 006) |
| Cardápio de pizza | Tamanhos, sabores, faixas, bordas, adicionais, regras | **Pronto** (spec 001) |
| Cardápio geral | Categorias, produtos, variações, adicionais, ordem, pausar item | **Pronto** (spec 004) |
| Cupons e promoções | Ver H3 | **Pronto** (spec 008) |
| Fidelidade | Percentual do cashback, produtos que rendem, saldo de cada cliente (H10) | Não existe |
| Entrega | Taxa fixa ou por bairro, à escolha do restaurante; retirada ligada ou desligada (H4) | **Pronto** (spec 005) |
| Horários | Por dia da semana; pausar a loja na hora (ex.: forno cheio) | **Pronto** (spec 005) |
| Pagamento | Formas aceitas e a chave Pix | **Pronto** (spec 005) |
| Dados da loja | Nome, telefone, endereço, tempo estimado padrão, pedido mínimo | Parcial |
| Aparência | Logo, capa, fotos e tema por tokens | **Pronto** (spec 007) |
| Unidades | Cadastro | **Pronto** (spec 000) |
| Clientes | Lista por telefone, com os pedidos de cada um | Não existe |
| Relatórios | Histórico de pedidos com filtro; vendas por dia, ticket médio, mais vendidos | Não existe |
| Equipe | Dono e atendente, com papéis fixos (decisão 18) | Login pronto; sem gestão de equipe |

### 5.3 Admin da plataforma

Só nós usamos. A v1 tem:

- cadastrar o restaurante (tenant), as unidades e o endereço da loja;
- criar o primeiro usuário administrador do restaurante;
- marcar o plano contratado e o modelo da loja (Standard ou Custom), sem cobrança automática;
- ativar e suspender um restaurante;
- ver a situação de cada cliente: último pedido, pedidos no mês, erros recentes.

Hoje não existe: os tenants nascem pelo seed.

### 5.4 Infraestrutura e confiança

| Item | Hoje |
|---|---|
| Isolamento entre restaurantes (4 camadas, decisão 11) | **Pronto**; o hardening é a spec 002 |
| Deploy de stage e de prod, com o mesmo artefato (decisão 23) | Runbook escrito, nada publicado |
| Nome do produto e domínio; cada loja num subdomínio | Em aberto |
| Preview do link com a marca do restaurante | Não existe |
| Backup, monitoramento e alerta de erro | Não existe |
| Termos de uso e política de privacidade (LGPD) | Não existe |
| Testes automatizados e CI | **Pronto** e em uso |

## 6. O que sabemos do piloto

### 6.1 Levantamento da loja pública (02/12/2026)

Feito abrindo a loja dele no MenuDino num navegador, como um cliente qualquer.

| Tema | O que a loja mostra |
|---|---|
| Cardápio | 3 categorias: Pizzas Salgadas (39), Pizzas Doces (17) e Refrigerantes (9), com os produtos em ordem alfabética |
| Tamanhos | Broto (25 cm, 1 sabor) e Grande (35 cm, até 2 sabores). O preço é por sabor e por tamanho (ex.: R$ 46 o broto, R$ 76 a grande) |
| Bordas e adicionais | Nenhum, no item conferido |
| Bebidas | Cada volume é um produto separado (lata, 1,5 L, 2 L). No nosso catálogo, isso vira um produto com variações |
| Entrega | Taxa de R$ 3 a R$ 18, calculada pelo endereço; 45 a 70 min; pedido mínimo de R$ 20 |
| Cupons e promoções | A tela existe, mas não há nenhum cadastrado |
| Fidelidade | Cashback ativo, de 5% (provável), nos produtos do cardápio |
| Conta do cliente | Login, "Pedidos" e "Conta" |
| Catálogo | Todas as categorias e os tamanhos têm um código externo (`externalId`), e foram atualizados em lote no mesmo minuto. **Indício forte de que o cardápio é mantido no Consumer e sincronizado com o MenuDino** |

### 6.2 Hipóteses

| # | Tema | O que vale para a v1 | Situação |
|---|---|---|---|
| H1 | **Integração com o Consumer** | O piloto não depende do pedido cair direto no caixa. **Se depender, a troca obriga alguém a redigitar o pedido, e isso pode inviabilizar a venda** | **Assumida como "não depende"** (decisão 113, 03/12/2026): ainda sem contato com o piloto, o plano segue o caminho de menor resistência. Risco: o MenuDino é da mesma empresa do Consumer, então a ligação entre os dois é de fábrica. Se vier "depende", ver o plano abaixo |
| H2 | Pagamento | Dinheiro com troco, cartão na entrega e Pix. No Pix, a loja mostra a chave **e o código "copia e cola" com o valor do pedido** (Pix estático, sem gateway), e o cliente manda o comprovante. O atendente marca como pago no painel | Confirmado pelo usuário: hoje a loja só informa a chave, e o cliente manda o comprovante. O "copia e cola" com o valor é a nossa melhoria |
| H3 | Cupons | Percentual ou valor fixo, com pedido mínimo, validade, limite de usos e o primeiro pedido opcional | A funcionalidade existe no MenuDino, mas nenhum cupom está cadastrado. Fica na v1 porque é uma das dores relatadas |
| H4 | Entrega | O restaurante escolhe: **taxa fixa** ou **taxa por bairro**. E a retirada no balcão | Decidido pelo usuário. Hoje a taxa varia de R$ 3 a R$ 18 |
| H5 | Impressão | Comanda pelo navegador em impressora térmica de 80 mm, com um clique ao aceitar | Em aberto. Perguntar ao dono |
| H6 | Cliente e histórico | Identificado pelo telefone. Sem verificação, o histórico que a **loja** mostra fica só no aparelho; o admin vê o histórico completo. Ver H10 | Decisão nossa |
| H7 | Notificações | O consumidor acompanha pela página do pedido; o restaurante tem alerta sonoro e notificação do navegador | Decisão nossa |
| H8 | Nota fiscal | Fora da v1: o piloto continua emitindo como emite hoje | Em aberto. Perguntar ao dono |
| H9 | Volume | Cerca de 100 pizzas por noite no fim de semana. O painel precisa aguentar dezenas de pedidos abertos ao mesmo tempo sem confundir o atendente | Estimativa do usuário |
| H10 | **Fidelidade (cashback)** | Um percentual de cada pedido concluído vira saldo do cliente, que não se saca e só serve de desconto numa próxima compra. O saldo fica ligado ao telefone; **para usar o saldo, o cliente confirma o telefone com um código** (o OTP da decisão 17, só nesse momento). Sem isso, quem digitasse o telefone de outra pessoa gastaria o saldo dela | Confirmado pelo usuário que o piloto usa. Entra na v1 por paridade |

**Mensagem sugerida ao dono** (resolve H1, H5 e H8): "Quando chega pedido do MenuDino, ele cai direto no Consumer ou alguém digita? Se cai, vocês usam ele para quê: imprimir a comanda, fechar o caixa, controlar entregador, tirar nota, baixar estoque? Imprime comanda? Tira nota?"

**Se a H1 vier "depende"** (plano de 03/12/2026, decidido antes do Marco 2; o Marco 1 não muda):

- **Só comanda e conferência do caixa:** dependência fraca. A comanda (006) e o relatório do dia (010, que pode subir no roadmap) cobrem.
- **Caixa, entregador, nota ou estoque:** dependência real. Primeiro, perguntar à Consumer se ela aceita pedidos de terceiros (API própria ou Open Delivery); se aceitar, uma spec de integração antes do Marco 2, com o evento `order.created` enviando o pedido e o `externalId` no catálogo. Se não houver integração viável, trocar o piloto, não o produto. Construir caixa, nota e entregador (PDV) fica fora da v1.

## 7. Fora da v1

| Item | Por quê |
|---|---|
| Pagamento online (gateway) | Taxas, webhooks e estornos; Pix pela chave cobre o início (H2) |
| Emissão de nota fiscal | Depende do PDV (decisão 4) |
| Integração com Consumer, iFood e WhatsApp | Ver H1; o resto vem depois do piloto |
| Mensagens automáticas (WhatsApp, SMS, e-mail) | Custo e burocracia; a página do pedido cobre (H7) |
| Login do cliente por OTP | Decisão 72. Na v1, o código só é pedido para usar o saldo de cashback (H10) |
| KDS | O painel de pedidos e a comanda impressa bastam para uma pizzaria pequena |
| PDV, entregador, estoque, financeiro e caixa | Evolução prevista no [`PROJECT.md`](PROJECT.md), seção 7 |
| Domínio próprio do restaurante | A v1 usa subdomínio do nosso domínio |
| Cobrança automática do SaaS | A mensalidade é cobrada fora da plataforma no início |
| Editor de site para o restaurante | O que passa dos tokens é Custom (decisão 70) |

## 8. Modelo comercial

- **Taxa de implantação:** configuração inicial, cadastro do restaurante e do cardápio, configuração da loja e, quando contratada, a identidade visual Custom.
- **Mensalidade:** uso da plataforma, hospedagem, manutenção e suporte.
- **Preços:** não definidos. Antes, estimar o custo por restaurante (infraestrutura, banco, armazenamento das fotos, notificações, suporte), o tempo de uma implantação e o custo de uma loja Custom. Depois, separar o plano padrão dos serviços adicionais.

A implantação é feita por nós, pelo admin da plataforma. Depois dela, o restaurante cuida do dia a dia sozinho: cardápio, preços, cupons, horários e pedidos não dependem de suporte.

## 9. Decisões e perguntas abertas

**Decidido em 02/12/2026:**

- **Identidade do piloto:** a loja dele é o Standard com a identidade dele (cores, fonte, logo, fotos e capa), não um app Custom. O sistema fica pronto para o Custom depois: as regras moram no `store-core` (003a) e o tema na `deriveTheme` (decisão 81).
- **Nome:** o produto continua FoodFlow por enquanto. O nome e os domínios que aparecem para o usuário ficam num lugar só, para a troca ser uma edição de configuração; a busca no INPI fica para depois (decisão 82). Os identificadores internos (pacotes `@foodflow/*`, papéis do banco) não mudam com o nome.
- **Telas do Claude Design:** o pedido fica para depois. Até lá, a loja segue o padrão Balcão do PDF.

**Em aberto:**

1. **H1 (Consumer).** É a única resposta que pode mudar o produto inteiro. Assumida como "não depende" até haver contato com o piloto (decisão 113); o plano para o "depende" está na seção 6.2.
2. **H5 e H8:** impressão e nota fiscal.
3. **Domínio:** o stage pode subir num domínio provisório; o prod precisa do definitivo.

## 10. Roteiro até a v1 (decisão 80)

Mudou para o [`ROADMAP.md`](ROADMAP.md), que também guarda o status de cada tarefa (decisão 84).
