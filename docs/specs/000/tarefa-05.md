# T05 — Hash de senha, `tenant:create` e `dev:seed`

> Spec: seções 7.4 (só "Hash de senha"), 13 (`STORE_BASE_DOMAIN`, `tenant:create`, `dev:seed`), decisão 51 · Depende de: T04 · Revisão Opus: não

> **Ajuste de ordem:** o módulo de senha estava na T06, mas o `tenant:create` precisa dele para gravar `password_hash`. Ele nasce aqui; a T06 só o usa.

## Arquivos

```
apps/api/src/platform/auth/password.ts      export const password = { hash, verify, needsRehash } + DUMMY_HASH + PARAMS
apps/api/src/platform/auth/__tests__/password.test.ts
apps/api/src/cli/tenant-create.ts           npm run tenant:create -- --slug … --name … --owner-email … --owner-name …
apps/api/src/cli/dev-seed.ts                npm run dev:seed
apps/api/src/cli/__tests__/tenant-create.test.ts
```

## `password.ts`

- scrypt de `node:crypto`, `N = 2^17, r = 8, p = 1`, sal 16 bytes, chave 32 bytes, `maxmem` 256 MiB; formato `scrypt$N$r$p$sal_b64$hash_b64` (7.4).
- `verify(senha, hash)` usa `timingSafeEqual`. `verify(senha, null)` verifica contra `DUMMY_HASH` e retorna `false`, para o tempo não revelar que a conta não existe.
- `needsRehash(hash)` → `true` se os parâmetros do hash forem mais fracos que `PARAMS`.
- **Exporte um objeto** (`password.verify(...)`) e chame sempre por ele. Assim o teste A3j (T06) consegue espiar com `vi.spyOn(password, 'verify')`; em ESM, espiar uma função importada solta não funciona.
- `DUMMY_HASH` é uma constante no código. Um teste falha se os parâmetros dele forem diferentes de `PARAMS`.
- Senha com menos de 10 caracteres → erro (vale para CLI e, depois, convite).

## `tenant:create`

1. Valida argumentos (slug pela mesma regex da tabela `tenants`).
2. A senha do dono vem de `FOODFLOW_OWNER_PASSWORD` ou de um prompt sem eco; nunca de argumento de linha de comando (ficaria no histórico do shell).
3. Cria `tenants`, `tenant_domains` (`<slug>.<STORE_BASE_DOMAIN>`, `kind = 'platform'`), e a membership `owner`. Os inserts globais vêm antes; a membership entra num `withTenant` depois (regra de 6.1: nada aninhado).
4. **E-mail já cadastrado:** reaproveita a conta existente e só cria a membership, sem mudar a senha. *(Decisão pendente no README; se o usuário decidir diferente, ajuste antes de executar.)*
5. Slug já existente → erro, nada é gravado.

## `dev:seed`

- Recusa rodar se `APP_ENV` não for `local` ou `test`.
- Idempotente: se o tenant `forno-alto` já existir, não faz nada e avisa.
- Cria, pelo mesmo código do `tenant:create`:
  - `forno-alto`: unidade "Matriz"; uma conta para cada papel (`owner`, `manager`, `attendant`, `kitchen`, `courier`); o `attendant` com escopo só na "Matriz" (`membership_units`).
  - `nonna-verde`: um dono e uma unidade "Nonna Centro".
  - Uma conta membro dos dois tenants (para testar a escolha de empresa).
- Senha única de desenvolvimento, documentada no topo do arquivo e impressa no fim do seed. E-mails no formato `dono@forno-alto.test` (domínio `.test`, que nunca resolve).
- As unidades entram com insert direto pelo `tx` (o módulo Unidades só existe na T08).

## Critérios de aceite

- `password`: hash e verify de ida e volta; senha errada → `false`; `DUMMY_HASH` com os parâmetros atuais; `needsRehash` detecta `N` menor.
- `tenant:create`: cria as quatro linhas; host montado com `STORE_BASE_DOMAIN`; slug inválido, slug repetido e senha curta falham sem gravar nada; e-mail existente reaproveita a conta.
- `dev:seed` roda duas vezes seguidas sem erro e sem duplicar nada.

## Fora do escopo

Login, sessões e limite de tentativas (T06).
