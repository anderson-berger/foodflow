# T02 — Cookie `Secure` e `__Host-` obrigatórios em stage e prod

> Spec 000: 7.1 e seção 13 · Depende de: — · Revisão Opus: não

## Objetivo

A API e o worker não sobem em stage nem em prod se o cookie de sessão estiver sem `Secure` ou sem o prefixo `__Host-`. Hoje a config só exige o `ORIGIN_SECRET` nesses ambientes. O cookie fica protegido pelo navegador, que recusa um `__Host-` sem `Secure`. Mas um nome sem o prefixo e sem `Secure` passaria em silêncio.

## Arquivos

```
apps/api/src/platform/config.ts                      + refine abaixo
apps/api/src/platform/__tests__/config-log.test.ts   + casos abaixo; ajuste do caso "exige ORIGIN_SECRET"
docs/specs/000-base-ponta-a-ponta.md                 7.1: uma frase dizendo que a API recusa subir sem isso em stage e prod
```

## Regra

No `envSchema`, mais um `refine`, no mesmo estilo do `ORIGIN_SECRET`. Em `stage` e `prod`:

- `SESSION_COOKIE_SECURE` precisa ser `'true'`; senão, issue em `path: ['SESSION_COOKIE_SECURE']`;
- `SESSION_COOKIE_NAME` precisa começar com `__Host-`; senão, issue em `path: ['SESSION_COOKIE_NAME']`.

As duas issues podem sair juntas, e a mensagem de erro cita as variáveis, nunca os valores (regra que já existe em `loadConfig`). Use `superRefine` se precisar de duas issues num refine só. `local` e `test` não mudam: `ff_session` sem `Secure` continua valendo.

O `worker.ts` e o `lambda.ts` também chamam `loadConfig`. Com isto, a T15b precisa definir as duas variáveis nas duas funções. Registre isso no PR.

## Critérios de aceite

Em `config-log.test.ts`:

- O caso `'%s exige ORIGIN_SECRET'` passa a enviar também `SESSION_COOKIE_NAME: '__Host-ff_session'` e `SESSION_COOKIE_SECURE: 'true'`, para continuar testando só o `ORIGIN_SECRET`.
- `it.each(['stage', 'prod'])`, com `ORIGIN_SECRET` definido:
  - `SESSION_COOKIE_SECURE: 'false'` lança um erro que cita `SESSION_COOKIE_SECURE`;
  - `SESSION_COOKIE_NAME: 'ff_session'` lança um erro que cita `SESSION_COOKIE_NAME`;
  - com os dois errados, o erro cita as duas variáveis;
  - com `__Host-ff_session` e `'true'`, carrega e devolve `sessionCookie: { name: '__Host-ff_session', secure: true }`.
- O caso `local` existente continua igual.

## Fora do escopo

Exigir `https://` nas origens de `ALLOWED_ORIGINS` em stage e prod. Se for desejado, vira item da T15b.
