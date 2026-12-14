# Bootstrap de AWS, DNS, GitHub, Serverless e Neon

Passo a passo para o dono do projeto executar **à mão, uma única vez**, antes da T15b. Referências: spec 000, seções 5.1 e 13, e decisões 52–55 e 218.

Siga a ordem. Cada passo termina com **Como conferir** e uma caixa para marcar. Se uma conferência não der o resultado esperado, pare ali.

As telas e os planos desses serviços mudam. Os nomes de botões abaixo foram conferidos na documentação em 30/11/2026, quando possível; se um nome não bater, procure a opção equivalente e corrija este documento.

## Antes de começar

**Nada deste documento vira segredo no repositório.** Senhas, strings de conexão e chaves vão para o seu gerenciador de senhas e, depois, para o destino que o passo indicar. Não escreva neste arquivo IDs de conta nem e-mails reais.

Você vai precisar de:

- um gerenciador de senhas e um aplicativo ou chave de segurança para MFA;
- **um e-mail que nunca foi usado na AWS** (`<EMAIL-CONTA>`) e outro para os avisos de orçamento (`<EMAIL-ALERTA>`);
- **os domínios `eatwise.com.br` e `admineatwise.com.br` já registrados** no Registro.br (feito em 14/12/2026);
- um cartão de crédito para a AWS;
- **GitHub Pro ou Team**. Em repositório privado, o plano Free não tem environments com secrets nem restrição de branch;
- o terminal do devcontainer, que já tem `psql` 18 e `openssl`;
- a CLI do GitHub (`gh`) autenticada, só para o passo 4.1. Ela não vem no devcontainer.

**Custos.** Uma conta AWS no plano gratuito ("Free plan") **passa automaticamente para o plano pago** ao entrar numa Organization, o que o Identity Center faz (passo 2). Os créditos do plano gratuito expiram na hora e não há como voltar. Cada zona do Route 53 custa cerca de US$ 0,50 por mês. GitHub Pro ou Team é pago, e desligar a escala a zero no Neon (passo 8) exige plano pago.

Marcadores usados no texto:

| Marcador | O que é |
|---|---|
| `<ID-CONTA>` | ID de 12 dígitos da conta AWS |
| `<EMAIL-CONTA>` | e-mail da conta AWS |
| `<EMAIL-ALERTA>` | quem recebe o aviso de orçamento |
| `<VALOR-MENSAL>` | orçamento mensal, em dólares, definido por você |
| `<ORG>`, `<REPO>` | dono (usuário ou organização) e nome do repositório no GitHub |
| `<SUB-PREFIXO>` | começo da identificação OIDC do repositório (passo 4.1) |
| `<ORG-SERVERLESS>` | nome da organização no Serverless Framework |
| `<HOST-DIRETO>`, `<HOST-POOLER>` | hosts do Neon, sem e com `-pooler` |

---

## 1. Conta AWS

Você vai usar **uma conta AWS só**, nova, com o nome sugerido `eatwise`. Stage e produção ficam juntos nela, separados pelo nome dos recursos (decisão 218).

1. Crie a conta AWS com `<EMAIL-CONTA>` e o nome `eatwise`.
2. Ative o MFA no usuário root: menu da conta → **Security credentials** → **Multi-factor authentication (MFA)** → **Assign MFA device**. Não crie access key para o root.
3. Anote o ID da conta (12 dígitos) no gerenciador de senhas. Ele é o `<ID-CONTA>`.

Não crie contas filhas. A partir do passo 2, **não use mais o root**, a não ser que a AWS exija.

**Como conferir:** em **Security credentials**, a tela mostra um dispositivo MFA e nenhuma access key.

- [ ] Feito

## 2. IAM Identity Center

Faça na conta `eatwise`.

