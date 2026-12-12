# Domínio: plataforma

O que a base do FoodFlow faz **hoje**: empresas, unidades, contas, permissões, sessões e outbox. Foi conferido no código. Onde ele difere da [spec 000](../specs/000-base-ponta-a-ponta.md), este documento segue o código.

O sistema roda **só em ambiente local e no CI**. Não há deploy (decisão 62): o código do Lambda existe, mas não há pasta `infra/` nem workflows de deploy. Para criar um módulo, veja o [guia](../guides/novo-modulo.md). O cardápio tem [documento próprio](cardapio.md), e o pedido também ([pedidos](pedidos.md)). Veja também o [banco de dados](../database.md), as [integrações](../integracoes.md) e a [operação](../operacao.md).

## As partes

| Parte | O que é |
|---|---|
| `apps/api` | API em Hono, sob `/api`. A montagem é em `apps/api/src/app.ts` |
| `apps/admin` | Painel da equipe (porta 9000): login, escolha de empresa e unidades |
| `apps/loja` | Loja pública (porta 9002): o endereço decide o restaurante |
| `apps/platform` | App dos operadores (porta 9100, em `127.0.0.1`): restaurantes, convite do dono e auditoria |
| `packages/contracts` | Schemas Zod, erros, papéis e permissões, usados pela API e pelos fronts |
| `packages/api-client` | A única forma de os fronts chamarem a API |
| `packages/db` | Migrations em SQL, schema e tipos gerados |
| `packages/menu-pricing` | Cálculo do preço do item do cardápio |
| `e2e` | Testes de ponta a ponta com Playwright |

Quem pode importar o quê está em `.dependency-cruiser.cjs`, conferido no CI. Não existe app da cozinha (KDS): o valor `kds` já é aceito como app de sessão, mas nada o usa.

## App da plataforma

`apps/platform` é Quasar puro, sem o kit nem o tema do admin (decisão 156), com sessão própria (`platform`) e só chama `/api/platform/*` e o login. O operador é criado por `npm run platform:operator-add` e revogado por `npm run platform:operator-revoke`; não há cadastro pela tela. A revogação desliga também os vínculos `support` ativos do operador, em todos os restaurantes (inclusive os suspensos), e grava `support.leave` com `reason: operator.revoke` em cada um; a saída diz quantos foram. Os vínculos saem antes da linha em `platform_operators`, para que rodar o comando de novo termine o serviço se ele falhar no meio (`disableSupportOfAccount`, em `apps/api/src/modules/platform-admin/platform-admin.service.ts`). O roteiro do operador está em `docs/guides/implantacao.md`. Em dev, o `dev:seed` cria o `operador@foodflow.test`, com a senha das contas de desenvolvimento. As telas: login, lista com busca, cadastro, e detalhe com edição, suspender e reativar, gerar link do dono e auditoria. O link do dono aparece só na resposta que o criou, na memória da tela: não vai para store, `localStorage` nem log. O "Abrir loja" usa o `storeUrl` da API: https em stage e prod, e em local com a porta 9002 da loja (`LOCAL_STORE_PORT`, em `apps/api/src/modules/platform-admin/platform-admin.mapper.ts`). A sugestão de slug, a mensagem do WhatsApp e o texto da auditoria estão em `apps/platform/src/tenants/`. Cada restaurante traz a **situação** (`situation`, na lista, no detalhe e nas respostas de mudança), calculada na hora, um `withTenant` por restaurante (`apps/api/src/modules/platform-admin/platform-admin.situation.ts`): último pedido, pedidos no mês e cancelados sem aceite no mês (função `ordersSituation` do módulo `orders`; mês no fuso do tenant), falhas do outbox em 7 dias (`dead` ou `attempts > 0`), acesso do dono (`pending` sem senha) e operadores com a membership `support` ativa. A lista mostra os números e os selos "Acesso pendente" e "Suporte ativo"; o detalhe tem o cartão "Situação" (textos em `apps/platform/src/tenants/situation-text.ts`).

**Criação do restaurante.** A unidade nasce junto, na mesma transação do tenant, do domínio e do vínculo do dono (`insertFirstUnit`, do módulo `units`): nome do restaurante, sem telefone, endereço nem `unit_settings`. Vale para a plataforma, o `tenant:create` e o `dev:seed`.

**Suporte.** No detalhe, "Entrar como suporte" cria (ou reativa) a membership `support` da conta do operador no restaurante, com escopo de todas as unidades e as permissões do dono (decisões 149, 152 e 157). Ele entra no admin com a própria senha, numa sessão `admin` comum, e vê a faixa "Modo suporte". Sair, pelo detalhe (`DELETE /platform/tenants/:id/support`) ou pela faixa (`POST /staff/support/leave`, só com o papel `support`), deixa a membership `disabled`, e o acesso cai na requisição seguinte. Entrar e sair gravam `support.enter` e `support.leave` na auditoria, na mesma transação. Conta que já é da equipe recebe `409 already_member`; restaurante suspenso, `409 invalid_status`. O papel `support` não aparece em seletor: `ASSIGNABLE_ROLES` o deixa de fora.

