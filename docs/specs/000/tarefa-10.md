# T10 — Leitura pública da loja

> Spec: seções 10.3 (última linha), 10.2 (`PublicStore`), 9 (Cache-Control), 6.1 (regra sem aninhamento), 15 (U6) · Depende de: T08 · Revisão Opus: não

## Arquivos

```
apps/api/src/modules/units/units.public.routes.ts   GET /api/public/stores/by-host/:host (public: true)
apps/api/src/modules/units/units.service.ts         + getPublicStore(host, clock)
apps/api/src/modules/units/index.ts                 exporta também o registro da rota pública
apps/api/src/modules/units/__tests__/units.public.test.ts   U6
```

## Comportamento

1. `:host` validado com Zod: minúsculo, sem porta, só caracteres de hostname, até 253 caracteres. Inválido → `400`.
2. **Antes** de qualquer transação: `tenantDomainsRepo.findByHost(host)` e `tenantsRepo.findById` (globais). Não achou, ou tenant `suspended` → `404 not_found`.
3. Depois: `withTenant({ tenantId, accountId: null }, tx => unitsRepo.listAll(tx))`.
4. Resposta `PublicStore`: `storeName` = nome do tenant; unidades por nome, só os campos do `pick` de 10.2.
5. Header `Cache-Control: public, max-age=10`.

## Critérios de aceite

- U6.
- A resposta não tem `version`, `createdAt`, `tenantId` nem nenhum campo fora do `PublicStore` (o teste compara as chaves).
- Host com porta (`forno-alto.loja.localhost:9002`) → `400`, para pegar um front que use `location.host` por engano (10.7).

## Fora do escopo

Tema, horário de funcionamento, cardápio.
