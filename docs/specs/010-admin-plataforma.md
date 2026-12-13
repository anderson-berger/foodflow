# Spec 010 — Admin da plataforma

> Épico: Plataforma · Versão: 1 (09/12/2026) · Status: **concluída** (PR #160, 10/12/2026) · aprovada ("Como funciona" e decisões 152 a 157 em 09/12/2026; 146 a 151 no estudo; 159 em 10/12/2026)
> Gabarito: Spec 000 (Unidades e auth), 002 e 008. Tudo que esta spec não diz segue a 000.
> Roteiro: [`ROADMAP.md`](../ROADMAP.md), Marco 3, item 9. Escopo do produto: [`produto-v1.md`](../produto-v1.md), 5.3 e seção 8. Estudo: [`010/estudo.md`](010/estudo.md).
> Tarefas em [`010/README.md`](010/README.md).

## 1. Objetivo

Nós cadastramos, ativamos, suspendemos e acompanhamos os restaurantes clientes sem terminal e sem SQL. O dono recebe o acesso sem que ninguém conheça a senha dele. A implantação (cardápio e configuração da loja) é feita por nós, pelo admin normal, com um acesso visível e removível. Substitui o `tenant:create` como caminho de produção (decisão 151).

## 2. Como funciona

1. A plataforma é um app à parte, num endereço próprio, fora do domínio das lojas. Só os operadores (nós) entram.
2. O operador cadastra o restaurante: nome, slug (que vira o endereço da loja), plano, modelo da loja, e o nome e o e-mail do dono.
3. O sistema cria tudo de uma vez: o restaurante, o endereço da loja, a conta do dono e o vínculo de dono. Ou cria tudo, ou nada.
4. A tela mostra um link de uso único, que vale 72 horas. O operador manda o link ao dono pelo WhatsApp. O dono abre e define a senha. Ninguém além dele a conhece. Se o dono perder a senha, o operador gera um link novo.
5. Para a implantação, o operador clica em "entrar como suporte". A conta dele ganha um vínculo de suporte com o restaurante, e ele usa o admin normal, com uma faixa "modo suporte". Terminada a implantação, ele sai do suporte e o vínculo é desligado.
6. O operador pode suspender e reativar. Suspenso, a loja responde como inexistente e a equipe vê "conta suspensa, fale com o suporte" no admin.
7. A lista mostra a situação de cada restaurante: último pedido, pedidos no mês, pedidos cancelados porque ninguém aceitou, falhas do sistema e vínculos de suporte ativos.
8. Toda ação da plataforma que muda algo fica registrada: quem, quando, em qual restaurante.

## 3. Decisões

### 3.1 Já travadas

| # | Decisão |
|---|---|
| 14 | O servidor confere tudo antes de gravar |
| 113 | H1 assumida; não muda a 010 |
| 146 | App separado (`apps/platform`), sessão `platform`, rotas `/api/platform/*` |
| 147 | Endereço da plataforma fora do `STORE_BASE_DOMAIN`; o endereço exato sai com o nome do produto |
| 148 | Acesso do dono por link de uso único de 72 h, que também serve para redefinir a senha |
| 149 | Implantação por vínculo de suporte, sem impersonação |
| 150 | Situação só com sinais que já existem |
| 151 | O restaurante nasce pela plataforma; o `tenant:create` chama o mesmo serviço |

### 3.2 Aprovadas com esta spec (09/12/2026)

| # | Decisão | Por quê | Alternativa descartada |
|---|---|---|---|
| 152 | **Papel novo `support`**, com as permissões do dono e escopo de todas as unidades. Só a plataforma cria e desliga esse vínculo | A diferença fica visível na autorização, na faixa do admin e na futura tela de equipe | `owner` com uma marca na membership: dois donos indistinguíveis em todo `role === 'owner'` |
| 153 | **`accounts.password_hash` aceita nulo.** Conta sem senha não entra: o login responde `invalid_credentials`, com o mesmo tempo de resposta | A conta do dono nasce antes da senha; a plataforma mostra "acesso pendente" lendo a coluna | Hash aleatório: esconde o estado e mente no banco |
| 154 | **Marca `orders.auto_cancelled boolean not null default false`**, gravada pelo cancelamento automático | Contagem estável e indexável; o texto do motivo pode mudar sem quebrar a situação | Comparar `status_reason` com o texto fixo: quebra com qualquer ajuste de redação |
| 155 | **Env nova `ADMIN_URL`**, a origem do admin usada para montar o link de convite | O `ALLOWED_ORIGINS` pode ter mais de uma origem de admin; o link precisa de uma só | Deduzir do `ALLOWED_ORIGINS`: ambíguo |
| 156 | **`apps/platform` em Quasar puro**, sem o kit do admin e sem o tema da loja | É interno e pequeno; o `no-cross-app` impede importar o kit | Extrair um pacote de UI: trabalho grande para quatro telas |
| 157 | **Operador entra no admin com a própria senha**, pela origem do admin, numa sessão `admin` comum. A plataforma só cria o vínculo e mostra o link do admin | A sessão `platform` nunca vira sessão de tenant; uma sessão roubada de um lado não serve do outro | Entrar no admin com um clique a partir da plataforma: exige trocar sessão entre origens |
| 159 | **Revogar o operador desliga os vínculos de suporte dele** (10/12/2026) | Sem isso, o operador revogado perde a plataforma mas segue no admin de cada restaurante em que estava como suporte | Só revogar e deixar o vínculo: o selo "suporte ativo" lembraria, mas o acesso continuaria aberto |

## 4. Regras

### 4.1 Acesso

| # | Regra |
|---|---|
| A1 | **Operador** é a conta com linha ativa (`revoked_at` nulo) em `platform_operators`. Só o CLI `platform:operator-add --email --name` cria; `platform:operator-revoke --email` revoga. Se a conta não existe, o CLI cria e pede a senha, como o `tenant:create` |
| A2 | **Login pela origem `platform`** só cria sessão se a conta for operadora ativa. Senão, `401 invalid_credentials`, igual a senha errada, com o mesmo throttle do login |
| A3 | **`platformContext`** em `/platform/*`: sessão do app `platform` e operador ativo, conferidos a cada requisição. Revogar o operador corta a sessão na requisição seguinte |
| A4 | A sessão `platform` recebe `401` em `/staff/*` e em `/auth/tenant`. A sessão `admin` recebe `401` em `/platform/*`, mesmo da conta de um operador. A conferência é pelo `sessions.app`, no servidor: cada app chama `/api` na própria origem e tem o próprio cookie, mas o cookie sozinho não basta |
| A5 | **Auditoria:** toda rota da plataforma que muda algo grava uma linha em `platform_audit` na mesma transação. Ações: `tenant.create`, `tenant.update`, `tenant.suspend`, `tenant.reactivate`, `invite.create`, `support.enter`, `support.leave` |
| A6 | **Revogar o operador** desliga também os vínculos `support` ativos dele, em todos os restaurantes, inclusive os suspensos. Cada vínculo desligado grava `support.leave` na auditoria (decisão 159) |

### 4.2 Restaurante

| # | Regra |
|---|---|
| R1 | **Slug:** a regra de hoje (`^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$`) e fora da lista `RESERVED_SLUGS` do `packages/contracts` (`admin`, `api`, `www`, `app`, `plataforma`, `platform`, `suporte`, `loja`, `static`, `assets`, `mail`). Reservado dá `422 slug_reserved`; em uso, `409 slug_taken`. O slug não muda depois de criado |
| R2 | **Plano:** texto livre de até 40 caracteres, nulo enquanto não houver tabela de preços. **Modelo:** `standard` ou `custom`, default `standard`. **Observações:** até 2 000 caracteres, só a plataforma vê |
| R3 | **Criação atômica:** tenant, domínio `platform` (`<slug>.<STORE_BASE_DOMAIN>`), conta do dono (nova ou reaproveitada), membership `owner`, convite e auditoria, numa transação só. Qualquer falha desfaz tudo |
| R4 | **Conta do dono existente:** reaproveitada. Se ela já tem senha, não há convite. Se não tem (convite de outro restaurante ainda não usado), gera um convite novo |
| R5 | **Suspender e reativar** mudam `tenants.status` e auditam. Suspender um suspenso, ou reativar um ativo, dá `409 invalid_status` |
| R6 | **Edição:** nome, plano, modelo e observações. Sem `version`: poucos operadores, a auditoria guarda o antes e o depois |

### 4.3 Convite (primeiro acesso e redefinição)

| # | Regra |
|---|---|
| I1 | **Token:** 32 bytes aleatórios em base64url. Só existe no link `ADMIN_URL/definir-senha?token=...`. O banco guarda o sha256, como em `sessions` |
| I2 | **Validade:** 72 h, uso único. Gerar outro convite para a mesma conta marca o anterior como usado (`used_at`) na mesma transação |
| I3 | **Propósito:** `first_access` (conta sem senha) ou `password_reset` (conta com senha). A API escolhe pelo estado da conta |
| I4 | **Redefinição** só para o dono do restaurante (`role = 'owner'`) pela tela do restaurante. Outros papéis ficam para a tela de equipe |
| I5 | **Aceite:** senha nova de 10 a 200 caracteres. Grava o hash, marca o convite usado e revoga todas as sessões da conta, numa transação. Não abre sessão: o dono vai para o login |
| I6 | Token inexistente, vencido ou usado dão a mesma resposta: `410 invite_invalid`. A checagem e o aceite têm throttle por IP: 20 por hora |

### 4.4 Suporte

| # | Regra |
|---|---|
| S1 | **Entrar:** cria a membership `support` da conta do operador no tenant, ou reativa a que estava `disabled`. Escopo: todas as unidades |
| S2 | Se a conta do operador já é membro com outro papel, `409 already_member`. Entrar já estando ativo devolve `200` sem nova auditoria |
| S3 | **Sair:** `status = 'disabled'`. O `resolveTenantAccess` corta o acesso na requisição seguinte. Pode ser feito pela plataforma ou pela faixa do admin (`POST /staff/support/leave`) |
| S4 | O admin mostra a faixa "Modo suporte · Sair" quando o papel ativo é `support`. Restaurante suspenso bloqueia também o suporte: reative antes de implantar |
| S5 | O papel `support` não aparece em nenhum seletor de papel do admin e não pode ser dado pela futura tela de equipe |

### 4.5 Situação

Calculada na hora, um `withTenant` por restaurante, dentro da RLS. Mês corrente no fuso do tenant.

| Sinal | Origem |
|---|---|
| Último pedido | `max(orders.created_at)` |
| Pedidos no mês | `count(*)` de `orders` no mês |
| Cancelados por falta de aceite no mês | `count(*) where auto_cancelled` (154) |
| Falhas do sistema (7 dias) | `outbox_events` do tenant com `status = 'dead'` ou `attempts > 0` (tabela global) |
| Acesso do dono | Pendente (conta sem senha) ou ativo |
| Suporte ativo | Operadores com membership `support` ativa |

Com dezenas de restaurantes, o laço cabe. Acima de 100, troca por uma função agregada (fora desta spec).

## 5. Banco

| Tabela ou coluna | O que guarda |
|---|---|
| `platform_operators` (nova, global) | `account_id` (PK, FK `accounts`), `created_at`, `revoked_at` (nula) |
| `platform_audit` (nova, global) | `id`, `operator_account_id` (FK), `tenant_id` (FK, nula), `action` (check com a lista de A5), `details jsonb`, `at`. Índice `(tenant_id, at desc)` |
| `account_invites` (nova, global) | `token_hash` (PK), `account_id` (FK, cascade), `purpose` (`first_access`, `password_reset`), `expires_at`, `used_at` (nula), `created_by` (FK `accounts`), `created_at`. Índice parcial `(account_id) where used_at is null` |
| `accounts.password_hash` | Passa a aceitar nulo (153) |
| `sessions.app` | Check ganha `platform` |
| `tenants.plan`, `.store_model`, `.notes` | R2. `store_model` com check e default `standard` |
| `tenant_memberships.role` | Check ganha `support` |
| `orders.auto_cancelled` | `boolean not null default false` (154). Backfill pelos pedidos com o `AUTO_CANCEL_REASON` |

As três tabelas novas entram em `global-tables.txt`, com justificativa. Nenhuma tem dado de tenant além do `tenant_id` da auditoria. A migration troca checks em `sessions`, `tenant_memberships` e adiciona coluna com default em `tenants` e `orders`. Em stage e prod não há dados de cliente: o `constraint-missing-not-valid` vai com `squawk-ignore` justificado, como na 008.

## 6. Contratos

```ts
// packages/contracts/src/platform.ts
export const RESERVED_SLUGS = ['admin', 'api', 'www', 'app', 'plataforma', 'platform', 'suporte', 'loja', 'static', 'assets', 'mail'] as const;
export const TenantSlug = z.string().regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/).refine(/* fora de RESERVED_SLUGS */);
export const StoreModel = z.enum(['standard', 'custom']);

export const CreateTenantInput = z.object({ name, slug: TenantSlug, plan: z.string().max(40).nullable(), storeModel: StoreModel,
  notes: z.string().max(2000).nullable(), ownerName: z.string().min(2).max(80), ownerEmail: z.email() });
export const UpdateTenantInput = CreateTenantInput.pick({ name: true, plan: true, storeModel: true, notes: true }).partial();

export const TenantSituation = z.object({ lastOrderAt: z.iso.datetime().nullable(), ordersThisMonth: z.number().int(),
  autoCancelledThisMonth: z.number().int(), failures7d: z.number().int(), ownerAccess: z.enum(['pending', 'active']),
  activeSupport: z.array(z.object({ accountId: z.uuid(), name: z.string() })) });
export const PlatformTenant = z.object({ id, slug, name, status, plan, storeModel, storeUrl: z.url(), createdAt, situation: TenantSituation });
export const PlatformTenantDetail = PlatformTenant.extend({ notes, owner: z.object({ name, email }), audit: z.array(AuditEntry) });

export const InviteLink = z.object({ url: z.url(), purpose: z.enum(['first_access', 'password_reset']), expiresAt: z.iso.datetime() });
export const CreateTenantResult = z.object({ tenant: PlatformTenant, invite: InviteLink.nullable() });
```

- `auth.ts` ganha `AcceptInviteInput { token, password }` (I5) e `InviteInfo { name, purpose }`.
- `authz.ts` ganha o papel `support` com as permissões do `owner` (152).
- `errors.ts` ganha `slug_reserved`, `slug_taken`, `invalid_status`, `already_member`, `invite_invalid` e `tenant_suspended`.
- `orders.ts` mantém o `AUTO_CANCEL_REASON`; o texto passa a ser só exibição.

## 7. API

| Rota | Quem | O que faz |
|---|---|---|
| `POST /auth/login` | pública | Da origem `platform`: A2. Das outras, como hoje |
| `GET /platform/tenants` | operador | Lista com a situação (4.5) |
| `POST /platform/tenants` | operador | Cria (R1 a R4). Devolve `CreateTenantResult` |
| `GET /platform/tenants/:id` | operador | Detalhe, com dono, observações e as 50 últimas linhas de auditoria |
| `PATCH /platform/tenants/:id` | operador | R6 |
| `POST /platform/tenants/:id/suspend` · `/reactivate` | operador | R5 |
| `POST /platform/tenants/:id/invite` | operador | Gera o link do dono (I2, I3) |
| `POST /platform/tenants/:id/support` · `DELETE` | operador | S1 a S3 |
| `POST /auth/invite/check` | pública | `{ token }` → `InviteInfo` ou `410` (I6) |
| `POST /auth/invite/accept` | pública | I5 |
| `POST /staff/support/leave` | papel `support` | S3, pela faixa do admin |

- Módulo novo `platform-admin` na API (`apps/api/src/modules/platform-admin/`), com o serviço `createTenant` usado pela rota e pelo `tenant:create` (151). O convite fica em `platform/auth/`, porque é auth.
- O `route()` ganha um terceiro tipo de rota, `platform: true`, ao lado de `public` e `permission`. O teste Z1 passa a aceitar os três.
- A leitura de dados de tenant (situação) só por `withTenant`. As tabelas globais são lidas direto.
- `auth.service.ts`: o escopo `'all'` vale para `owner` e `support`. Login com membership só em tenant suspenso responde `tenant_suspended`, para o admin mostrar a mensagem certa.

## 8. Plataforma (`apps/platform`)

- Quasar puro (156), português, telas de 390 px a 1440 px.
- **Login:** e-mail e senha.
- **Lista:** nome, slug, status, plano, modelo, último pedido, pedidos no mês, cancelados sem aceite, falhas, selo "acesso pendente" e selo "suporte ativo". Busca por nome ou slug. Paginada no servidor, 20 por página (decisão 204).
- **Cadastro:** formulário de `CreateTenantInput`. O slug é sugerido a partir do nome e mostra o endereço da loja ao vivo. Ao criar, a tela mostra o link com "Copiar" e o texto pronto para o WhatsApp.
- **Detalhe:** dados editáveis, suspender e reativar (com confirmação), gerar link do dono, entrar e sair do suporte (com o link do admin), auditoria.
- A validação e a sugestão de slug ficam em `.ts` testável.

## 9. Admin

- **`/definir-senha?token=`:** rota pública. Confere o token (`check`), mostra "Olá, Nome", pede a senha duas vezes, aceita e manda para o login com "Senha definida".
- **Faixa de suporte:** no topo de todas as telas quando o papel ativo é `support`, com "Sair do suporte".
- **Conta suspensa:** no login, `tenant_suspended` mostra "Esta conta está suspensa. Fale com o suporte." em vez de "sem empresa".

## 10. Segurança

- **Isolamento:** a plataforma é o primeiro acesso que enxerga todos os restaurantes. Dados de tenant só por `withTenant`; nada fura a RLS. Teste de isolamento nas duas direções (A4), como o `units.isolation.test.ts`.
- **Operador roubado** dá acesso a todos os restaurantes. Na v1: poucos operadores, revogação na hora (A3), auditoria. Segundo fator fica para a prontidão de prod (item 13 do roadmap).
- **Convite vazado** dá a conta do dono. Mitigação: I1 a I6. O link aparece só na resposta da criação ou do "gerar link"; não fica na auditoria nem no log.
- **Suporte esquecido:** a lista mostra o selo "suporte ativo"; a auditoria diz quem e quando.
- **Enumeração:** login da plataforma e convite não dizem se a conta existe (A2, I6).
- **CSP e origens:** o app novo entra no `ALLOWED_ORIGINS` como `platform` e na CSP de stage e prod.

## 11. Critérios de aceite

| # | Caso | Esperado |
|---|---|---|
| P1 | Login pela origem `platform` com operador · com conta comum de dono · com operador revogado | Sessão `platform` · `401 invalid_credentials` · `401` |
| P2 | Sessão `platform` em `/staff/units` · sessão `admin` do mesmo operador em `/platform/tenants` | `401` nos dois |
| P3 | Revogar o operador com sessão aberta na plataforma e suporte ativo no admin | Próxima requisição: `401` na plataforma e `403` no admin; vínculo `disabled` e `support.leave` na auditoria |
| P4 | Criar com slug `admin` · slug em uso · slug novo | `422 slug_reserved` · `409 slug_taken` · `201` com o link |
| P5 | Criar com falha forçada na membership | Nada gravado: nem tenant, nem domínio, nem conta, nem convite |
| P6 | Criar com e-mail de dono que já tem senha | Conta reaproveitada, `invite: null` |
| P7 | Usar o link · usar de novo · gerar outro e usar o primeiro · link de 73 h | Senha gravada e sessões revogadas · `410` · `410` · `410` |
| P8 | Login do dono antes de usar o link | `401 invalid_credentials` |
| P9 | Suspender | Loja responde 404; a equipe vê "conta suspensa"; auditoria gravada |
| P10 | Entrar como suporte, mexer no cardápio e criar unidade, sair | Tudo permitido; depois de sair, `403` na requisição seguinte; duas linhas de auditoria |
| P11 | Matriz papel × rota com `support` | Igual à do `owner` |
| P12 | Situação com pedidos em dois tenants | Cada linha conta só os seus; auto-cancelado conta pela coluna |
| P13 | `tenant:create` local | Cria pelo mesmo serviço; o `dev:seed` segue funcionando |
| P14 | Telas da plataforma e "definir senha" | Captura a 1440 e a 390 px, olhada |
| P15 | Ponta a ponta (e2e) | Operador cria o restaurante; o dono define a senha pelo link e entra no admin; o operador entra como suporte, cria a unidade, sai; suspende e a loja some |

## 12. Fora do escopo

- Criar operadores pela tela (A1).
- Segundo fator para operador: prontidão de prod.
- E-mail transacional: o link vai pelo WhatsApp, à mão.
- Andamento da implantação na lista (o roteiro do Início da 009): item futuro.
- Domínio próprio do cliente (`tenant_domains.kind = 'custom'`).
- Cobrança, preços e fatura: o `plan` é só um rótulo.
- Excluir restaurante: só suspender.
- Tela de equipe do restaurante e redefinição de senha de outros papéis.
- Função agregada para a situação acima de 100 restaurantes.

## 13. Em aberto

1. **Endereço da plataforma** (147): depende do nome e do domínio do produto. Em local, `http://127.0.0.1:9100`: host diferente do admin (`localhost:9000`), porque o navegador não separa cookie por porta e as duas sessões se sobrescreveriam.

Decidido ao aprovar: o restaurante nasce ativo, e a loja responde no endereço, vazia, durante a implantação. Aceito na v1, porque o endereço ainda não foi divulgado. Um status `setup` fica para depois, se fizer falta.
