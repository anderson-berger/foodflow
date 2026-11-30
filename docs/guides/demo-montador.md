# Roteiro da demonstração: montador de pizza

Demonstração local (spec 001, 001c). São duas lojas com o mesmo cardápio: o **Forno Alto** cobra o preço do sabor mais caro, e a **Nonna Verde**, a média.

## 1. Preparar

Faça tudo isto antes da reunião.

### Ambiente

Abra o repositório no devcontainer (VS Code, "Reopen in Container"). Ele sobe o Postgres, cria os papéis do banco e instala as dependências. Precisa de Docker e de internet na primeira vez.

### Banco

No terminal do devcontainer:

```bash
npm run db:up -w @foodflow/db   # migrations
npm run dev:seed                # as duas lojas e o cardápio
```

Se o seed responder `O forno-alto já existe: nada a fazer`, o banco já tem dados e o cardápio **não** é regravado. Para começar do zero, feche o devcontainer e, **no seu computador**, remova o container do Postgres e o volume dele:

```bash
docker volume ls                       # confirme o nome do volume do Postgres
docker compose -p foodflow rm -sf postgres
docker volume rm foodflow_postgres-data
```

> Não use `docker compose down -v`: ele também apaga o volume do Claude Code (login e histórico).

Depois reabra o devcontainer e rode os dois comandos do banco.

### Servidores

Um terminal para cada um, e os três ficam abertos:

```bash
npm run dev -w @foodflow/api     # API em localhost:3000
npm run dev -w @foodflow/loja    # lojas na porta 9002
npm run dev -w @foodflow/admin   # admin na porta 9000, usado só para abrir as unidades
```

### Abrir as unidades

O seed cria as unidades **fechadas**, e a loja mostra "Fechada". Para cada dono abaixo, entre em <http://localhost:9000>, ligue a chave da unidade até aparecer **Aberta** e clique em **Sair**.

| E-mail | Unidade |
|---|---|
| `dono@forno-alto.test` | Matriz |
| `dono@nonna-verde.test` | Nonna Centro |

A senha das contas de desenvolvimento é `foodflow-dev-123`.

### Endereços das lojas

- <http://forno-alto.loja.localhost:9002>
- <http://nonna-verde.loja.localhost:9002>

O Chrome e o Firefox resolvem `*.localhost` sozinhos. Em outro navegador, inclua esta linha no `/etc/hosts` do computador:

```
127.0.0.1 forno-alto.loja.localhost nonna-verde.loja.localhost
```

### Antes de começar

- Abra as duas lojas, uma em cada aba, e confira o selo **Aberta agora**.
- O público do cardápio está no celular: no Chrome, ligue o modo de dispositivo (F12 e depois Ctrl+Shift+M), com 360 px de largura.
- Faça um ensaio completo e depois recarregue as abas. O carrinho fica só em memória, e recarregar o esvazia.

## 2. Mostrar

Siga a ordem. Os valores abaixo são os do seed.

### Forno Alto

1. **Página da loja:** o cardápio de pizzas, o "a partir de" em cada sabor e o selo **ESPECIAL**.
2. **Meio a meio:** toque em **Monte sua pizza**. A Média já vem escolhida. Adicione **Calabresa** e **Quatro queijos**. O desenho se divide, e o total é **R$ 57,90**: vale o preço do sabor mais caro.
3. **Repetir um sabor:** toque em **Grande** e no **+** da Calabresa. O resumo mostra **2/3 Calabresa** e **1/3 Quatro queijos**, por R$ 74,90.
4. **Voltar para um tamanho menor:** toque em **Média**. A loja pergunta qual sabor tirar. Marque **3ª · Calabresa** e confirme. O total volta a R$ 57,90.
5. **Borda e adicionais:** toque em **Continuar**. Escolha a borda **Catupiry** e marque **Bacon**. Em Bacon, marque só **1ª · Calabresa**. O total é **R$ 71,90**. O Bacon custa o mesmo numa metade ou na pizza inteira, porque é a configuração desta loja.
6. **Carrinho:** toque em **Adicionar**. O servidor confere o preço, a loja volta ao cardápio e a barra mostra 1 item. Toque em **Ver carrinho**.

### Nonna Verde

7. **A outra regra:** na aba da Nonna Verde, monte **Calabresa** e **Quatro queijos** na Média. Agora são **R$ 53,90**, a média dos dois sabores, e o texto da tela explica a regra.
8. Repita a borda e o adicional do passo 5. O total é **R$ 67,90**, contra R$ 71,90 no Forno Alto.

## 3. O que ainda não existe

Para responder sem improvisar:

| Pergunta provável | Resposta |
|---|---|
| "Como eu cadastro o meu cardápio?" | O cadastro pelo admin é a próxima etapa. Hoje o cardápio vem de dados de demonstração. |
| "A loja terá as minhas cores e a minha marca?" | Ainda não. As duas lojas usam o mesmo tema; o visual por loja é uma etapa à parte. |
| "O cliente já consegue pedir e pagar?" | Ainda não há checkout nem pagamento. O carrinho para antes disso. |
| "E as bebidas?" | Por enquanto, só pizza. |

A demonstração roda neste computador: ainda não há um endereço na internet para o cliente acessar.

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| "Não foi possível carregar a loja" | Confira se a API está no ar: <http://localhost:3000/api/health>. |
| "Loja não encontrada" | Confira o endereço. Se estiver certo, rode o `dev:seed`. |
| A loja mostra "Fechada" | Abra a unidade no admin e recarregue a loja. |
| A porta já está em uso | Há um servidor aberto em outro terminal. Encerre-o. |
