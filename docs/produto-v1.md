# FoodFlow — Produto v1

> Versão: **v0** (02/12/2026) · Status: em discussão.
> Substitui a seção "Caminho até o produto vendável" do [`mvp.md`](mvp.md) (decisão 75) como definição do que vai ao ar. O roteiro até a v1 está na seção 10.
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
| Cardápio | Categorias com navegação fixa no topo, produtos com foto, destaques, "esgotado hoje" | Só pizzas |
| Montador de pizza | Tamanhos, sabores, meio a meio com o desenho, bordas, adicionais, regra de preço | **Pronto** (spec 001) |
| Produtos simples | Bebidas, sobremesas etc., com variações (lata, 2 L) e adicionais | Não existe |
| Carrinho | Persistente no aparelho; editar, remover, desfazer | Só em memória |
| Funcionamento | Aberta ou fechada pelo horário, tempo estimado, pedido mínimo | Não existe |
| Cupom | Aplicado no carrinho, com o motivo claro quando não vale | Não existe |
| Checkout | Ver o fluxo, passo 3 | Não existe |
| Acompanhamento | Página do pedido por link, atualizada sozinha | Não existe |
| Repetir pedido | A partir dos pedidos feitos naquele aparelho (hipótese H6) | Não existe |
| Qualidade | Mobile primeiro, desktop bom, rápida em 4G, zoom liberado, acessível | Parcial |

### 5.2 Admin do restaurante

| Item | O que a v1 tem | Hoje |
|---|---|---|
| **Painel de pedidos** | Pedidos por status, alerta sonoro e notificação do navegador, aceitar (com tempo) ou recusar (com motivo), avançar status, detalhe completo, imprimir comanda | Não existe |
| Cardápio de pizza | Tamanhos, sabores, faixas, bordas, adicionais, regras | **Pronto** (spec 001) |
| Cardápio geral | Categorias, produtos, variações, adicionais, ordem, pausar item | Não existe |
| Cupons e promoções | Ver H3 | Não existe |
| Entrega | Bairros atendidos e taxa de cada um; retirada ligada ou desligada | Não existe |
| Horários | Por dia da semana; pausar a loja na hora (ex.: forno cheio) | Não existe |
| Pagamento | Formas aceitas e a chave Pix | Não existe |
| Dados da loja | Nome, telefone, endereço, tempo estimado padrão, pedido mínimo | Parcial |
| Aparência | Logo, capa, fotos e tema por tokens | Não existe |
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

## 6. Hipóteses a confirmar com o piloto

Não sabemos como o piloto opera hoje. Até ele responder, a v1 segue o padrão do mercado. Se uma hipótese cair, muda só aquela linha.

| # | Tema | Hipótese | Como confirmar |
|---|---|---|---|
| H1 | **Integração com o Consumer** | O piloto não depende do pedido do MenuDino cair direto no caixa. **Se depender, a troca obriga alguém a redigitar o pedido, e isso pode inviabilizar a venda** | Perguntar ao dono |
| H2 | Pagamento | Dinheiro com troco, cartão na entrega e Pix pela chave do restaurante, confirmado à mão. Sem gateway (decisão 73) | Loja pública + dono |
| H3 | Cupons | Percentual ou valor fixo, com pedido mínimo, validade, limite de usos e o primeiro pedido opcional | Loja pública + dono |
| H4 | Entrega | Taxa por bairro + retirada no balcão (decisão 74) | Loja pública + dono |
| H5 | Impressão | Comanda pelo navegador em impressora térmica de 80 mm, com um clique ao aceitar | Dono |
| H6 | Cliente e histórico | Identificado pelo telefone, sem verificação (decisão 72). Por isso o histórico que a **loja** mostra fica só no aparelho: sem verificação, qualquer um veria os pedidos de outro número. O admin vê o histórico completo | Decisão nossa; o OTP resolve depois |
| H7 | Notificações | O consumidor acompanha pela página do pedido; o restaurante tem alerta sonoro e notificação do navegador. Mensagem automática por WhatsApp, SMS ou e-mail fica fora | Dono |
| H8 | Nota fiscal | Fora da v1: o piloto continua emitindo como emite hoje | Dono |
| H9 | Volume | Até algumas dezenas de pedidos por noite, com 1 a 3 pessoas operando | Dono |