1. No seletor de região, escolha **South America (São Paulo)** `sa-east-1`. **A região do Identity Center não muda depois;** para trocar, é preciso apagar a instância e criar outra.
2. Abra **IAM Identity Center** → **Enable**. O console cria sozinho uma Organization de uma conta só, a própria `eatwise`. Isso é normal: não há contas filhas e você não precisa mexer nela. Se aparecer a escolha entre uma ou várias regiões, use uma só (**Single-Region instance**).
3. Em **Users** → **Add user**, crie o seu usuário. Aceite o convite que chega por e-mail e defina a senha.
4. Nas configurações de **Authentication** do Identity Center, exija MFA, e registre o seu dispositivo no primeiro acesso.
5. Crie o conjunto de permissões (**Permission sets** → **Create permission set**) a partir do predefinido **AdministratorAccess**:

   | Permissão | Para que serve |
   |---|---|
   | `AdministratorAccess` (gerenciada pela AWS) | O dono administra tudo na conta, sem usar o root |

6. Em **AWS accounts**, selecione `eatwise` → **Assign users or groups** → seu usuário → o conjunto acima → **Submit**.
7. Guarde a URL do **portal de acesso** (**AWS access portal URL**) no gerenciador de senhas.

**Como conferir:** numa janela anônima, abra o portal de acesso, entre com o seu usuário e o MFA. A conta `eatwise` aparece, e o console abre com o papel `AdministratorAccess`.

- [ ] Feito

## 3. Orçamento (AWS Budgets)

Entre pelo portal. É um orçamento só, para a conta toda.

1. Abra **Billing and Cost Management** → **Budgets** → **Create budget**.
2. Escolha **Use a template (simplified)** → **Monthly cost budget**.
3. Informe um nome (`eatwise-mensal`), o valor (`<VALOR-MENSAL>`) e o destinatário `<EMAIL-ALERTA>`.
4. Antes de criar, leia na tela em que percentuais o modelo avisa. Se quiser outros, use a opção personalizada (**Customize**).

O orçamento **avisa, mas não bloqueia gastos**.

> Se o console recusar o acesso à cobrança, entre como root e ative o acesso de usuários e papéis IAM às informações de cobrança (**Account** → **IAM user and role access to Billing information**).

**Como conferir:** **Budgets** lista `eatwise-mensal` com o valor definido, e o alerta mostra `<EMAIL-ALERTA>`.

- [ ] Feito

## 4. OIDC do GitHub

O GitHub Actions entra na AWS sem chave guardada: ele apresenta um token assinado, e o papel IAM só o aceita se o campo `sub` for exatamente o esperado.

### 4.1 Descobrir o `<SUB-PREFIXO>`

Repositórios criados depois de 15/07/2026 usam no `sub` um formato com IDs numéricos. **Não monte esse texto de cabeça;** pergunte ao GitHub:

```bash
gh api repos/<ORG>/<REPO>/actions/oidc/customization/sub
gh api repos/<ORG>/<REPO> --jq '{private, repo_id: .id, owner_id: .owner.id}'
```

Copie o campo `sub_claim_prefix` da primeira resposta: esse é o `<SUB-PREFIXO>`. O formato esperado é:

| `use_immutable_subject` | Formato do prefixo |
|---|---|
| `true` | `repo:<ORG>@<ID-DO-DONO>/<REPO>@<ID-DO-REPO>` |
| `false` | `repo:<ORG>/<REPO>` |

Os IDs da segunda resposta servem para conferir o prefixo. Se `sub_claim_prefix` não vier ou não bater com a tabela, pare. Se `use_default` vier `false`, o `sub` foi personalizado e as políticas abaixo não valem: pare também.

**Como conferir:** o prefixo começa com `repo:`, não tem `:ref:` nem `:environment:`, e os IDs, se houver, são os da segunda resposta. Em `private` aparece `true`.

- [ ] Feito

### 4.2 Provedor de identidade

Na conta `eatwise`: **IAM** → **Identity providers** → **Add provider** → **OpenID Connect**.

- **Provider URL:** `https://token.actions.githubusercontent.com`
- **Audience:** `sts.amazonaws.com`

Não é preciso informar thumbprint.

**Como conferir:** **Identity providers** lista `token.actions.githubusercontent.com` com a audience `sts.amazonaws.com`. É um provedor só, para os três papéis.

- [ ] Feito

### 4.3 Papéis

