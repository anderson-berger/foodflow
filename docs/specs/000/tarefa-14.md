# T14 — `e2e/serve.ts` e smoke E2E no CI

> Spec: seções 14 (passo 9), 15 (E1) · Depende de: T12, T13 · Revisão Opus: não

## Arquivos

```
e2e/package.json, playwright.config.ts   só Chromium; baseURL do admin; webServer sobe API + serve.ts
e2e/serve.ts                             Node puro (http + fs), sem framework
e2e/global-setup.ts                      bootstrap + dbmate up + dev:seed num banco limpo
e2e/tests/smoke.spec.ts                  E1
.github/workflows/ci.yml                 + passo 9: build dos fronts, playwright install --with-deps chromium, e2e
```

## `serve.ts`

- Porta 9000 → `apps/admin/dist/spa`; porta 9002 → `apps/loja/dist/spa` (para qualquer host `*.loja.localhost`).
- Arquivo existe → serve com o `Content-Type` certo. Rota sem extensão → `index.html`. O mesmo que a CloudFront Function faz (13).
- `/api/*` → `http://localhost:3000`, repassando método, corpo, cookies, `Set-Cookie`, `Origin` e `Content-Type`. É o papel do CloudFront.
- O `ALLOWED_ORIGINS` da API no E2E inclui `http://localhost:9000`.

## E1

Exatamente o roteiro da seção 15: o dono de `forno-alto` entra no admin, cria "Centro", liga "Aberta", abre `http://forno-alto.loja.localhost:9002` e vê "Centro · Aberta agora". Depois abre `nonna-verde.loja.localhost:9002` e confere que "Centro" não aparece.

- Use seletores por papel e texto (`getByRole`, `getByText`), não classes CSS do Quasar.
- A loja tem `Cache-Control: max-age=10`; abra a loja numa página nova depois de ligar a unidade, para não depender de cache.

## Critérios de aceite

- `npm run e2e` passa local e no CI.
- O E1 falha se o interruptor não chamar a API (prova: no PR, mostre uma execução com a rota `open` quebrada de propósito falhando).

## Fora do escopo

Testes E2E além do E1.