**Mensagem sugerida ao dono** (resolve H1, H5, H8 e H9): "Quando chega pedido do MenuDino, ele cai direto no sistema do caixa ou alguém digita? Imprime comanda? Tira nota? E numa sexta, mais ou menos quantos pedidos?"

H2, H3 e H4 dá para levantar em boa parte na loja pública do piloto no MenuDino.

## 7. Fora da v1

| Item | Por quê |
|---|---|
| Pagamento online (gateway) | Taxas, webhooks e estornos; Pix pela chave cobre o início (H2) |
| Emissão de nota fiscal | Depende do PDV (decisão 4) |
| Integração com Consumer, iFood e WhatsApp | Ver H1; o resto vem depois do piloto |
| Mensagens automáticas (WhatsApp, SMS, e-mail) | Custo e burocracia; a página do pedido cobre (H7) |
| Login do cliente por OTP | Decisão 72; libera o histórico entre aparelhos |
| KDS | O painel de pedidos e a comanda impressa bastam para uma pizzaria pequena |
| PDV, entregador, estoque, financeiro e caixa | Evolução prevista na [`vision.md`](vision.md) |
| Domínio próprio do restaurante | A v1 usa subdomínio do nosso domínio |
| Cobrança automática do SaaS | A mensalidade é cobrada fora da plataforma no início |
| Editor de site para o restaurante | O que passa dos tokens é Custom (decisão 70) |

## 8. Modelo comercial

- **Taxa de implantação:** configuração inicial, cadastro do restaurante e do cardápio, configuração da loja e, quando contratada, a identidade visual Custom.
- **Mensalidade:** uso da plataforma, hospedagem, manutenção e suporte.
- **Preços:** não definidos. Antes, estimar o custo por restaurante (infraestrutura, banco, armazenamento das fotos, notificações, suporte), o tempo de uma implantação e o custo de uma loja Custom. Depois, separar o plano padrão dos serviços adicionais.

A implantação é feita por nós, pelo admin da plataforma. Depois dela, o restaurante cuida do dia a dia sozinho: cardápio, preços, cupons, horários e pedidos não dependem de suporte.

## 9. Perguntas abertas

1. **Loja Custom do piloto antes do contrato.** A ideia é apresentar uma experiência visual própria como parte da proposta, mas a decisão 67 diz que o Custom só começa com contrato. Recomendação: mostrar a identidade do piloto **sobre o Standard funcionando** (cores, fonte, logo, fotos e capa dele), não um app separado. Fica muito parecido na reunião e o investimento é reaproveitado por todos os clientes.
2. **Nome do produto e domínio.** Sem eles não há deploy de prod nem link para vender (decisão 54).
3. **Nome do piloto no repositório.** Continua fora, como até agora?
4. **H1 (Consumer).** É a única resposta que pode mudar o produto inteiro. Precisa vir antes de investir no checkout.

## 10. Roteiro até a v1 (decisão 80)

Três marcos, cada um com um resultado que dá para ver. Sem datas: cada marco termina quando o resultado dele funciona. Os números das specs novas são provisórios.

```
Marco 0 (sem código, em paralelo)
   ↓
Marco 1 — O pedido funciona            (local, visual atual)
   ↓
Marco 2 — A loja vende                 (stage)  → reunião de venda
   ↓
Marco 3 — No ar                        (prod)   → o piloto opera
```

### Marco 0 — respostas e dependências (sem código)

Corre junto com o Marco 1. Nenhuma linha de código espera por ele, exceto onde está dito.

