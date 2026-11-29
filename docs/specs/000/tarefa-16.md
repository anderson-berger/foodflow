# T16 — Deploy de prod por SHA

> Spec: seção 13 ("Um artefato, promovido"), decisões 23 e 57 · Depende de: T15b · Revisão Opus: não

## Arquivos

```
.github/workflows/deploy-prod.yml   workflow_dispatch com input `sha`; environment production (aprovação manual)
docs/runbooks/deploy.md             como promover, como voltar para um SHA anterior, o que fazer se a migration falhar
```

## Comportamento

- Os mesmos passos do `deploy-stage.yml`, com os artefatos do bucket para o SHA informado. **Nada é recompilado.**
- Antes de começar, confere que os quatro artefatos daquele SHA existem no bucket e que o SHA já passou por stage (um deploy de stage bem-sucedido com o mesmo SHA, consultado pela API do GitHub). Senão, para.
- Smoke em `https://admin.<dominio>/api/health` pelo CloudFront.

## `deploy.md` precisa responder

- Como promover o que está em stage.
- Como voltar: promover um SHA anterior. Explicar que **migration não volta** com isso; por isso toda migration é compatível com o código anterior (5.6), e o SHA anterior roda sobre o schema novo.
- O que fazer se o `dbmate up` falhar no meio.

## Critérios de aceite

- Promoção de um SHA testado em stage, com aprovação, funciona.
- Tentativa com SHA que não passou por stage para antes de qualquer mudança.

## Fora do escopo

Blue/green, canary, rollback automático.
