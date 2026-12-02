# T03 — Token novo ao trocar de empresa

> Spec 002: decisão 65 · Spec 000: 7.1, 7.3 e seção 15 (A4, A5, A9) · Depende de: — · **Revisão Opus: sim** (mexe na sessão)

## Objetivo

`POST /api/auth/tenant` deixa de só atualizar o `active_tenant_id` da sessão atual. Ele passa a:

1. revogar a sessão atual;
2. criar uma sessão nova, com token novo e o tenant escolhido;
3. gravar o cookie com o token novo.

A resposta continua `204`, e o contrato do api-client não muda.

## Arquivos

```
apps/api/src/platform/auth/sessions.repo.ts      + rotate (abaixo); setActiveTenant sai se ninguém mais usar
apps/api/src/platform/auth/auth.service.ts       selectTenant recebe o clock e devolve o token novo
apps/api/src/platform/auth/auth.routes.ts        a rota grava o cookie com o token novo
apps/api/src/platform/auth/__tests__/session.test.ts   + casos abaixo; A4 passa a usar o cookie novo
docs/specs/000-base-ponta-a-ponta.md             7.3, linha do POST /api/auth/tenant
docs/domains/platform.md                         trecho de sessões
docs/decisoes.md                                 decisão 65 passa de Aceita a Travada, depois do merge
```

## Regras

- **Mesma conferência de antes, antes de tudo:** membership ativa num tenant ativo. Sem isso, `404 not_found` e nada muda: a sessão atual continua valendo e nenhum cookie é gravado.
- **Uma transação para as duas gravações.** Revogue primeiro, com `update sessions set revoked_at = $now where id = $old and revoked_at is null returning <colunas>`. Se não voltar linha (outra troca ou um logout chegou antes), a resposta é `401 unauthenticated` e nada é criado. Com a linha em mãos, insira a nova, copiando:
  - `account_id`, `app`, `user_agent`, `ip` e `expires_at` da antiga: a validade absoluta **não** é renovada (decisão 65);
  - `active_tenant_id` = o tenant escolhido;
  - `last_seen_at` = `now`, do relógio injetado (spec 000, 6.3).
- `sessionsRepo.rotate(oldId, { id, tokenHash, activeTenantId }, now)` faz as duas coisas, com `getDb().transaction()`, e devolve `undefined` quando a antiga já não estava ativa.
- O cookie novo usa `sessionCookie.write`. O `Max-Age` continua de 30 dias, mesmo que o banco expire antes, porque quem decide é o `expires_at`. Não mude o `cookie.ts`.
- O login não muda.

## Admin

Nenhum código deveria mudar: o navegador troca o cookie sozinho, e o `SelectTenantPage` espera o `selectTenant` antes de navegar. Confira no teste manual se alguma requisição sai com o cookie antigo durante a troca. Se sair, ela leva `401`, e o admin manda para o login. Nesse caso, pare e descreva no PR, sem contornar.

## Critérios de aceite

Em `session.test.ts`:

- **A4 "com duas, exige POST /api/auth/tenant"**: lê o cookie novo do `set-cookie` da resposta e faz o `/staff/ping` com ele.
- **A10. troca de empresa gera token novo** (novo `describe`):
  - a resposta `204` traz `set-cookie` com um token diferente do anterior;
  - o cookie antigo leva `401` em `/auth/me`; o novo responde com o tenant escolhido;
  - no banco (`sessionsOf`), a sessão antiga tem `revoked_at` e a nova tem o mesmo `expires_at`, `app` e `account_id` da antiga;
  - trocar de novo, com o cookie novo, também funciona, e cada troca revoga a anterior;
  - duas trocas em paralelo com o mesmo cookie: uma `204` e outra `401`, e uma sessão ativa só. Este caso vai num arquivo `*.concurrency.test.ts` (spec 000, 6.3);
  - logout com o cookie novo revoga a sessão nova.
- **A5**: a troca recusada (`404`) não grava cookie, e o cookie de antes continua funcionando.
- Teste manual no admin, descrito no PR: entre com uma conta de duas empresas, escolha uma, volte para `/empresa`, escolha a outra, e as telas mostram a empresa certa sem pedir login.

## Fora do escopo

Expiração por inatividade e "sair de todos os dispositivos" (spec 002, seção 5).