| Item | Destrava |
|---|---|
| Mensagem ao dono do piloto (H1, H5, H8, H9) | **H1 precisa vir antes da spec 006 (pedido)** |
| Levantamento da loja pública do piloto no MenuDino (H2, H3, H4) | Specs 005 e 008 |
| Telas do Claude Design no visual Balcão, incluindo checkout, acompanhamento e painel de pedidos | 003c |
| Nome do produto e domínio (busca no INPI e registro) | Deploy de stage com endereço de verdade, e o de prod |
| Decidir a pergunta aberta 1 (Custom do piloto) | Como a identidade dele aparece no Marco 2 |

### Marco 1 — O pedido funciona

**Resultado:** num ambiente local, um cliente monta uma pizza, adiciona um refrigerante, escolhe o bairro e a forma de pagamento e finaliza. O pedido aparece no painel com o alarme, é aceito, a comanda sai na impressora e o cliente vê o status mudar no link. O visual é o de hoje.

| Ordem | Spec | Entrega |
|---|---|---|
| 1 | **003a** — núcleo da loja (`store-core`) | As regras do montador e do carrinho saem do app; o carrinho passa a persistir no aparelho. Já especificada |
| 2 | **004** — catálogo geral | Categorias, produtos simples, variações, adicionais, ordem e "esgotado hoje", no admin e na loja |
| 3 | **005** — funcionamento da loja | Horários, pausar a loja, bairros e taxas, retirada, pedido mínimo, tempo estimado, formas de pagamento e chave Pix |
| 4 | **006** — pedido | Checkout, criação do pedido com snapshot, painel de pedidos com alarme, aceitar e recusar, status, comanda de 80 mm e acompanhamento por link |

A 006 é a maior e a mais importante: ela provavelmente vira mais de uma fatia (checkout e criação; painel e operação; acompanhamento).

### Marco 2 — A loja vende

**Resultado:** o stage publicado, com uma loja bonita, com a identidade do piloto e cupom funcionando. Na reunião, o dono faz um pedido no próprio celular e vê o pedido chegar no admin.

| Ordem | Spec | Entrega |
|---|---|---|
| 5 | **007** — aparência | Upload de logo, capa e fotos dos produtos (com ADR de armazenamento) e o tema por tokens no admin |
| 6 | **003b + 003c** — visual Balcão | Fundação visual e todas as telas da loja, incluindo checkout e acompanhamento. Pode começar antes, assim que as telas chegarem |
| 7 | **008** — cupons e promoções | Cadastro no admin e uso no carrinho (H3). É uma das dores do piloto, por isso entra antes da reunião |
| 8 | **Deploy de stage** | Runbook da T15a e T15b, com o domínio do Marco 0 |

**Reunião de venda** no fim do Marco 2.

### Marco 3 — No ar

**Resultado:** o piloto opera de verdade, em prod, sem voltar ao MenuDino.

| Ordem | Spec | Entrega |
|---|---|---|
| 9 | **009** — admin da plataforma | Cadastrar restaurantes, primeiro usuário, plano, modelo da loja, ativar e suspender, situação de cada cliente |
| 10 | **010** — clientes e relatórios | Clientes com histórico no admin; histórico de pedidos com filtro, vendas por dia, ticket médio e mais vendidos; repetir pedido na loja (H6) |
| 11 | **002** — hardening de sessão e isolamento | Já especificada |
| 12 | **Prontidão para prod** | Deploy de prod, preview do link com a marca, termos e privacidade (LGPD), backup, monitoramento e alerta de erro, equipe (dono e atendente) |
| 13 | **Implantação do piloto** | Cadastro do cardápio real, treino do atendente, uma noite acompanhada de perto |

### Regras do roteiro

- **Mudou o rumo, muda aqui.** Qualquer mudança de ordem ou de escopo vira uma decisão numerada e uma edição desta seção. Conversa não muda o roteiro.
- **Uma spec por vez no caminho crítico.** O que não depende de nada (a 003b com as telas na mão, o deploy de stage) pode correr em paralelo.
- **Se H1 cair** (o piloto depende do pedido cair no Consumer), o roteiro para e é revisto antes da 006.
