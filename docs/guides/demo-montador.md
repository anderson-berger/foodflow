# Roteiro da demonstração: cardápio e montador

Demonstração local do cardápio unificado (spec 013; cadastro da 015; menu da 009d; visual do Balcão da 003c). São duas lojas com o mesmo cardápio: o **Forno Alto** cobra o preço do sabor mais caro, e a **Nonna Verde**, a média. No fim, o cardápio é editado pelo admin e a mudança chega à loja.

## 1. Preparar

Faça tudo isto antes da reunião.

### Ambiente

Abra o repositório no devcontainer (VS Code, "Reopen in Container"). Ele sobe o Postgres, cria os papéis do banco e instala as dependências. Precisa de Docker e de internet na primeira vez.

### Banco e servidores

No terminal do devcontainer, um comando só:

```bash
npm run dev
```

Ele roda as migrations e o `dev:seed` (as duas lojas e o cardápio) e sobe, no mesmo terminal, a API (porta 3000), a loja (9002) e o admin (9000). Cada linha começa com o nome de quem a escreveu. Deixe o terminal aberto; o **Ctrl+C** encerra os três.

Se o seed responder `O forno-alto já existe: nada a fazer`, o banco já tem dados e o cardápio **não** é regravado. Para começar do zero, feche o devcontainer e, **no seu computador**, remova o container do Postgres e o volume dele:

```bash
docker volume ls                       # confirme o nome do volume do Postgres
docker compose -p foodflow rm -sf postgres
docker volume rm foodflow_postgres-data
```

> Não use `docker compose down -v`: ele também apaga o volume do Claude Code (login e histórico).

Depois reabra o devcontainer e rode o `npm run dev` de novo.

### As unidades

O seed cria as unidades com funcionamento de 24 horas: as lojas ficam sempre **Abertas**. Se alguma mostrar "Fechada", abra a loja no admin (**Loja › Horários**) e recarregue a página da loja.

| E-mail | Unidade |
|---|---|
| `dono@forno-alto.test` | Matriz |
| `dono@nonna-verde.test` | Nonna Centro |

A senha das contas de desenvolvimento é `foodflow-dev-123`. O admin fica em <http://localhost:9000>.

### Tamanho para mostrar a recusa

Uma vez só, logado como `dono@forno-alto.test`: em **Cardápio › Configuração**, aba **Tamanhos**, na grade **Pizza**, toque em **Novo tamanho** e crie a **Família** (12 fatias, máximo de 4 sabores). Ela nasce inativa e não aparece na loja. Na demonstração, tentar ativá-la mostra a recusa por falta de preço (`prices_incomplete`). Não preencha os preços dela: nenhuma faixa, produto de preço próprio ou opção da grade tem preço nela.

Ao terminar a preparação, deixe o admin aberto numa terceira aba, logado como `dono@forno-alto.test`.

### Endereços das lojas

- <http://forno-alto.loja.localhost:9002>
- <http://nonna-verde.loja.localhost:9002>

O Chrome e o Firefox resolvem `*.localhost` sozinhos. Em outro navegador, inclua esta linha no `/etc/hosts` do computador:

```
127.0.0.1 forno-alto.loja.localhost nonna-verde.loja.localhost
```

### Antes de começar

- Abra as duas lojas, uma em cada aba, e confira o selo **Aberta** no topo. A terceira aba é o admin do Forno Alto, em **Cardápio › Produtos**.
- O público do cardápio está no celular: no Chrome, ligue o modo de dispositivo (F12 e depois Ctrl+Shift+M), com 360 px de largura. O roteiro abaixo foi conferido em **1280 px** (desktop), onde o carrinho é a coluna **Sua sacola**, à direita. No celular, o carrinho é a barra **Ver carrinho**, no pé da tela, que abre a sheet **Sua sacola**.
- Para a seção Aparência, tenha à mão um logo, uma foto larga para a capa e uma foto de produto.
- Faça um ensaio completo. O carrinho fica salvo no aparelho por 24 horas: recarregar a página **não** o esvazia. Para recomeçar, toque em **Remover** em cada item da sacola.

## 2. Mostrar

Siga a ordem. Os valores abaixo são os do seed.

### Forno Alto

