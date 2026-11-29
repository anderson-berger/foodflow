# T06 — Autenticação

> Spec: seções 7 (inteira), 8 (só o bloco `authz.ts`), 6.2 (`withAccount`), 15 (A1–A9, A3b–A3l) · Depende de: T05 · **Revisão Opus: sim**

> **Ajuste de ordem:** o `packages/contracts/src/authz.ts` completo (ROLES, PERMISSIONS, ROLE_PERMISSIONS da seção 8) nasce aqui, porque o `/me` devolve `permissions`. A T07 fica com `requirePermission` e o escopo de unidade.

## Arquivos

```
packages/contracts/src/authz.ts                   bloco da seção 8, literal
packages/contracts/src/auth.ts                    LoginInput, LoginResult, SelectTenantInput, MeResult (abaixo)
apps/api/src/platform/auth/cookie.ts              ler/gravar/apagar o cookie com nome e flags da config
apps/api/src/platform/auth/sessions.repo.ts       global: create, findActiveByTokenHash, touch (last_seen_at), revoke, setActiveTenant
apps/api/src/platform/auth/throttle.repo.ts       global: reserve (SQL de 7.4), refundOnSuccess, cleanupExpired
apps/api/src/platform/auth/throttle.ts            chaves, limites, janelas, ordem alfabética, transação de reserva
apps/api/src/platform/auth/client-ip.ts           IP do CloudFront-Viewer-Address (só com originSecret válido) ou socket; normalização /64 e ::ffff:
apps/api/src/platform/auth/memberships.repo.ts    listByAccount(tx: AccountTx), findActive(tx: TenantTx, accountId)
apps/api/src/platform/auth/auth.service.ts        login, selectTenant, me, logout
apps/api/src/platform/auth/auth.routes.ts         as 4 rotas de 7.3, via route() com public: true
apps/api/src/platform/http/middlewares/origin-guard.ts
apps/api/src/platform/http/middlewares/session.ts
apps/api/src/platform/http/middlewares/tenant-context.ts   monta AuthContext (7.5); unitScope: owner → 'all', demais → membership_units
apps/api/src/platform/auth/__tests__/*.test.ts
apps/api/src/platform/auth/__tests__/throttle.concurrency.test.ts   A3h, A3j (pool maior no beforeAll: closeDb(); initDb({ max: 10 }))
```

## Contratos (`packages/contracts/src/auth.ts`)

```ts
export const Account = z.object({ id: z.uuid(), email: z.email(), name: z.string() });
export const LoginInput = z.object({ email: z.string().trim().toLowerCase().pipe(z.email()), password: z.string().min(1).max(200) });
export const MembershipSummary = z.object({ tenantId: z.uuid(), tenantName: z.string(), role: z.enum(ROLES) });
export const LoginResult = z.object({ account: Account, memberships: z.array(MembershipSummary) });
export const SelectTenantInput = z.object({ tenantId: z.uuid() });
export const MeResult = z.object({
  account: Account,
  activeTenant: z.object({ id: z.uuid(), name: z.string(), slug: z.string() }).nullable(),
  role: z.enum(ROLES).nullable(),
  permissions: z.array(z.enum(PERMISSIONS)),
  unitScope: z.union([z.literal('all'), z.array(z.uuid())]).nullable(),
});
```

- `memberships` do login lista só memberships `active` de tenants `active`.
- `/me` sem tenant ativo: `activeTenant`, `role` e `unitScope` são `null`, `permissions` é `[]`.
- A senha **não** tem mínimo no `LoginInput` (o mínimo de 10 vale na criação); só limite superior, para não aceitar corpo gigante no scrypt.

## Fluxo do login (ordem obrigatória)

1. Normaliza e-mail e IP; monta as 3 chaves.
2. Reserva no `auth_throttle` (7.4, passos 1–3). Falhou → `429`.
3. Busca a conta (repositório global) e chama `password.verify` (com `null` se não existir).
4. Errada → `401 invalid_credentials`. Certa → `refundOnSuccess`; `needsRehash` → regrava o hash.
5. `withAccount` → memberships. Cria a sessão (global), já com `active_tenant_id` se houver exatamente uma membership ativa.
6. Grava o cookie.

Cada passo com banco é sequencial; nenhum dentro do callback de outro (6.1).

## Middlewares por prefixo

Aplique exatamente a tabela de 7.5 para `/api/auth/*` e `/api/staff/*`. O `logout` não usa `session`. O `session` atualiza `last_seen_at` no máximo a cada 5 min, fora de qualquer transação de tenant.

## Critérios de aceite

A1–A9 e A3b–A3l da seção 15, com o `Clock` falso (sem `vi.useFakeTimers()`). A3h e A3j ficam no arquivo `*.concurrency.test.ts`.

## Fora do escopo

`requirePermission` e escopo nas rotas (T07); qualquer rota `/api/staff/*` além de um stub de teste.