## Empresas, unidades e contas

| Conceito | Tabela | Alcance |
|---|---|---|
| Empresa (tenant) | `tenants`, com `status` `active` ou `suspended` | global |
| Endereço da loja | `tenant_domains` | global |
| Conta (e-mail e senha) | `accounts` | global: uma conta pode ser membro de várias empresas |
| Membro | `tenant_memberships`: papel e `status` | da empresa |
| Unidade | `units` | da empresa |
| Unidades do membro | `membership_units` | da empresa |

- Uma empresa nasce pela linha de comando (`npm run tenant:create`, em `apps/api/src/cli/tenant-create.ts`), com o endereço `<slug>.<STORE_BASE_DOMAIN>` e o dono. Um e-mail já cadastrado reaproveita a conta, sem mudar a senha.
- **Não há** telas nem rotas para convidar, alterar ou desativar membros, suspender empresa ou recuperar senha. Os outros membros do ambiente local vêm do `npm run dev:seed`.
- A unidade nasce fechada. Abrir e fechar é um interruptor: repetir não gera evento e não muda o `version`. O `version` protege nome, telefone e endereço.

## Isolamento entre empresas

São quatro camadas:

1. **Contexto de tenant:** vem da sessão (equipe) ou do endereço da loja (visitante), nunca de um campo escolhido pelo cliente na requisição.
2. **Autorização:** permissão na rota e escopo de unidade no service.
3. **Tipos:** repositório de tabela de tenant exige um `TenantTx` e ainda filtra por `tenant_id`. O ESLint proíbe converter um valor para esse tipo.
4. **RLS no Postgres**, forçado, com `app.tenant_id` valendo só dentro da transação. Sem tenant definido, não aparece nenhuma linha.

| Escopo de transação | Arquivo | Quem usa |
|---|---|---|
| `withTenant` | `apps/api/src/platform/db/with-tenant.ts` | os casos de uso |
| `withAccount` | `apps/api/src/platform/db/with-account.ts` | só o login, para listar as empresas da conta |
| `bindTenant` | `apps/api/src/platform/outbox/tenant-tx.ts` | só o worker |

As tabelas sem RLS estão em `packages/db/global-tables.txt`, cada uma com o motivo. Elas têm repositórios próprios, como os de `apps/api/src/platform/db/global-repos/tenants.repo.ts`.

**Cuidado:** o pool tem uma conexão. Dentro de uma transação, consulte só pelo `tx`; uma consulta por fora trava até o timeout de 5 s.

O banco tem dois papéis: `foodflow_owner` roda as migrations, e `foodflow_app`, a API, sem poder ignorar o RLS. Os guardrails de `packages/db/__tests__/guardrails.test.ts` conferem isso em toda tabela, inclusive nas novas.

## Papéis e permissões

Definidos em `packages/contracts/src/authz.ts`, que a API usa para autorizar e o admin, para esconder botões.

| Permissão | owner | manager | attendant | kitchen | courier |
|---|---|---|---|---|---|
| `units.read` | sim | sim | sim | sim | não |
| `units.create` | não | não | não | não | não |
| `units.update` | sim | sim | não | não | não |
| `units.toggle_open` | sim | sim | sim | não | não |

`units.create` não tem papel (spec 014, decisão 181): a unidade nasce com o tenant e `POST /staff/units` responde `403` a todos.

O papel `support` (só a plataforma o cria) tem as mesmas permissões do dono. O dono e o suporte alcançam todas as unidades; os demais, só as de `membership_units`. Recurso de outra empresa ou fora do escopo responde `404`; `403` é falta de permissão.

## Sessão e login

- Rotas em `apps/api/src/platform/auth/auth.routes.ts`: entrar, escolher a empresa, consultar a sessão e sair.
- O token é aleatório e fica só no cookie; o banco guarda o hash dele. A sessão vale 30 dias, sem renovação. A empresa ativa fica na sessão.
- Login pelo admin de quem só tem vínculo com restaurante suspenso responde `403 tenant_suspended`, sem criar sessão. Com outra membership ativa, entra normal.
- Senha com scrypt do Node. Conta inexistente gasta o mesmo tempo que senha errada.
- Limite de tentativas (`apps/api/src/platform/auth/throttle.ts`): 5 em 15 min por e-mail e IP, 30 por hora por e-mail e 50 por hora por IP. A tentativa é cobrada antes de conferir a senha. Não há bloqueio de conta.
- Escritas em rotas de sessão exigem `Origin` conhecido e corpo JSON (`apps/api/src/platform/http/middlewares/origin-guard.ts`).