1. **Página da loja:** o topo (nome, **Aberta**, condições de entrega), as abas de categoria, os **Destaques** (Calabresa e Coca-Cola) e as categorias na ordem do admin: **Pizzas salgadas**, **Pizzas doces**, **Refrigerantes**, **Sobremesas** e **Combos**. Dentro de cada uma, o destaque vem primeiro e o resto pelo nome. Cada cartão mostra "a partir de". Sem foto, o cartão mostra a inicial do produto.
2. **Meio a meio:** em **Pizzas salgadas**, toque em **Calabresa**. Abre o montador (**Monte sua pizza**), com a Calabresa já na primeira parte e a **Média** escolhida. Toque no **+** (**Adicionar Quatro queijos**). O resumo lista **1/2 Calabresa** e **1/2 Quatro queijos**, cada um com a foto (ou a inicial), e o botão **Continuar** mostra **R$ 57,90**: vale o preço do sabor mais caro. A Calabresa tem preço próprio, e o Quatro queijos usa a faixa **Especial**; a regra da grade vale para os dois.
3. **Repetir um sabor:** toque em **Grande** e no **+** da Calabresa. O resumo mostra **2/3 Calabresa** e **1/3 Quatro queijos**, e o **Continuar** mostra **R$ 74,90**.
4. **Voltar para um tamanho menor:** toque em **Média**. A camada pergunta "A Média cabe 2 sabores. Qual quer tirar?". Marque **3º sabor · Calabresa** e toque em **Confirmar** (ou em **Cancelar** para ficar na Grande). O **Continuar** volta a **R$ 57,90**.
5. **Borda e adicionais:** toque em **Continuar** (a aba **2 · Opções**). A borda **Sem borda recheada** já vem marcada: escolha **Catupiry** e marque **Bacon**. Abaixo do Bacon aparecem as opções **Pizza inteira**, **1º sabor · Calabresa** e **2º sabor · Quatro queijos**: escolha só **1º sabor · Calabresa**. O botão **Adicionar** mostra **R$ 71,90**. O Bacon custa o mesmo numa parte ou na pizza inteira, porque é a configuração desta loja.
6. **Carrinho:** toque em **Adicionar**. O servidor confere o preço, a loja volta ao cardápio e a coluna **Sua sacola** mostra o item (**1/2 Calabresa · 1/2 Quatro queijos**, **Média · Catupiry · Bacon**, **R$ 71,90**) e o **Subtotal**. No celular, a barra **Ver carrinho** mostra 1 item e abre a sheet. O botão **Finalizar pedido** leva ao checkout.

### Nonna Verde

7. **A outra regra:** na aba da Nonna Verde, monte **Calabresa** e **Quatro queijos** na Média. O **Continuar** mostra **R$ 53,90**, a média dos dois sabores, e o texto da tela diz "você paga a média dos preços". O seed grava a grade da Nonna Verde com a regra da média e a do Forno Alto com a do mais caro.
8. Repita a borda e o adicional do passo 5. O botão **Adicionar** mostra **R$ 67,90**, contra R$ 71,90 no Forno Alto.

### O cardápio no admin (Forno Alto)

9. **O cadastro:** na aba do admin, abra **Cardápio › Produtos** (menu lateral, seção **Cardápio**): um cartão por categoria, com o preço ("R$ 34,90 a R$ 79,90"), o destaque e o ativo de cada produto. Abra a **Calabresa**: no topo ficam a foto, o **Nome**, a **Categoria** e o **Preço**, e à direita a prévia da loja (no desktop). No **Preço**, a Calabresa usa **Por tamanho** (um preço por tamanho); o **Quatro queijos** usa a **Faixa** Especial. Abaixo, as seções recolhidas **Descrição e ingredientes**, **Adicionais** (os **Da categoria** aparecem só para leitura) e **Destaque**; toque numa para abrir. Abra a **Coca-Cola**: sem grade, o **Preço** é a lista de variações: **Lata 350 ml** e **2 L**.
10. **Um ingrediente na hora:** no formulário da Calabresa, abra **Descrição e ingredientes** e, no campo **Ingredientes**, digite um nome que não existe (por exemplo **Alho poró**) e aperte Enter. O ingrediente é criado sem sair da tela. Salve com **Salvar alterações**.
11. **A configuração e as regras:** em **Cardápio › Configuração**, mostre as cinco abas (**Categorias**, **Tamanhos**, **Faixas**, **Adicionais**, **Ingredientes**), cada uma com o contador. Em **Tamanhos**, na grade **Pizza**, toque em **Regras**: troque "Preço com mais de uma parte" para a média e **não salve** (cancele).
12. **Uma mudança de preço chega à loja:**
    - Na aba do Forno Alto, monte **Calabresa** e **Quatro queijos** na Média: R$ 57,90.
    - No admin, em **Configuração › Faixas**, mude a **Especial** na **Média** de 57,90 para **59,90** e salve.
    - Espere uns 10 segundos (a loja guarda o cardápio por esse tempo) e toque em **Adicionar** na loja. A loja avisa **"Os preços foram atualizados. Confira o total."** e mostra R$ 59,90. O cliente nunca paga um preço que a loja não cobra mais.
    - Toque em **Adicionar** de novo: agora entra no carrinho.
