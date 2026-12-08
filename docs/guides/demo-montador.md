# Roteiro da demonstração: montador de pizza

Demonstração local (spec 001: 001c na loja, 001b no admin; visual do Balcão da 003c). São duas lojas com o mesmo cardápio: o **Forno Alto** cobra o preço do sabor mais caro, e a **Nonna Verde**, a média. No fim, o cardápio é editado pelo admin e a mudança chega à loja.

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

O seed cria as unidades com funcionamento de 24 horas: as lojas ficam sempre **Abertas**. Se alguma mostrar "Fechada", abra a unidade no admin (**Unidades**) e recarregue a loja.

| E-mail | Unidade |
|---|---|
| `dono@forno-alto.test` | Matriz |
| `dono@nonna-verde.test` | Nonna Centro |

A senha das contas de desenvolvimento é `foodflow-dev-123`. O admin fica em <http://localhost:9000>.

### Tamanho para mostrar a recusa

Uma vez só, logado como `dono@forno-alto.test`: em **Cardápio**, aba **Tamanhos**, toque em **Novo tamanho** e crie a **Família** (12 fatias, até 4 sabores). Ela nasce inativa e não aparece na loja. Na demonstração, tentar ativá-la mostra a recusa por falta de preço. Não preencha os preços dela.

Ao terminar a preparação, deixe o admin aberto numa terceira aba, logado como `dono@forno-alto.test`.

### Endereços das lojas

- <http://forno-alto.loja.localhost:9002>
- <http://nonna-verde.loja.localhost:9002>

O Chrome e o Firefox resolvem `*.localhost` sozinhos. Em outro navegador, inclua esta linha no `/etc/hosts` do computador:

```
127.0.0.1 forno-alto.loja.localhost nonna-verde.loja.localhost
```

### Antes de começar

- Abra as duas lojas, uma em cada aba, e confira o selo **Aberta** no topo. A terceira aba é o admin do Forno Alto, em **Cardápio**.
- O público do cardápio está no celular: no Chrome, ligue o modo de dispositivo (F12 e depois Ctrl+Shift+M), com 360 px de largura. O roteiro abaixo foi conferido em **1280 px** (desktop), onde o carrinho é a coluna **Sua sacola**, à direita. No celular, o carrinho é a barra **Ver carrinho**, no pé da tela, que abre a sheet **Sua sacola**.
- Para a seção Aparência, tenha à mão um logo, uma foto larga para a capa e uma foto de pizza.
- Faça um ensaio completo. O carrinho fica salvo no aparelho por 24 horas: recarregar a página **não** o esvazia. Para recomeçar, toque em **Remover** em cada item da sacola.

## 2. Mostrar

Siga a ordem. Os valores abaixo são os do seed.

### Forno Alto

1. **Página da loja:** o topo (nome, **Aberta**, condições de entrega), as abas de categoria, os **Destaques**, o cardápio de pizzas, o "a partir de" em cada sabor e o selo **ESPECIAL**.
2. **Meio a meio:** toque em **Monte sua pizza**. A Média já vem escolhida. Toque no **+** (**Adicionar Calabresa**) e no **+** do **Quatro queijos**. O desenho se divide, e o botão **Continuar** mostra **R$ 57,90**: vale o preço do sabor mais caro.
3. **Repetir um sabor:** toque em **Grande** e no **+** da Calabresa. O resumo, ao lado do desenho, mostra **2/3 Calabresa** e **1/3 Quatro queijos**, e o **Continuar** mostra **R$ 74,90**.
4. **Voltar para um tamanho menor:** toque em **Média**. A camada pergunta "A Média cabe 2 sabores. Qual quer tirar?". Marque **3ª · Calabresa** e toque em **Confirmar** (ou em **Cancelar** para ficar na Grande). O **Continuar** volta a **R$ 57,90**.
5. **Borda e adicionais:** toque em **Continuar** (a aba **2 · Borda e adicionais**). Escolha a borda **Catupiry** e marque **Bacon**. Abaixo do Bacon aparecem as opções **Pizza inteira**, **1ª · Calabresa** e **2ª · Quatro queijos**: escolha só **1ª · Calabresa**. O botão **Adicionar** mostra **R$ 71,90**. O Bacon custa o mesmo numa metade ou na pizza inteira, porque é a configuração desta loja.
6. **Carrinho:** toque em **Adicionar**. O servidor confere o preço, a loja volta ao cardápio e a coluna **Sua sacola** mostra o item (**1/2 Calabresa · 1/2 Quatro queijos**, **Média · Catupiry · Bacon**, **R$ 71,90**) e o **Subtotal**. No celular, a barra **Ver carrinho** mostra 1 item e abre a sheet. O botão **Finalizar pedido** leva ao checkout.

### Nonna Verde

