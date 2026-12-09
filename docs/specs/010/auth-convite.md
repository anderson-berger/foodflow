# `auth/convite` — Gerar outro link, aceitar o convite e a tela "definir senha"

> Spec [010](../010-admin-plataforma.md): seção 4.3 (I2 a I6), seção 7 (rotas de convite), seção 10; decisões 148, 153 e 155 · Depende de: `plataforma/restaurantes-api` · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/auth-convite` · Commit: `feat(auth): convite do dono e tela definir senha (auth/convite)`
> Escrita contra a `feat/plataforma-restaurantes-api` em `aa491a0`, antes do merge dela.

## Objetivo

O dono abre o link, vê o próprio nome, define a senha e vai para o login. O operador gera outro link para o dono quando o primeiro venceu ou quando o dono esqueceu a senha. A geração do token (I1 a I3) já existe: `platform/auth/invites.repo.ts` e `invites.ts`, da `plataforma/restaurantes-api`. O login com `password_hash` nulo já responde `invalid_credentials` desde a `plataforma/acesso`.

## Arquivos

| Arquivo | O que muda |
|---|---|
| `packages/contracts/src/auth.ts` | `InviteTokenInput { token }` (string de 43 caracteres base64url), `AcceptInviteInput { token, password }` (senha de 10 a 200), `InviteInfo { name, purpose }` |
| `packages/contracts/src/errors.ts` | `invite_invalid` (410, "Este link não vale mais. Peça um novo ao suporte.") |
| `apps/api/src/platform/auth/invites.repo.ts` | `findOpenForUpdate(db, tokenHash, now)`: convite com `used_at` nulo e `expires_at > now`, com `for update`, e o nome da conta. `markUsed(db, tokenHash, now)` |
| `apps/api/src/platform/auth/sessions.repo.ts` | `revokeAllForAccount(db, accountId, now)`: recebe a `tx` |
| `apps/api/src/platform/db/global-repos/accounts.repo.ts` | `updatePasswordHash` aceita `db` opcional (hoje usa `getDb()`) |
| `apps/api/src/platform/auth/invite.service.ts` | Novo: `checkInvite` e `acceptInvite` (abaixo) |
| `apps/api/src/platform/auth/throttle.ts` | `LIMITS.inviteIp = { limit: 20, windowSeconds: 3600 }` e a chave `invite_ip:<ip>` (I6) |
| `apps/api/src/platform/auth/auth.routes.ts` | `POST /auth/invite/check` e `POST /auth/invite/accept`, públicas |
| `apps/api/src/app.ts` | `app.use('/auth/invite/*', originGuard)` (o `noStore` já vem do `/auth/*`) |
| `apps/api/src/modules/platform-admin/` | `POST /platform/tenants/:id/invite` no routes e `createOwnerInvite` no service |
| `packages/api-client/src/auth.ts` | `checkInvite`, `acceptInvite` |
| `apps/admin/src/router/routes.ts` | `{ path: '/definir-senha', meta: { public: true } }` |
| `apps/admin/src/router/guards.ts` | Rota com `meta.public` passa direto, antes do `ensureLoaded` |
| `apps/admin/src/pages/SetPasswordPage.vue` | Nova (abaixo) |
| `apps/admin/src/pages/LoginPage.vue` | Aviso `?aviso=senha-definida`: "Senha definida. Entre com o seu e-mail e a senha nova." |
| `apps/admin/src/errors.ts` | A mensagem do aviso, ao lado do `NO_COMPANY_MESSAGE` |

## API

**`checkInvite(token, ip, now)`** (I6): cobra o throttle `invite_ip`, faz o hash e procura o convite aberto. Achou: `InviteInfo` com o nome da conta. Não achou, vencido ou usado: `410 invite_invalid`, sempre a mesma resposta.

**`acceptInvite({ token, password }, ip, now)`** (I5): cobra o throttle `invite_ip`. Depois, numa transação só (`getDb().transaction()`: o auth pode usar o db cru):

1. `findOpenForUpdate`. Sem convite: `410 invite_invalid`.
2. `password.hash(password)` (10 a 200 caracteres já validados no contrato). Faça o hash **antes** de abrir a transação, para não segurar o lock durante o argon2. Nesse caso, a busca do passo 1 roda duas vezes: uma sem lock (para responder 410 cedo) e outra com lock dentro da transação.
3. `accounts.password_hash` = hash novo.
4. `markUsed`.
5. `revokeAllForAccount`.

Não abre sessão nem grava cookie: devolve `204`. Usar o mesmo link de novo dá `410`.

**`POST /platform/tenants/:id/invite`** (I2 a I4): dono = membership `owner` ativa mais antiga (o `findOwner` da 2, que passa a devolver também o `accountId`). Sem dono: `404 not_found`. Propósito pela conta: sem senha `first_access`, com senha `password_reset` (I3). Numa transação (`withTenant` do tenant, como as outras rotas da 2): `invitesRepo.create` (invalida o anterior) e auditoria `invite.create` com `details: { purpose, accountId }`, **sem o token nem o link**. Responde `201 InviteLink`. Restaurante suspenso também gera: o suporte pode precisar.

## Admin: tela "definir senha"

- `/definir-senha?token=...`. Ao abrir, chama `checkInvite`. Enquanto carrega, mostra um estado de espera.
- **Válido:** "Olá, {nome}. Defina a sua senha." Campos "Senha nova" e "Repita a senha", com o mínimo de 10 caracteres dito abaixo do campo. Senhas diferentes: erro no campo, sem chamar a API. Envia `acceptInvite` e vai para `/login?aviso=senha-definida`.
- **Inválido (410):** "Este link não vale mais. Peça um novo ao suporte." Sem formulário.
- **429:** a mensagem do `too_many_attempts`.
- Mesmo layout e mesmos componentes da `LoginPage.vue` de hoje (marca no topo, cartão central). Não importe o kit novo da 009b se a `LoginPage` ainda não o usa.
- O token não vai para log, `console` nem título da página. Depois de ler o `route.query.token`, troque a URL com `router.replace({ path: '/definir-senha' })` e guarde o token só na memória do componente. Assim ele sai do histórico e do `Referer`.

Captura a 1440 px e a 390 px das três situações (válido, inválido e senhas diferentes), olhadas antes do commit.

## Testes

`apps/api/src/platform/auth/__tests__/invite.test.ts`:

| # | Caso | Esperado |
|---|---|---|
| C1 | `check` com token válido · inexistente · vencido (relógio +73 h) · usado | `200 { name, purpose }` · `410` · `410` · `410`, as três respostas iguais |
| C2 | `accept` com token válido | `204`; hash gravado; convite com `used_at`; login com a senha nova dá `200` (P7) |
| C3 | `accept` de novo com o mesmo token | `410` (P7) |
| C4 | Gerar outro convite e usar o primeiro | `410` (P7) |
| C5 | `accept` com 73 h | `410` (P7) |
| C6 | Duas sessões abertas da conta, depois o `accept` | As duas com `revoked_at`; `/auth/me` com elas dá `401` |
| C7 | Login antes de usar o link | `401 invalid_credentials` (P8) |
| C8 | 21 chamadas de `check` do mesmo IP em uma hora | A 21ª dá `429` |
| C9 | Senha com 9 caracteres | `400 validation_failed`; o convite segue aberto |

No `platform-admin.routes.test.ts`, um bloco novo:

| # | Caso | Esperado |
|---|---|---|
| C10 | Gerar link para dono sem senha · com senha | `201` com `first_access` · `password_reset` |
| C11 | Gerar link duas vezes | Só o último aberto; uma linha `invite.create` por vez, sem o token em `details` |
| C12 | Tenant inexistente · sessão `admin` | `404` · `401` |

Admin (`apps/admin/src/__tests__/set-password.test.ts`, com o `api-mock.ts`): válido mostra o nome; 410 mostra a mensagem e esconde o formulário; senhas diferentes não chamam a API; sucesso vai para `/login?aviso=senha-definida`; o token sai da URL. Em `guards.test.ts`, um caso novo: rota `public` passa sem sessão.

### Testes que mudam

- `apps/api/test/routes.test.ts`: `MIDDLEWARE_PATHS` ganha `/api/auth/invite/*`.
- `apps/admin/src/__tests__/guards.test.ts`: só casos novos; nenhum dos atuais muda.
- `apps/api/src/modules/platform-admin/__tests__/platform-admin.routes.test.ts`: o bloco novo. Se o `findOwner` mudar de forma, ajuste só o que o R7 lê.

Antes de começar, `grep -rn "updatePasswordHash\|findOwner\|LIMITS" apps --include=*.ts` para achar todos os chamadores. Se outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- E-mail transacional: o link vai pelo WhatsApp, à mão (spec, 12).
- Botão "gerar link" na tela da plataforma (`plataforma/app`).
- Redefinição de senha de outros papéis e "esqueci a senha" pelo próprio usuário.

## Ao terminar

Relatório da etapa 5: C1 a C12 um a um, as capturas (caminho dos arquivos) e a verificação completa. Commit local, sem push.