13. **O admin não deixa a loja quebrada:** em **Configuração › Tamanhos**, ligue o **Ativo** da **Família**. O admin recusa e lista o que falta: o preço da Família em cada faixa, em cada produto de preço próprio e em cada opção de borda e adicional. Sem isso, a loja ofereceria um tamanho sem preço.
14. **Produto sem grade, com variação:** na aba do Forno Alto, em **Refrigerantes**, toque em **Coca-Cola** e escolha **2 L**. A barra da camada passa de **Adicionar · 1  R$ 6,00** para **R$ 14,00**. Toque em **Adicionar**: a camada fecha e a sacola mostra **Coca-Cola · 2 L**.
15. **O combo:** em **Combos**, toque em **Combo Calabresa** (R$ 59,90). Em **Escolha a bebida**, **Coca-Cola Lata 350 ml** é inclusa, e **Coca-Cola 2 L** custa **+ R$ 8,00**. Escolha a de 2 L: o botão mostra **R$ 67,90**. Adicione: a sacola mostra **Combo Calabresa · Coca-Cola 2 L**. Um produto que o admin marcar como esgotado aparece com o selo **Esgotado hoje** e não abre.
16. **O modelo de pizzaria:** precisa de um cardápio **vazio**. O Forno Alto e a Nonna Verde já têm cardápio e recebem `409 menu_not_empty`. Para mostrar, crie um restaurante novo no admin da plataforma (a 010) e entre com o dono dele: em **Cardápio › Produtos** aparecem **Novo produto** e **Começar com o modelo de pizzaria**. O modelo cria a grade Pizza (Broto, Média e Grande), as categorias **Pizzas salgadas** e **Pizzas doces**, a borda e 34 ingredientes. O dono só precisa cadastrar os sabores com preço.

**Depois de cada ensaio e da demonstração:** esvazie a sacola e volte a Especial na Média para **57,90**. Os valores deste roteiro dependem dela. Se criou o **Alho poró**, ele pode ficar: o roteiro não depende dele.

### Produtos e esgotado (Forno Alto)

Precisa da loja com produtos (o `dev:seed` grava o cardápio completo).

17. **Cadastrar um lanche** (logado como `dono@forno-alto.test`):
    - No admin, abra **Cardápio › Configuração**, aba **Categorias**, e crie a categoria **Lanches** (sem grade).
    - Na aba **Adicionais** da Configuração, crie o grupo **Extras** (mínimo 0, máximo 2) com a opção **Bacon extra** (R$ 4,00).
    - Em **Cardápio › Produtos**, toque em **Novo produto**: nome **X-Bacon**, categoria **Lanches** e duas variações (**Simples** R$ 24,00 e **Duplo** R$ 32,00). Em **Adicionais**, ligue o grupo **Extras** em **Só deste produto**. Toque em **Criar produto**. Com mais lanches para cadastrar, **Criar e cadastrar outro** limpa o nome e mantém a categoria.
    - Espere uns 10 segundos e recarregue a loja do Forno Alto: **Lanches** e o **X-Bacon** aparecem, com as duas variações e o adicional.
