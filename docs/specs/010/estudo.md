# Spec 010 — Admin da plataforma · estudo do módulo

> Sessão de estudo (decisão 98), 09/12/2026. É a entrada da spec 010, não a spec.
> Conferido contra a `main` em `25b499c`. Decisões tomadas: 146 a 151 (seção 6). As propostas A a N (seção 5) são confirmadas na spec.

## 1. De onde vem

- **Escopo da v1** (`produto-v1.md`, 5.3): cadastrar o restaurante, criar o primeiro usuário, marcar o plano e o modelo da loja (Standard ou Custom), ativar e suspender, ver a situação de cada cliente.
- **Implantação** (`produto-v1.md`, seção 8): é feita por nós, pelo admin da plataforma. Inclui o cadastro do cardápio e a configuração da loja do cliente.
- **Hoje:** os tenants nascem pelo CLI `tenant:create` (decisão 51) e pelo `dev:seed`.
- **Decisão 17** (proposta): previa "acesso de suporte por impersonação auditada". A 010 escolhe outro caminho (decisão 149).

## 2. Como funciona (rascunho da seção da spec)

1. A plataforma é um app à parte, num endereço próprio, fora do domínio das lojas. Só os operadores (nós) entram.
2. O operador cadastra o restaurante: nome, slug (que vira o endereço da loja), plano, modelo da loja, e o nome e o e-mail do dono.
3. O sistema cria tudo de uma vez: o restaurante, o endereço da loja, a conta do dono e o vínculo de dono. Ou cria tudo, ou nada.
4. A tela mostra um link de uso único, que vale 72 horas. O operador manda o link ao dono pelo WhatsApp. O dono abre e define a senha. Ninguém além dele a conhece.
5. Para a implantação, o operador clica em "entrar como suporte". A conta dele ganha um vínculo de suporte com o restaurante, visível e removível, e ele usa o admin normal. Terminada a implantação, o vínculo é retirado.
6. O operador pode suspender e reativar. Suspenso, a loja some (responde como inexistente) e a equipe não entra no admin.
7. A lista mostra a situação de cada restaurante: último pedido, pedidos no mês, pedidos cancelados porque ninguém aceitou e falhas do sistema.

## 3. O que já existe e a 010 reaproveita

| Peça | Onde | Uso na 010 |
|---|---|---|
| `tenants.status` (`active`/`suspended`) | migration `platform_globals` | Suspender e reativar. Nada a criar no banco |
| Loja suspensa responde 404 | `platform/http/public-tenant.ts` | Já pronto |
| Login não lista empresa suspensa; admin perde o acesso na hora | `memberships.repo.ts`, `resolveTenantAccess` (checa a cada requisição) | Já pronto |
| Criação de empresa + domínio + dono | `cli/tenant-create.ts` (`createTenantWithOwner`) | A regra de slug e o reaproveitamento de conta existente. Vira serviço da API |
| Tabelas globais sem RLS | `tenants`, `tenant_domains`, `accounts`, `sessions`, `outbox_events` | Lista de restaurantes e falhas do outbox sem furar a RLS |
| `withTenant({ tenantId, accountId: null })` | `platform/db/with-tenant.ts` | Ler pedidos de cada restaurante dentro da RLS, um por vez |
| Sessão por app, decidida pela origem | `config.allowedOrigins`, `auth.routes.ts` (login) | Novo app `platform` no mapa de origens |
| Cancelamento automático | `orders.auto-cancel.ts` (`status_reason` fixo) | Sinal de "restaurante não aceitou a tempo" |
| Roteiro de implantação do Início | 009, `modules/home/setup-steps.ts` no admin | Referência para mostrar o andamento da implantação (fora da v1 da 010, seção 6.1) |

## 4. Lacunas no código

- **Não existe operador da plataforma.** Toda sessão é `admin` ou `kds` (check em `sessions.app`), e todo acesso passa por uma membership num tenant.
- **Criação em duas transações.** O `tenant:create` grava empresa, domínio e conta numa transação e a membership em outra. Se a segunda falhar, sobra empresa sem dono. Dá para fazer numa só: dentro do `withTenant` do tenant novo, as tabelas globais aceitam a mesma `tx` (o `tenantsRepo.insert` já recebe `db`).
- **Sem e-mail e sem recuperação de senha** (`integracoes.md`). O link de uso único da 010 cobre o primeiro acesso e a redefinição pelo suporte.
- **Sem plano nem modelo da loja** na tabela `tenants`.
- **Slugs não reservados.** Hoje um tenant pode se chamar `admin`, `api` ou `www`. Com o endereço da plataforma fora do domínio das lojas (decisão 147) não há colisão, mas a reserva evita confusão e endereços enganosos.
- **Só o dono cria unidades** (`units.create`). O vínculo de suporte precisa das permissões do dono para fazer a implantação inteira.
- **Cancelamento automático identificado por texto.** O `status_reason` é uma frase fixa. A situação precisa de um jeito estável de contar esses pedidos.
- **Sem auditoria** de ações administrativas.