7. **A outra regra:** na aba da Nonna Verde, monte **Calabresa** e **Quatro queijos** na Média. O **Continuar** mostra **R$ 53,90**, a média dos dois sabores, e o texto da tela diz "você paga a média dos preços".
8. Repita a borda e o adicional do passo 5. O botão **Adicionar** mostra **R$ 67,90**, contra R$ 71,90 no Forno Alto.

### O cardápio no admin (Forno Alto)

9. **O cadastro:** na aba do admin, mostre as abas do **Cardápio**: Tamanhos, Faixas e preços, Sabores, Bordas e adicionais, Regras. Em **Faixas e preços**, o preço vale para todos os sabores da faixa, em cada tamanho.
10. **A regra, com exemplo:** na aba **Regras**, troque "Cobra o sabor mais caro" por "Cobra a média dos sabores". O exemplo ao lado recalcula na hora e marca a escolha. **Não salve**: volte para "Cobra o sabor mais caro".
11. **Uma mudança de preço chega à loja:**
    - Na aba do Forno Alto, monte **Calabresa** e **Quatro queijos** na Média: R$ 57,90.
    - No admin, em **Faixas e preços**, mude a **Especial** na **Média** de 57,90 para **59,90** e toque em **Salvar**.
    - Espere uns 10 segundos (a loja guarda o cardápio por esse tempo) e toque em **Adicionar** na loja. A loja avisa **"Os preços foram atualizados. Confira o total."** e mostra R$ 59,90. O cliente nunca paga um preço que a loja não cobra mais.
    - Toque em **Adicionar** de novo: agora entra no carrinho.
12. **O admin não deixa a loja quebrada:** na aba **Tamanhos**, ligue o **Ativo** da **Família**. O admin recusa e lista o que falta: o preço da Família em cada faixa e em cada borda e adicional. Sem isso, a loja ofereceria um tamanho sem preço.
13. **Um produto no carrinho:** na aba do Forno Alto, em **Refrigerantes**, toque em **Coca-Cola** e escolha **2 L**. A barra da camada passa de **Adicionar · 1  R$ 6,00** para **R$ 14,00**. Toque em **Adicionar**: a camada fecha e a sacola mostra **Coca-Cola · 2 L**. Com a sacola vazia no começo, monte **Calabresa** e **Margherita** na Média (R$ 49,90) e adicione: a sacola passa a ter **2** itens e o **Subtotal** é **R$ 63,90**. Um item que o admin marcar como esgotado aparece com o selo **Esgotado hoje** e não abre.

**Depois de cada ensaio e da demonstração:** esvazie a sacola e volte a Especial na Média para **57,90**. Os valores deste roteiro dependem dela.

### Produtos e esgotado (Forno Alto)

Spec 004. Precisa da loja com produtos (o `dev:seed` grava Refrigerantes e Sobremesas).

14. **Cadastrar um lanche** (logado como `dono@forno-alto.test`):
    - No admin, abra **Produtos**, aba **Categorias**, e crie a categoria **Lanches**.
    - Na aba **Adicionais**, crie o grupo **Extras** (mínimo 0, máximo 2) com a opção **Bacon extra** (R$ 4,00).
    - Na aba **Produtos**, toque em **Novo produto**: categoria **Lanches**, nome **X-Bacon**, duas variações (**Simples** R$ 24,00 e **Duplo** R$ 32,00) e o grupo **Extras** ligado. Salve.
    - Espere uns 10 segundos e recarregue a loja do Forno Alto: **Lanches** e o **X-Bacon** aparecem, com as duas variações e o adicional.
15. **Esgotar um sabor** (logado como `atendente@forno-alto.test`):
    - No admin, abra **Disponibilidade** e busque **calabresa**. Ligue **Esgotado**: a linha mostra **Volta às 05:00**.
    - Espere uns 10 segundos e recarregue a loja: a Calabresa tem o selo de esgotado na lista e no montador, e não pode ser escolhida.
    - Desligue o **Esgotado** e confira que ela volta.
16. **O modo do esgotado** (logado como `dono@forno-alto.test`): em **Disponibilidade**, o seletor **Esgotado volta** tem **Às 05:00 do dia seguinte** e **Só quando alguém reativar**. Com a segunda opção, o rótulo da linha esgotada passa a ser **Até reativar**. O atendente e a cozinha só leem o modo, sem o seletor.

**Depois do ensaio:** desligue o esgotado da Calabresa, volte o modo para **Às 05:00 do dia seguinte** e, se quiser repetir o passo 14, desative o X-Bacon.

### Funcionamento da loja