18. **Esgotar um sabor** (logado como `atendente@forno-alto.test`):
    - No admin, abra **Cardápio › Produtos** e busque **calabresa**. Ligue **Esgotado** na linha do produto: a etiqueta **Esgotado · Volta às 05:00** aparece embaixo do nome. Com mais de uma variação, cada uma tem a linha e a chave dela, logo abaixo.
    - Espere uns 10 segundos e recarregue a loja: a Calabresa tem o selo de esgotado na lista e no montador, e não pode ser escolhida.
    - Desligue o **Esgotado** e confira que ela volta. Para uma opção (adicional), use a coluna **Esgotado** em **Configuração › Adicionais**; a opção de combo diz **Segue o produto**.
19. **O modo do esgotado** (logado como `dono@forno-alto.test`): em **Cardápio › Configuração**, aba **Esgotado**, **Quando o esgotado volta** tem **Às 05:00 do dia seguinte** e **Só quando alguém reativar**. Com a segunda opção, a etiqueta do item esgotado passa a ser **Até reativar**. O atendente e a cozinha só leem o modo, sem as opções.

**Depois do ensaio:** desligue o esgotado da Calabresa, volte o modo para **Às 05:00 do dia seguinte** e, se quiser repetir o passo 14, desative o X-Bacon.

### Funcionamento da loja

20. **Um bairro no Nonna Verde** (logado como `dono@nonna-verde.test`): no admin, abra **Loja › Entrega**. Cadastre primeiro um bairro com taxa (a linha de criar da tabela de bairros), depois mude o modo para **Por bairro** e toque em **Salvar**. A ordem importa: sem bairro ativo, a API recusa o modo por bairro. Na loja do Nonna Verde, a barra de condições passa a mostrar **Entrega a partir de** essa taxa.
21. **Pausar e retomar** (logado como `dono@forno-alto.test`): no cabeçalho do admin, toque na pílula do estado da loja e em **Pausar**. Espere até 1 minuto (a loja recarrega sozinha) e confira o cabeçalho **Pausada · volta às …** e o aviso de loja fechada. **Retome** pela mesma pílula (**Retomar**) e confira que volta a **Aberta**.
22. **Prévia do Pix:** em **Loja › Pagamento**, ligue o Pix com a **chave real** do restaurante (a do seed é de teste e não recebe pagamento), salve, toque em **Gerar prévia de R$ 1,00**, copie o "copia e cola" e pague no app do banco. Confira que o valor e o nome do recebedor estão certos.

**Depois do ensaio:** retome a loja pausada e, se não quiser o bairro, desative-o.

### Aparência (Forno Alto)

Spec 007. Logado como `dono@forno-alto.test`.

23. **Logo e capa:** no admin, abra **Loja › Aparência**. Em **Logo**, toque em **Enviar** e escolha o logo; a prévia sai do centro da imagem. Toque em **Salvar**. Em **Capa**, faça o mesmo com a foto larga. Espere uns 10 segundos, recarregue a loja do Forno Alto: o logo e a capa aparecem no topo. Em **Remover**, a sigla volta no lugar do logo.
24. **Foto de um sabor e de um produto:** em **Cardápio › Produtos**, abra a **Calabresa** e, na foto do topo do formulário, escolha a foto da pizza. Abra a **Coca-Cola** e envie uma foto. Num produto novo, a foto escolhida sobe depois que o produto é criado. Se mudar o nome e não salvar, a foto trava com o aviso para salvar antes. Na loja, o cartão, o diálogo e a lista do montador mostram a foto; o que não tem foto mostra a inicial no fundo de reserva.
25. **Cor, fundo, fonte e raio:** em **Loja › Aparência**, escolha a cor, o fundo, a fonte e o raio. A prévia muda na hora. Toque em **Salvar tema**, espere uns 10 segundos e recarregue a loja: a cor, o fundo, a fonte e o raio já valem na loja inteira (botões, abas e a barra de ação).

**Depois do ensaio:** remova o logo, a capa e as fotos, se quiser a loja como o seed a deixa.

### Promoções (Forno Alto)

Spec 008. Logado como `dono@forno-alto.test`. Use a Matriz, que o seed deixa aberta 24 h.