## 5. Propostas (A a N)

**Acesso**

- **A. Operadores numa tabela global** `platform_operators (account_id, created_at, revoked_at)`, listada em `global-tables.txt`. Uma conta é operadora se tem linha ativa ali. Não é coluna em `accounts`: assim o operador é revogado sem tocar na conta e cada mudança fica registrada.
- **B. Primeiro operador por CLI**: `platform:operator-add --email`. A plataforma não cria operadores pela tela na v1.
- **C. Sessão `platform`.** O check de `sessions.app` ganha `platform`, e o `ALLOWED_ORIGINS` aceita o valor `platform`. O login vindo dessa origem só cria sessão se a conta for operadora; senão, `invalid_credentials` (não conta que a conta existe).
- **D. Rotas `/api/platform/*`** com o middleware `platformContext`: sessão do app `platform` + operador ativo, checado a cada requisição. Uma sessão do admin nunca chama essas rotas, nem com a mesma conta.
- **E. Auditoria** numa tabela global `platform_audit (id, operator_account_id, tenant_id, action, details jsonb, at)`. Toda ação da plataforma que muda algo grava uma linha na mesma transação.

**Restaurante**

- **F. Colunas novas em `tenants`:** `plan text` (rótulo livre, nulo enquanto os preços não existem; `produto-v1.md`, seção 8), `store_model text check in ('standard', 'custom') default 'standard'` e `notes text` (observações internas).
- **G. Criação atômica** numa transação: tenant, domínio `platform`, conta do dono (ou reaproveitada), membership `owner`, convite e auditoria. O `tenant:create` passa a chamar o mesmo serviço.
- **H. Slugs reservados** numa lista fixa no `packages/contracts` (`admin`, `api`, `www`, `app`, `plataforma`, `suporte`, `loja`, ...), usada pela API e pelo formulário.
- **I. Suspender e reativar** mudam `tenants.status` e auditam. O admin do restaurante suspenso mostra "conta suspensa, fale com o suporte" em vez de "sem empresa". A loja segue respondendo como inexistente (decisão já no código).

**Primeiro acesso**

- **J. Convite de uso único** numa tabela global `account_invites (token_hash, account_id, purpose, expires_at, used_at, created_by)`, com `purpose` `first_access` ou `password_reset`. O token só existe no link; o banco guarda o sha256, como em `sessions`. Vale 72 horas e uma vez. Gerar outro invalida o anterior.
- **K. Tela "definir senha"** no admin do restaurante (`/definir-senha?token=...`), com rota pública `POST /api/auth/invite/accept`. Ao usar o link, as sessões abertas da conta são revogadas.
- **L. Conta já existente.** Se o e-mail do dono já tem conta (ex.: dono de dois restaurantes), a conta é reaproveitada como no CLI e não recebe link: ela já tem senha.

**Implantação e situação**

- **M. Vínculo de suporte.** "Entrar como suporte" cria uma membership da conta do operador no tenant, com o papel novo `support`: as permissões do dono, escopo de todas as unidades. O admin mostra uma faixa "modo suporte" para o operador. "Sair do suporte" desativa o vínculo (`status = 'disabled'`). Criar e retirar o vínculo são auditados. O operador entra no admin pela origem do admin, numa sessão `admin` comum: a sessão `platform` nunca vira sessão de tenant.
- **N. Situação por restaurante**, calculada na hora, sem tabela nova:
  - último pedido e pedidos no mês: um `withTenant` por restaurante, dentro da RLS;
  - cancelados por falta de aceite no mês: precisa de marca estável (coluna ou código do motivo), não de comparação de texto;
  - falhas do sistema: eventos do `outbox_events` com `status = 'dead'` ou `attempts > 0` nos últimos 7 dias (tabela global, tem `tenant_id`).
  Com dezenas de restaurantes, um `withTenant` por restaurante cabe. Passando disso, a spec troca por uma função agregada.

## 6. Decidido no estudo