São três papéis. Para cada um: **IAM** → **Roles** → **Create role** → **Custom trust policy**, cole a política, avance sem anexar permissões, dê o nome e crie. Depois, no papel, **Add permissions** → **Create inline policy** → aba **JSON**.

Use sempre `StringEquals`. **Nunca** use `StringLike` com `*` no `sub`.

| Papel | Quem pode assumir |
|---|---|
| `github-deploy-stage` | job com `environment: stage` |
| `github-deploy-prod` | job com `environment: production` |
| `github-artifacts` | job da branch `main`, **sem** environment |

Quando um job declara um environment, o `sub` passa a terminar em `:environment:<nome>` e deixa de citar a branch. Por isso os papéis de deploy usam o environment, e a limitação à `main` é feita no GitHub (passo 6). O job que envia os artefatos não pode declarar environment.

**Trust policy de `github-deploy-stage`:**

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::<ID-CONTA>:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "<SUB-PREFIXO>:environment:stage"
        }
      }
    }
  ]
}
```

| Permissão (trust) | Para que serve |
|---|---|
| `sts:AssumeRoleWithWebIdentity` | Deixa o job de deploy de stage receber credenciais temporárias |

**Trust policy de `github-deploy-prod`:** a mesma, trocando o `sub` por `<SUB-PREFIXO>:environment:production`.

| Permissão (trust) | Para que serve |
|---|---|
| `sts:AssumeRoleWithWebIdentity` | Deixa o job de deploy de produção receber credenciais temporárias |

**Trust policy de `github-artifacts`:** a mesma, com o `sub` `<SUB-PREFIXO>:ref:refs/heads/main`.

| Permissão (trust) | Para que serve |
|---|---|
| `sts:AssumeRoleWithWebIdentity` | Deixa o job de build da `main` receber credenciais para enviar os artefatos |

**Permissões dos dois papéis `github-deploy-stage` e `github-deploy-prod`** (política inline `foodflow-deploy-amplo`):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "cloudformation:*",
        "lambda:*",
        "apigateway:*",
        "iam:*",
        "logs:*",
        "events:*",
        "scheduler:*",
        "s3:*",
        "cloudfront:*",
        "acm:*",
        "route53:*",
        "ssm:GetParameter",
        "ssm:GetParameters",
        "ssm:GetParametersByPath",
        "ssm:PutParameter",
        "kms:Decrypt"
      ],
      "Resource": "*"
    }
  ]
}
```

| Permissão | Para que serve |
|---|---|
| `cloudformation:*` | O Serverless cria e atualiza cada serviço como uma stack |
| `lambda:*` | Criar e atualizar os Lambdas da API e do worker |
| `apigateway:*` | Criar e atualizar o HTTP API |
| `iam:*` | Criar os papéis de execução dos Lambdas e entregá-los a eles |
| `logs:*` | Criar os grupos de log dos Lambdas e do API Gateway |
| `events:*` | Agendar a varredura do worker (regra do EventBridge) |
| `scheduler:*` | Agendar a varredura, se a infra usar o EventBridge Scheduler |
| `s3:*` | Bucket de deploy do Serverless, buckets dos fronts e artefatos do SHA |
| `cloudfront:*` | Distribuições, funções, políticas de origem e invalidação de cache |
| `acm:*` | Certificados do CloudFront (em `us-east-1`) |
| `route53:*` | Registros de DNS da validação dos certificados e dos domínios |
| `ssm:GetParameter` | Ler os parâmetros da aplicação e o do bucket de deploy do Serverless |
| `ssm:GetParameters` | Resolver vários parâmetros de uma vez no deploy |
| `ssm:GetParametersByPath` | Ler os parâmetros pelo caminho `/foodflow/<stage>/` |
| `ssm:PutParameter` | No primeiro deploy, o Serverless grava onde fica o bucket de deploy |
| `kms:Decrypt` | Ler os parâmetros `SecureString` |

> ⚠️ **Esta política é ampla de propósito, e `iam:*` a torna na prática equivalente a administrador.** Quem conseguir rodar um job num environment liberado controla a conta. Restrinja depois do primeiro deploy (seção "Depois do primeiro deploy").
>
> Se o deploy da T15b falhar com `AccessDenied`, acrescente só a ação que faltou e uma linha nesta tabela.