26. **Criar e divulgar:** no admin, abra **Promoções** (seção **Operação**) e toque em **Novo cupom**. Digite um código (por exemplo **BEMVINDO10**), deixe **Percentual** com **10** e ligue **Divulgar na loja**. A frase "O cliente vai ler" mostra a oferta. Toque em **Salvar**: a linha ganha o selo **Divulgado**.
27. **A faixa na loja:** espere uns 10 segundos e recarregue a loja do Forno Alto. A faixa mostra o código e "10% em qualquer pedido". Toque nela: o texto vira **Guardado para o checkout**.
28. **O desconto no checkout e no pedido:** monte uma pizza, toque em **Finalizar pedido** e preencha os dados. O cupom já entra sozinho: o resumo mostra **Desconto (BEMVINDO10)** e o botão traz o total com o desconto. Toque em **Fazer pedido**: a página do pedido repete a linha do desconto e o total.
29. **No painel:** no admin, abra **Pedidos** e o pedido novo. O detalhe mostra **Cupom BEMVINDO10** e o valor do desconto.

**Depois do ensaio:** em **Promoções**, toque em **Arquivar** no cupom. A faixa some da loja, o código fica livre e o pedido de teste mantém o desconto.

### Medir o Lighthouse

Decisão 126: o Lighthouse é um script local, fora do CI. Ele mede o **build** servido como em produção, e não o `npm run dev`. Nota mínima 85, LCP até 2,5 s e CLS até 0,1; o script sai com código 1 se passar de um limite.

1. Com o banco migrado e o seed gravado (`npm run dev` já faz isso; ou `npm run db:up -w @foodflow/db` e `npm run dev:seed`), gere os builds: `npm run build`.
2. Suba a API, num terminal: `node --import tsx apps/api/src/local.ts`.
3. Suba o servidor dos builds, em outro: `node e2e/serve.ts`. Ele serve a loja na porta 9002 e o admin na 9000, e encaminha `/api` e `/img` para a API. As portas 3000, 9000 e 9002 precisam estar livres: feche o `npm run dev`.
4. Meça, num terceiro: `npm run perf:lighthouse`. O endereço padrão é <http://forno-alto.loja.localhost:9002/>; para outra loja, passe-o como argumento (`node tools/perf/lighthouse.ts <url>`).
5. Encerre os dois servidores com Ctrl+C.

O script usa o Chromium do Playwright, no perfil padrão do Lighthouse (celular, CPU 4 vezes mais lenta, rede lenta simulada). A nota varia alguns pontos entre execuções: rode três vezes.

**Estado conhecido (07/12/2026):** com a capa cadastrada no Forno Alto, o LCP é a imagem da capa, pré-carregada por um script inline do `index.html`. Em cinco execuções: LCP de 2,1 s (era 3,8 s) e nota de 87 a 98. Sem a capa, a nota fica em 94 a 96 e o LCP em 1,8 s. O script sai com código 0.

## 3. O que ainda não existe

Para responder sem improvisar:

| Pergunta provável | Resposta |
|---|---|
| "Posso apagar um produto ou um tamanho?" | Não se apaga: desativa-se. Ele some da loja e continua no admin, pronto para voltar. Só o ingrediente se apaga, e ele sai dos produtos que o usavam. |
| "Tem foto do sabor?" | Tem. O dono envia no formulário do produto, e a loja mostra no cardápio e no montador. Sem foto, aparece a inicial do nome (decisão 182). |
| "A loja terá as minhas cores e a minha marca?" | Sim. O logo, a capa, as fotos, a cor, o fundo, a fonte e o raio escolhidos no admin aparecem na loja. |
| "O cliente já consegue pedir e pagar?" | Ele já chega ao checkout (**Finalizar pedido**) e acompanha o pedido em **/pedido**. Não há cobrança online. |
| "E as bebidas?" | Já existem: bebida, sobremesa, lanche e combo são produtos, com variações e adicionais, e vão para o carrinho junto com a pizza. |
| "Dá para tirar a cebola?" | Não. Tirar ingrediente fica fora da v1 (decisão 164). |
| "Tem cupom de entrega grátis?" | Não. A v1 tem só cupom percentual e de valor fixo (decisão 130). |

A demonstração roda neste computador: ainda não há um endereço na internet para o cliente acessar.

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| "Não foi possível carregar a loja" | Confira se a API está no ar: <http://localhost:3000/api/health>. |
| "Loja não encontrada" | Confira o endereço. Se estiver certo, rode o `dev:seed`. |
| A loja mostra "Fechada" | Abra a loja no admin (**Loja › Horários**) e recarregue a página. |
| A porta já está em uso | Há um servidor aberto em outro terminal. Encerre-o. |
