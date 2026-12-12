# Roteiro de implantação de um cliente

O que o operador segue para pôr um restaurante novo no ar (spec 010). Em local, a plataforma abre em `http://127.0.0.1:9100` e o admin em `http://localhost:9000`. O endereço definitivo da plataforma ainda está em aberto (seção 13 da spec 010).

Use `127.0.0.1` para a plataforma e `localhost` para o admin. O navegador não separa cookie por porta, e as duas sessões se sobrescreveriam.

## 1. Antes: o operador

Não há cadastro de operador pela tela. É um comando, na raiz do repositório.

Criar (a senha vem de `FOODFLOW_OPERATOR_PASSWORD` ou de um prompt sem eco, de 10 a 200 caracteres):

```bash
npm run platform:operator-add -- --email ana@exemplo.com --name "Ana"
```

Se o e-mail já tem conta, ela é reaproveitada: a senha e o nome não mudam.

Revogar:

```bash
npm run platform:operator-revoke -- --email ana@exemplo.com
```

A revogação desliga também os vínculos de suporte ativos dela, em todos os restaurantes (inclusive os suspensos), e grava `support.leave` na auditoria de cada um. A saída diz quantos foram: `Operador revogado. Vínculos de suporte desligados: 2.` Se o comando falhar no meio, rode de novo: a conta segue operadora até o último passo.

## 2. Cadastrar o restaurante

Na plataforma, entre com a sua conta e toque em **Novo restaurante**. Os campos:

- **Nome do restaurante**.
- **Endereço (slug)**: sugerido a partir do nome. De 3 a 40 letras minúsculas, números e hífen, sem hífen nas pontas. Alguns nomes são reservados. Ele vira o endereço da loja (`<slug>.<domínio da loja>`; em local, `<slug>.loja.localhost:9002`) e a tela mostra o endereço ao vivo. Escolha com calma.
- **Plano**, **Modelo da loja** (Standard ou Custom) e **Observações**.
- **Nome do dono** e **E-mail do dono**.

Ao cadastrar, a tela mostra o **link do dono**, que vale 72 horas, e a mensagem pronta para o WhatsApp. Há os botões **Copiar link** e **Copiar mensagem**. O link aparece só nessa tela: copie agora. Se sair dela, gere outro (seção 3).

Se o e-mail já tem conta com senha, a tela não gera link: o dono entra com a senha de sempre.

## 3. Primeiro acesso do dono

O dono abre o link no admin e vê "Olá, <nome>. Defina a sua senha." Digita a senha nova duas vezes (mínimo de 10 caracteres) e cai no login com o aviso "Senha definida". Depois entra com o e-mail e a senha nova.

Enquanto ele não define a senha, a lista mostra o selo **Acesso pendente**.

Se o link venceu ou se perdeu, o dono vê "Este link não vale mais. Peça um novo ao suporte." No detalhe do restaurante, toque em **Gerar link do dono**. O link novo invalida os anteriores. Se o dono já tem senha, o link serve para redefini-la.

## 4. Implantar

A loja já responde no endereço durante a implantação, vazia: o restaurante nasce ativo.

1. No detalhe do restaurante, cartão **Suporte**, toque em **Entrar como suporte**.
2. Toque em **Abrir o admin** e entre com a **sua própria** senha. A faixa **Modo suporte** aparece no topo.
3. Configure, pelo menu:
   - **Loja > Unidades**: as unidades.
   - **Cardápio**: categorias e produtos (pizza inclusa).
   - **Loja > Horários**: o funcionamento.
   - **Loja > Aparência**: o visual da loja.
4. Ao terminar, toque em **Sair do suporte** na faixa. O admin volta ao login com o aviso "Você saiu do modo suporte." Também dá para sair pelo detalhe, no botão **Sair do suporte**.

Entrar e sair do suporte ficam na auditoria do restaurante. Revogar o operador também encerra o suporte (seção 1).

## 5. Acompanhar

Na lista, cada restaurante mostra o último pedido, os números do mês e os selos. No detalhe, o cartão **Situação** traz:

- **Último pedido**: hoje, ontem, há N dias ou nunca.
- **Pedidos no mês**: contados no fuso do restaurante.
- **Sem aceite no mês**: pedidos cancelados automaticamente porque ninguém os aceitou. Se sobe, ligue para o dono e veja quem está acompanhando o painel de pedidos.
- **Falhas do sistema (7 dias)**: eventos do sistema que falharam ao ser processados. Se sobe, avise quem mantém o sistema; veja `docs/operacao.md`.
- **Acesso do dono**: "Acesso pendente" ou "Ativo".
- **Suporte ativo**: quem está em modo suporte agora.

## 6. Suspender e reativar

**Suspender** (detalhe do restaurante, com confirmação): a loja sai do ar, igual a um endereço que nunca existiu, e a equipe perde o acesso ao admin. Quem tenta entrar vê "Esta conta está suspensa. Fale com o suporte." Os dados ficam guardados. Não dá para entrar como suporte em restaurante suspenso.

**Reativar**: a loja volta ao ar e a equipe volta a entrar no admin.

As duas ações ficam na auditoria.