17. **Um bairro no Nonna Verde** (logado como `dono@nonna-verde.test`): no admin, abra a unidade e a aba **Entrega**. Cadastre primeiro um bairro com taxa (a linha de criar da tabela de bairros), depois mude o modo para **Por bairro** e toque em **Salvar**. A ordem importa: sem bairro ativo, a API recusa o modo por bairro. Na loja do Nonna Verde, a barra de condições passa a mostrar **Entrega a partir de** essa taxa.
18. **Pausar e retomar** (logado como `dono@forno-alto.test`): na lista de unidades, **pause** a unidade. Espere até 1 minuto (a loja recarrega sozinha) e confira o cabeçalho **Pausada · volta às …** e o aviso de loja fechada. **Retome** a unidade e confira que volta a **Aberta**.
19. **Prévia do Pix:** na aba **Pagamento** da unidade, ligue o Pix com a **chave real** do restaurante (a do seed é de teste e não recebe pagamento), salve, toque em **Gerar prévia de R$ 1,00**, copie o "copia e cola" e pague no app do banco. Confira que o valor e o nome do recebedor estão certos.

**Depois do ensaio:** retome a unidade pausada e, se não quiser o bairro, desative-o.

### Aparência (Forno Alto)

Spec 007. Logado como `dono@forno-alto.test`.

20. **Logo e capa:** no admin, abra **Aparência**. Em **Logo**, toque em **Enviar** e escolha o logo; a prévia sai do centro da imagem. Toque em **Salvar**. Em **Capa**, faça o mesmo com a foto larga. Espere uns 10 segundos, recarregue a loja do Forno Alto: o logo e a capa aparecem no topo. Em **Remover**, a sigla volta no lugar do logo.
21. **Foto de um sabor e de um produto:** em **Cardápio**, aba **Sabores**, abra a **Calabresa** e, na seção **Foto**, envie a foto da pizza. Em **Produtos**, abra a **Coca-Cola** e envie uma foto. Se mudar o nome e não salvar, a foto trava com o aviso para salvar antes. Na loja, o sabor e o produto mostram a foto; o que não tem foto continua como antes.
22. **Cor, fundo, fonte e raio:** em **Aparência**, escolha a cor, o fundo, a fonte e o raio. A prévia muda na hora. Toque em **Salvar tema**, espere uns 10 segundos e recarregue a loja: a cor, o fundo, a fonte e o raio já valem na loja inteira (botões, abas e a barra de ação).

**Depois do ensaio:** remova o logo, a capa e as fotos, se quiser a loja como o seed a deixa.

### Cupons (Forno Alto)

Spec 008. Logado como `dono@forno-alto.test`. Use a Matriz, que o seed deixa aberta 24 h.

23. **Criar e divulgar:** no admin, abra **Cupons** e toque em **Novo cupom**. Digite um código (por exemplo **BEMVINDO10**), deixe **Percentual** com **10** e ligue **Divulgar na loja**. A frase "O cliente vai ler" mostra a oferta. Toque em **Salvar**: a linha ganha o selo **Divulgado**.
24. **A faixa na loja:** espere uns 10 segundos e recarregue a loja do Forno Alto. A faixa mostra o código e "10% em qualquer pedido". Toque nela: o texto vira **Guardado para o checkout**.
25. **O desconto no checkout e no pedido:** monte uma pizza, toque em **Finalizar pedido** e preencha os dados. O cupom já entra sozinho: o resumo mostra **Desconto (BEMVINDO10)** e o botão traz o total com o desconto. Toque em **Fazer pedido**: a página do pedido repete a linha do desconto e o total.
26. **No painel:** no admin, abra **Pedidos** e o pedido novo. O detalhe mostra **Cupom BEMVINDO10** e o valor do desconto.

**Depois do ensaio:** em **Cupons**, toque em **Arquivar** no cupom. A faixa some da loja, o código fica livre e o pedido de teste mantém o desconto.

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
| "Posso apagar um sabor ou um tamanho?" | Não se apaga: desativa-se. Ele some da loja e continua no admin, pronto para voltar. |
| "Tem foto do sabor?" | Tem. O dono envia pelo admin, e a loja mostra no cardápio. Sem foto, o sabor mostra a cor dele. |
| "A loja terá as minhas cores e a minha marca?" | Sim. O logo, a capa, as fotos, a cor, o fundo, a fonte e o raio escolhidos no admin aparecem na loja. |
| "O cliente já consegue pedir e pagar?" | Ele já chega ao checkout (**Finalizar pedido**) e acompanha o pedido em **/pedido**. Não há cobrança online. |
| "E as bebidas?" | Já existem: bebidas, sobremesas e lanches são produtos, com variações e adicionais, e vão para o carrinho junto com a pizza. |
| "Tem cupom de entrega grátis?" | Não. A v1 tem só cupom percentual e de valor fixo (decisão 130). |

A demonstração roda neste computador: ainda não há um endereço na internet para o cliente acessar.

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| "Não foi possível carregar a loja" | Confira se a API está no ar: <http://localhost:3000/api/health>. |
| "Loja não encontrada" | Confira o endereço. Se estiver certo, rode o `dev:seed`. |
| A loja mostra "Fechada" | Abra a unidade no admin e recarregue a loja. |
| A porta já está em uso | Há um servidor aberto em outro terminal. Encerre-o. |