## API

| Prefixo | Quem acessa | Passa por |
|---|---|---|
| `/api/health` | qualquer um | só os middlewares gerais |
| `/api/public/*` | visitante | só os middlewares gerais |
| `/api/public/stores/by-host/:host/orders` | visitante (o pedido) | `no-store` e `storeOriginGuard` (o `Origin` tem de ser o `:host`; `Content-Type` JSON) |
| `/api/auth/*` | login e sessão | origem e, em parte das rotas, sessão |
| `/api/staff/*` | equipe | origem, sessão e empresa ativa |

- Toda rota é registrada por `apps/api/src/platform/http/route.ts`, que exige `permission` ou `public`, valida a entrada com Zod e checa a permissão **antes** de validar. Um teste reprova rota fora desse caminho.
- O mesmo arquivo recusa com `400` um body com byte nulo, que o Postgres não guarda. O `version` de uma edição usa o `inputVersion` de `packages/contracts/src/version.ts`, que tem o teto do `integer`.
- Erros têm um formato só, com os códigos de `packages/contracts/src/errors.ts`.
- `/api/staff/*` e `/api/auth/*` respondem com `no-store`. As leituras públicas, quando dão certo, com `max-age=10`. A área pública tem dois `POST`: a cotação do cardápio, que não grava nada (decisão 60), e o pedido, que grava, sempre com `no-store` (decisão 104, ADR-002). O pedido tem o `storeOriginGuard`, o limite de 20 por hora por IP e 10 por hora por telefone, e a idempotência: a mesma `idempotencyKey` com o mesmo token devolve o pedido (`200`), com outro token, `403`.
- Os logs são JSON, com o id da requisição. Campos de senha, token e cookie são ocultados.
- A configuração é validada na partida (`apps/api/src/platform/config.ts`). Em `stage` e `prod`, `ORIGIN_SECRET` é obrigatório.

## Outbox e worker

- `outbox.append` (`apps/api/src/platform/outbox/append.ts`) grava o evento na mesma transação do fato.
- Depois do commit, a API dispara o worker, no máximo uma vez por requisição. No ambiente local, ele roda no mesmo processo, e uma varredura passa a cada 30 s. A varredura também limpa o limite de tentativas vencido.
- Um evento por transação. Se o handler falha, o que ele gravou é desfeito, e a espera dobra a cada tentativa, de 10 s até 1 h. Na oitava falha, o evento fica `dead`; **não há** ferramenta para reprocessá-lo.
- A entrega é "pelo menos uma vez": todo handler precisa ser idempotente.
- Três handlers: `unit.status_changed` só registra no log; `order.auto_cancel_due` cancela o pedido que continua `pending` (módulo `orders`, `autoCancelDue`; idempotente); `image.discarded` apaga a imagem antiga do armazenamento (idempotente, e recusa chave de outro tenant). `createHandlers(logger, clock, imageStorage)`. Veja [aparência](aparencia.md).

## Testes e CI

Os testes usam um Postgres real, com o papel `foodflow_app`, num banco só deles: o `foodflow_test`, recriado a cada execução com todas as migrations (`packages/db/testing/global-setup.ts`). O E2E usa o `foodflow_e2e`, criado pelo mesmo código (`packages/db/testing/databases.ts`). Nenhum dos dois toca o banco de desenvolvimento, então a API local pode ficar ligada durante o `npm test`.

- Só os projetos `db` e `api` precisam de banco. Eles criam o deles com o administrador do Postgres local; fora do devcontainer e do CI, informe-o em `TEST_ADMIN_DATABASE_URL`.
- O E2E sobe também a plataforma, em `http://127.0.0.1:9100` (host diferente do admin, para os cookies não se misturarem). O `e2e/tests/plataforma.spec.ts` (E8, P15) percorre a 010: o operador cadastra o restaurante, o dono define a senha pelo link e entra, o operador implanta como suporte e sai, e a suspensão tira a loja do ar e bloqueia o login do dono.
- Duas execuções ao mesmo tempo não se atrapalham: a segunda espera a primeira terminar.

O CI (`.github/workflows/ci.yml`) roda, em todo PR e na `main`: typecheck, lint, formato, dependências, squawk, migrations com conferência do schema e dos tipos, testes, build e os testes de ponta a ponta.

## Dados de desenvolvimento

`npm run dev:seed` cria `forno-alto` e `nonna-verde`, com unidades **fechadas** e o cardápio de demonstração. Ele só roda em ambiente `local` ou `test` e não altera nada se o `forno-alto` já existe. Ao fim, em qualquer caso, apaga as imagens **temporárias** (`incoming`) que ninguém confirmou, na pasta de `IMAGE_DISK_DIR` (por padrão, a pasta `.uploads` da API). As imagens finais ficam.
