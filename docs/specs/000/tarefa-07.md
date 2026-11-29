# T07 — Autorização

> Spec: seção 8, 15 (Z1) · Depende de: T06 · **Revisão Opus: sim**

> **Ajuste de ordem:** o Z3 testa endpoints de Unidades e foi para a T08. As constantes de `authz.ts` já vieram na T06.

## Arquivos

```
apps/api/src/platform/authz/require-permission.ts   usado pelo route(): rota com `permission` exige AuthContext e a permissão do papel
apps/api/src/platform/authz/unit-scope.ts           inUnitScope(ctx, unitId), e um helper para filtrar listas por escopo
apps/api/src/platform/http/route.ts                 passa a checar `permission` (antes só registrava)
apps/api/src/platform/authz/__tests__/*.test.ts
apps/api/test/routes.test.ts                        Z1
```

## Regras

- Rota com `permission` só existe sob `/api/staff/*`. O `route()` lança erro na montagem se uma rota com `permission` for registrada fora desse prefixo (senão ela rodaria sem `tenantContext`).
- Falta a permissão → `403 forbidden`. Recurso fora do escopo ou de outro tenant → `404 not_found` (isso é aplicado no service, T08).
- A checagem usa `ROLE_PERMISSIONS[ctx.role]`, nunca o nome do papel em `if`.
- `inUnitScope(ctx, id)`: `ctx.unitScope === 'all'` ou a lista contém o id.

## Critérios de aceite

- Z1: o teste percorre `registeredRoutes` e confirma que toda rota tem `permission` ou `public`.
- Num app de teste com uma rota stub `GET /api/staff/_probe` (`permission: 'units.read'`, registrada só no teste): `courier` → `403`; `kitchen` → `200`; sem sessão → `401`; sem tenant → `403 tenant_not_selected`.
- Registrar uma rota com `permission` fora de `/api/staff` lança erro.
- `inUnitScope` com `'all'`, com lista que contém e com lista que não contém o id.

## Fora do escopo

O módulo Unidades e os testes Z2/Z3 (T08).