| # | Decisão |
|---|---|
| 146 | A plataforma é um app separado (`apps/platform`), com sessão própria (`platform`) e rotas `/api/platform/*`. Não é área dentro do admin do restaurante |
| 147 | O endereço da plataforma fica fora do domínio das lojas (`STORE_BASE_DOMAIN`): um subdomínio ali disputaria espaço com os slugs dos tenants. O endereço exato sai com o nome e o domínio do produto (`produto-v1.md`, 5.4, em aberto) |
| 148 | O dono recebe o acesso por link de uso único (72 h), que ele usa para definir a senha. O mesmo link serve para o suporte redefinir a senha. Ninguém além do dono conhece a senha |
| 149 | Na implantação, o operador entra no admin do restaurante por um vínculo de suporte (membership visível e removível). Sem impersonação na v1: a parte de suporte da decisão 17 fica substituída |
| 150 | A situação de cada cliente usa só sinais que já existem: último pedido, pedidos no mês, cancelados por falta de aceite e falhas do outbox. Rastreamento de erros fica na prontidão para prod (item 13 do roadmap) |
| 151 | O restaurante nasce pela plataforma. O `tenant:create` continua para o ambiente local e para emergência, chamando o mesmo serviço. Substitui a decisão 51 |

### 6.1 Pontos para a spec

- Confirmar as propostas A a N, uma a uma, no "Como funciona" e nas regras.
- **Papel `support` (M):** papel novo com as permissões do dono, ou papel `owner` com uma marca na membership. O papel novo deixa a diferença visível na autorização e na futura tela de equipe.
- **Visual do `apps/platform`:** o `no-cross-app` impede importar o kit do admin (009b). A plataforma é interna: Quasar com o mínimo, sem o tema da loja. Extrair um pacote de UI fica fora.
- **Andamento da implantação** na lista (o roteiro do Início da 009): útil, mas exige chamar as APIs de cada restaurante. Fica fora da v1 da 010, como item futuro.
- **Cancelado por falta de aceite (N):** coluna nova ou código do motivo. Decide junto com o dono da spec 006.
- **Deploy:** o app novo entra no runbook de stage (Marco 2, item 8) e na CSP e nas origens de stage e prod.

## 7. Riscos

- **Isolamento:** é o primeiro acesso que enxerga todos os restaurantes. Mitigação: nenhuma consulta fura a RLS (dados de tenant só por `withTenant`), a sessão `platform` não serve em `/staff/*` e a de admin não serve em `/platform/*`. Teste de isolamento como o `units.isolation.test.ts`, para as duas direções.
- **Conta de operador roubada** dá acesso a todos os restaurantes. Na v1: poucos operadores, revogação pela tabela, auditoria. Segundo fator fica registrado como item para a prontidão de prod.
- **Link de convite vazado** dá a conta do dono. Mitigação: 72 h, uso único, hash no banco, gerar outro invalida o anterior, sessões revogadas ao usar.
- **Vínculo de suporte esquecido.** O operador fica com acesso de dono no restaurante. Mitigação: a lista da plataforma mostra os vínculos de suporte ativos; a auditoria registra quem e quando.
- **Migration em `tenants` e `sessions`:** `add column` com default e troca de check. Em stage e prod ainda não há dados, mas o `lint:sql` pede `not valid` + `validate` ou um `squawk-ignore` justificado.

## 8. Divisão sugerida

| Ordem | Tarefa | Módulo | Depende de |
|---|---|---|---|
| 1 | `plataforma/acesso` — migration (`platform_operators`, `platform_audit`, check `platform` em `sessions`), CLI `platform:operator-add`, login da origem `platform`, middleware `platformContext`, testes de isolamento | plataforma | — |
| 2 | `plataforma/restaurantes-api` — colunas de `tenants`, slugs reservados, criar (atômico), listar, editar plano e modelo, suspender e reativar, auditoria; `tenant:create` passa a usar o serviço | plataforma | 1 |
| 3 | `auth/convite` — `account_invites`, gerar link (primeiro acesso e redefinição), aceite público, tela "definir senha" no admin | auth, admin | 2 |
| 4 | `plataforma/app` — `apps/platform`: login, lista, cadastro, detalhe com suspender, plano e link | plataforma | 2, 3 |
| 5 | `plataforma/suporte` — papel `support`, entrar e sair do suporte, faixa no admin, aviso de conta suspensa | plataforma, admin | 4 |
| 6 | `plataforma/situacao` — marca do cancelamento por falta de aceite, situação na lista e no detalhe | plataforma, pedidos | 4 |
| 7 | `plataforma/aceite` — roteiro de ponta a ponta e e2e | — | todas |

A 3 pode correr em paralelo com o começo da 4. A 5 e a 6 correm em paralelo depois da 4.

## 9. Pendências

- Escrever a spec 010 a partir deste estudo, numa sessão separada.
- O endereço da plataforma depende do nome e do domínio do produto (decisão 147).
- A H1 segue assumida (decisão 113). Ela não muda a 010.