**Permissões de `github-artifacts`** (política inline `foodflow-artifacts-upload`):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::foodflow-artifacts/*"
    }
  ]
}
```

| Permissão | Para que serve |
|---|---|
| `s3:PutObject` | Enviar `<sha>/api.zip` e os demais artefatos; não lê, não lista e não apaga |

O bucket nasce na T15b; a política pode ser criada antes dele. Nomes de bucket são únicos em toda a AWS: se `foodflow-artifacts` estiver ocupado, a T15b escolhe outro e esta política muda junto.

**Como conferir:** existem os três papéis: `github-deploy-stage`, `github-deploy-prod` e `github-artifacts`. Em **Trust relationships**, cada `sub` está completo, sem `*` e sem marcador sobrando. `github-artifacts` tem uma única permissão, `s3:PutObject`. O teste de verdade só acontece no primeiro workflow da T15b.

- [ ] `github-deploy-stage`
- [ ] `github-deploy-prod`
- [ ] `github-artifacts`

## 5. DNS: Route 53 e Registro.br

Você registrou dois domínios no Registro.br. Aqui, a AWS passa a responder por eles. São duas zonas, uma para cada domínio, na conta `eatwise`:

| Domínio | Para que serve |
|---|---|
| `eatwise.com.br` | página comercial, painel e lojas dos restaurantes |
| `admineatwise.com.br` | plataforma (uso interno) |

> Cada zona custa cerca de US$ 0,50 por mês, mais as consultas.

### 5.1 Criar as zonas

Entre pelo portal e faça **uma vez para cada domínio**:

1. Abra **Route 53** → **Hosted zones** → **Create hosted zone**.
2. Em **Domain name**, escreva o domínio (por exemplo, `eatwise.com.br`).
3. Em **Type**, deixe **Public hosted zone**.
4. Clique em **Create hosted zone**.
5. Abra a zona criada. Na lista de registros, ache a linha do tipo **NS**. Ela tem **4 servidores**, um por linha (algo como `ns-123.awsdns-45.org`).
6. Anote os 4 no gerenciador de senhas, **sem o ponto final**.

**Como conferir:** **Hosted zones** lista as duas zonas como **Public**, e cada uma tem um registro NS com 4 servidores anotados.

- [ ] Zona `eatwise.com.br`
- [ ] Zona `admineatwise.com.br`

### 5.2 Trocar os servidores no Registro.br

Faça **uma vez para cada domínio**:

1. Entre em `registro.br` e abra o domínio.
2. Vá em **DNS** → **Alterar servidores DNS**.
3. Apague os servidores que estão lá e cole os 4 da zona do mesmo domínio. Cuidado para não misturar os servidores das duas zonas.
4. Salve.

A mudança pode levar **horas** para valer em toda a internet.

**Como conferir:** no terminal do devcontainer, rode os dois comandos abaixo. Cada um deve mostrar 4 servidores com `awsdns` no nome, os mesmos que você anotou. Se ainda aparecerem os servidores antigos, espere e repita mais tarde.

```bash
node -e "require('node:dns').promises.resolveNs('eatwise.com.br').then(console.log)"
node -e "require('node:dns').promises.resolveNs('admineatwise.com.br').then(console.log)"
```

O devcontainer não tem o `dig`. Fora dele, `dig NS eatwise.com.br +short` dá o mesmo resultado.

- [ ] `eatwise.com.br` respondendo com `awsdns`
- [ ] `admineatwise.com.br` respondendo com `awsdns`

Os registros dentro das zonas (lojas, painel, certificados) são criados pela T15b.

## 6. GitHub

O repositório continua **privado**. Nos planos Pro e Team, repositório privado não tem aprovação obrigatória (*required reviewers*). Em produção, a trava é: o deploy é manual, com o SHA informado, e o environment só aceita a `main`.

1. **Settings** → **Environments** → **New environment**. Crie `stage` e `production`, com esses nomes exatos: eles fazem parte do `sub` do passo 4.
2. Em cada um, em **Deployment branches and tags**, escolha **Selected branches and tags** e adicione só a branch `main`. **Sem essa regra, um workflow de qualquer branch assume o papel de deploy.**
3. Recomendado, porque agora quase tudo depende da `main`: em **Settings** → **Branches** (ou **Rules** → **Rulesets**), proteja a `main` exigindo pull request e o CI verde, e bloqueando force push.
4. Os secrets são preenchidos depois, quando os valores existirem:

   | Secret | Onde fica | Preenchido no |
   |---|---|---|
   | `SERVERLESS_ACCESS_KEY` | repositório (**Settings** → **Secrets and variables** → **Actions**) | passo 7 |
   | `DATABASE_URL_DIRECT` | environment `stage` e environment `production`, um valor em cada | passo 9 |

   Não crie um `DATABASE_URL_DIRECT` no nível do repositório: ele ficaria visível a qualquer branch.

**Como conferir:** os dois environments existem, e cada um mostra só `main` nas branches permitidas.

- [ ] Environments criados e limitados à `main`
- [ ] `main` protegida (recomendado)

## 7. Serverless Framework

A versão 4 exige autenticação. Segundo os termos conferidos em fontes secundárias, o uso é gratuito para organizações com receita anual de até US$ 2 milhões; confirme na página de preços ao criar a conta.

1. Crie a conta em `https://app.serverless.com` e a organização `<ORG-SERVERLESS>`.
2. Em **Settings** → **Access Keys**, crie uma chave para o CI.
3. Copie-a direto para o secret `SERVERLESS_ACCESS_KEY` do repositório (passo 6) e guarde uma cópia no gerenciador de senhas.

**Como conferir:** a chave aparece na lista do Serverless, e `SERVERLESS_ACCESS_KEY` aparece nos secrets do repositório.

- [ ] Feito

## 8. Projetos no Neon

Crie dois projetos: `foodflow-stage` e `foodflow-prod`.

1. No console do Neon → **New Project**.
2. **Project name:** o nome do projeto.
3. **Region:** AWS South America (São Paulo), `aws-sa-east-1`. **A região não muda depois.**
4. Em **Services** → **Postgres database**, escolha a **Postgres version 18**.

   > **Se a região não oferecer a versão 18, pare antes de criar.** Volte à spec: a decisão é cair para a 17 nos três lugares (devcontainer, CI e Neon).
5. Deixe os outros serviços (Neon Auth e afins) desligados. Crie o projeto com o nome de banco padrão (`neondb`).
6. **Só em prod:** se o plano permitir, desligue a escala a zero. No plano Free ela não pode ser desligada; nos pagos, pode. Altere o compute que já existe: abra a branch → **Computes** → **Edit** → desligue **Scale to zero** → salve. (A opção em **Settings** só vale para computes criados depois.)
7. Em stage, deixe a escala a zero ligada.

**Como conferir:** em cada projeto, no **SQL Editor**, `show server_version;` responde `18.x`, e a região mostrada é `aws-sa-east-1`. Em prod, o compute aparece com a escala a zero desligada, ou você anotou que o plano não permite.

- [ ] `foodflow-stage` criado
- [ ] `foodflow-prod` criado

## 9. Papéis do banco

Faça tudo **uma vez para stage e outra para prod**, com senhas diferentes.

> ⚠️ **Nunca crie `foodflow_owner` ou `foodflow_app` pelo console, pela API ou pela CLI do Neon.** Papéis criados assim entram no `neon_superuser`, que tem `BYPASSRLS` e passa por cima do isolamento entre empresas.

### 9.1 Senhas

Gere duas senhas, no terminal do devcontainer, e guarde-as no gerenciador:

```bash
printf 'Ff-%s\n' "$(openssl rand -hex 24)"
```

O formato não tem caracteres que quebrem uma string de conexão. Se o Neon recusar a senha como fraca, gere outra.

### 9.2 Rodar o bootstrap

No Neon, clique em **Connect**, escolha o papel `neondb_owner`, **desligue Connection pooling** e anote o `<HOST-DIRETO>` e a senha do `neondb_owner`.

Na raiz do repositório, com a `main` atualizada, no terminal do devcontainer. O `read -rs` não mostra o que você digita nem grava no histórico:

```bash
read -rsp 'Senha do neondb_owner: ' PGPASSWORD; echo
read -rsp 'Nova senha do foodflow_owner: ' OWNER_PW; echo
read -rsp 'Nova senha do foodflow_app: ' APP_PW; echo
export PGPASSWORD

psql "host=<HOST-DIRETO> dbname=neondb user=neondb_owner sslmode=verify-full sslrootcert=system" \
  -v ON_ERROR_STOP=1 --single-transaction \
  -v owner_password="$OWNER_PW" -v app_password="$APP_PW" \
  -f packages/db/bootstrap.sql
```

A saída esperada é `CREATE ROLE` (duas vezes), `REVOKE` e `GRANT` (duas vezes), **sem nenhum `WARNING`**. Com `--single-transaction`, um erro desfaz tudo. Se aparecer um erro de permissão, pare e não contorne criando os papéis pelo console.

O script roda **uma vez por banco**: numa segunda execução ele falha porque os papéis já existem.

### 9.3 Conferir

Com o mesmo terminal aberto:

```bash
psql "host=<HOST-DIRETO> dbname=neondb user=neondb_owner sslmode=verify-full sslrootcert=system" <<'SQL'
select rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb
from pg_roles where rolname like 'foodflow\_%' order by rolname;

select membro.rolname as membro, grupo.rolname as grupo
from pg_auth_members m
join pg_roles membro on membro.oid = m.member
join pg_roles grupo on grupo.oid = m.roleid
where membro.rolname like 'foodflow\_%';

select papel,
       pg_has_role(papel, 'neon_superuser', 'MEMBER') as no_neon_superuser,
       has_schema_privilege(papel, 'public', 'USAGE') as usa,
       has_schema_privilege(papel, 'public', 'CREATE') as cria
from unnest(array['foodflow_owner', 'foodflow_app']) as papel;
SQL
```

**Como conferir:**

1. A primeira consulta traz os dois papéis, com as quatro colunas em `f`. **`rolbypassrls` precisa ser `f`.**
2. A segunda não traz **nenhuma linha**: os papéis não são membros de nada.
3. A terceira:

   | `papel` | `no_neon_superuser` | `usa` | `cria` |
   |---|---|---|---|
   | `foodflow_owner` | `f` | `t` | `t` |
   | `foodflow_app` | `f` | `t` | `f` |

Qualquer diferença: pare. Não siga para o deploy.

- [ ] Stage conferido
- [ ] Prod conferido

### 9.4 Strings de conexão

Cada ambiente tem duas. Monte-as no gerenciador de senhas, **terminando só em `?sslmode=require`**. Se copiar do botão **Connect**, apague o `&channel_binding=require` e troque o usuário e a senha.

| Nome | Formato | Destino |
|---|---|---|
| `DATABASE_URL` | `postgresql://foodflow_app:<SENHA-APP>@<HOST-POOLER>/neondb?sslmode=require` | SSM (passo 10) |
| `DATABASE_URL_DIRECT` | `postgresql://foodflow_owner:<SENHA-OWNER>@<HOST-DIRETO>/neondb?sslmode=require` | secret do environment no GitHub |

O `<HOST-POOLER>` é o `<HOST-DIRETO>` com `-pooler` no fim do primeiro trecho do nome. É o host que o console mostra com **Connection pooling** ligado.

Salve a `DATABASE_URL_DIRECT` de stage no environment `stage`, e a de prod no environment `production`.

Para testar as duas conexões, informe a senha quando o `psql` pedir (assim ela não vai para o histórico):

```bash
unset PGPASSWORD OWNER_PW APP_PW
psql "host=<HOST-POOLER> dbname=neondb user=foodflow_app sslmode=require" -c 'select current_user;'
psql "host=<HOST-DIRETO> dbname=neondb user=foodflow_owner sslmode=require" -c 'select current_user;'
```

**Como conferir:** os comandos respondem `foodflow_app` e `foodflow_owner`. Cada environment do GitHub lista o secret `DATABASE_URL_DIRECT`.

Não rode migrations à mão: quem as aplica é o workflow da T15b.

- [ ] Stage: conexões testadas e secret salvo
- [ ] Prod: conexões testadas e secret salvo

## 10. SSM Parameter Store

Na conta `eatwise`, com a região **`sa-east-1`** selecionada: **Systems Manager** → **Parameter Store** → **Create parameter**. Use o tier **Standard**; nos `SecureString`, a chave KMS padrão (`alias/aws/ssm`).

O caminho é `/foodflow/<stage>/<NOME>`, em que `<stage>` é `stage` ou `prod`.

| Nome | Tipo | Valor agora |
|---|---|---|
| `/foodflow/<stage>/DATABASE_URL` | `SecureString` | a `DATABASE_URL` do ambiente (pooler, `foodflow_app`) |
| `/foodflow/<stage>/ORIGIN_SECRET` | `SecureString` | saída de `openssl rand -base64 32`, **diferente em stage e em prod** |
| `/foodflow/<stage>/SESSION_COOKIE_NAME` | `String` | `__Host-ff_session` |
| `/foodflow/<stage>/ALLOWED_ORIGINS` | `String` | `PENDENTE-T15B` |
| `/foodflow/<stage>/WORKER_FUNCTION_NAME` | `String` | `PENDENTE-T15B` |

`ALLOWED_ORIGINS` depende do domínio (`painel.eatwise.com.br` e as lojas), e `WORKER_FUNCTION_NAME` do nome da função que a T15b cria. O marcador é inválido de propósito em `ALLOWED_ORIGINS`: a API se recusa a iniciar enquanto ele estiver lá.

A API também usa `APP_ENV`, `SESSION_COOKIE_SECURE`, `STORE_BASE_DOMAIN` e `ADMIN_URL` (a origem do admin, que monta o link de primeiro acesso). Eles não são segredos nem ficam no SSM: a T15b os define nos parâmetros do Serverless.

**Plataforma:** a origem `admineatwise.com.br` (decisão 147, fora do `STORE_BASE_DOMAIN`) entra no `ALLOWED_ORIGINS` com o valor `platform`, e na CSP do ambiente, quando a plataforma for ao ar.

**Como conferir:** entrando pelo portal, abra o **CloudShell** em `sa-east-1` e rode (com `stage` ou `prod`). O comando mostra nomes e tipos, **sem os valores**:

```bash
aws ssm get-parameters-by-path --path /foodflow/stage/ \
  --query 'Parameters[].[Name,Type]' --output table
```

Aparecem os cinco nomes da tabela, com os tipos certos, e nenhum parâmetro do outro ambiente.

- [ ] Stage
- [ ] Prod

---

## O que guardar para a T15b

Nada disto é senha, mas **não vai para o repositório**. Deixe no gerenciador de senhas:

- ID da conta (`<ID-CONTA>`);
- os 4 servidores NS de cada zona do Route 53;
- ARNs dos três papéis;
- `<SUB-PREFIXO>`;
- `<ORG-SERVERLESS>`;
- versão do Postgres e região dos dois projetos Neon, e se a escala a zero ficou desligada em prod.

As zonas de DNS são criadas na seção "DNS: Route 53 e Registro.br". Os registros e os certificados são da T15b.

## Depois do primeiro deploy

A política `foodflow-deploy-amplo` é provisória.

- [ ] Depois do primeiro deploy bem-sucedido (stage), levante no **CloudTrail** as ações que os papéis `github-deploy-stage` e `github-deploy-prod` usaram. O **IAM Access Analyzer** consegue gerar uma política a partir desse histórico. Considere os eventos de `us-east-1`, onde ficam os certificados e aparecem as chamadas de serviços globais como IAM, CloudFront e Route 53.
- [ ] Troque `*` por ações e recursos específicos, começando por `iam:*`.
- [ ] Rode um deploy completo com a política restrita em stage, e só então aplique-a em prod.

Se um workflow falhar com `Not authorized to perform sts:AssumeRoleWithWebIdentity`, procure o evento `AssumeRoleWithWebIdentity` no CloudTrail e compare o `sub` recebido com o da trust policy.
