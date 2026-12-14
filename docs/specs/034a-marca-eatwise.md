# 034a — Marca EatWise, slugs reservados, uma conta AWS e DNS

Status: concluída em 14/12/2026 (decisão 218). Branch `feat/034a-marca-eatwise`, da `main` 71d9d81.

## Contexto

A spec 034 (PR #222) definiu o nome EatWise e os endereços. Antes da 034c (deploy de stage), o nome visível e os slugs reservados precisam estar no código. Os docs também precisam dos domínios novos.

Você decidiu usar **uma conta AWS só**, nova e dedicada, com stage e prod juntos. Isso muda a decisão 55 e o runbook, que hoje manda criar 3 contas. Faltam ainda no runbook os passos das zonas no Route 53 e da troca dos servidores DNS no Registro.br.

## Objetivo

Os três apps mostram "EatWise". Os slugs `painel`, `stage`, `entrar`, `blog`, `ajuda`, `status` e `docs` dão `422 slug_reserved`. O runbook leva você, passo a passo, até a conta única e o DNS prontos para a 034c.

## Arquivos

**Código**
- `packages/contracts/src/brand.ts`: `BRAND.name = 'EatWise'`.
- `packages/contracts/src/platform.ts`: `RESERVED_SLUGS` ganha os 7 nomes que faltam (o `mail` já está).
- `apps/{admin,loja,platform}/package.json`: o `productName` vira "EatWise Admin", "EatWise Loja" e "EatWise Plataforma". O `name` (`@foodflow/*`) não muda (decisão 82).
- Testes: em `apps/platform/src/__tests__/whatsapp-message.test.ts` e `tenant-new.test.ts`, o texto esperado passa a usar `BRAND.name` em vez de "FoodFlow" fixo. Em `packages/contracts/test/platform.test.ts`, um caso com cada slug novo. Em `apps/api/src/modules/platform-admin/__tests__/platform-admin.routes.test.ts`, um caso que cria o tenant `painel` e recebe `422 slug_reserved`. No `platform-admin.mapper.test.ts`, o host de exemplo vira `forno-alto.eatwise.com.br`.
- A migration `20261201000001_platform_globals.sql` não muda: ela já foi aplicada, e o domínio aparece só num comentário.

**Docs**
- `docs/decisoes.md`: **decisão 218** (número conferido: a `main` vai até a 217, e as branches abertas usam a 212 e a 213). Ela diz:
  - uma conta AWS só, dedicada ao EatWise, com stage e prod;
  - a separação é por nome com o stage (`foodflow-stage-*`, `/foodflow/<stage>/…`) e por environment do GitHub;
  - o Identity Center fica na própria conta;
  - as contas separadas voltam a ser estudadas depois de validar o produto;
  - muda a 55 e a parte "conta" da 54 e da 57.

  A linha da 55 passa a dizer "Mudada pela 218".
- `docs/runbooks/bootstrap-aws-neon.md`, reescrito para uma conta:
  - seção 1: conta nova, root com MFA, sem criar contas filhas;
  - seção 2: Identity Center na mesma conta;
  - seção 3: um orçamento só;
  - seção 4: um provedor OIDC e três papéis (`github-deploy-stage`, `github-deploy-prod`, `github-artifacts`);
  - seção 9: parâmetros SSM de stage e de prod na mesma conta;
  - sai a nota da permissão do bucket entre contas;
  - os marcadores `<ID-CONTA-STAGE>` e `<ID-CONTA-PROD>` viram `<ID-CONTA>`.

  Seção nova "**DNS: Route 53 e Registro.br**": criar as zonas hospedadas `eatwise.com.br` e `admineatwise.com.br`, copiar os 4 servidores NS de cada uma, trocar os servidores DNS no painel do Registro.br e conferir com `dig NS`. Escrita para quem não é da área, com o "como conferir" ao fim, igual às outras seções.
- `docs/specs/000-base-ponta-a-ponta.md`:
  - os domínios viram os da decisão 215 (`painel.eatwise.com.br`, `<slug>.eatwise.com.br`, `stage.`…), na tabela de ambientes, no diagrama, no `STORE_BASE_DOMAIN`, nos certificados e no DNS;
  - a parte das contas segue a 218: uma conta, zonas sem delegação e o bucket de artefatos na mesma conta;
  - a T15a e a T15b citam a conta única.
- `docs/specs/034-colocar-no-ar.md`: "Certificados e DNS" passa a ter as duas zonas na conta única, sem delegação para outra conta. "O que o usuário faz por fora" aponta para a seção nova do runbook.
- `docs/ROADMAP.md`: na linha da 034, o PR #222 e a 034a concluída. A linha do PR entra aqui (regra: o PR da anterior vai na próxima).
- A decisão 16 e as linhas antigas do `decisoes.md` ficam como histórico, sem troca de domínio.

## Etapas

1. Criar a worktree e a branch; gravar este plano em `docs/specs/034a-marca-eatwise.md`.
2. Sonnet: código e testes (marca, slugs, productName, testes).
3. Sonnet: docs (decisão 218, runbook, spec 000, spec 034).
4. Verificação completa.
5. Opus revisa o runbook a fundo (é o que você vai executar), atualiza o ROADMAP e faz um commit: `feat(marca): EatWise, slugs reservados e conta AWS única (034a)`.

## Critérios de aceite

- O nome visível é EatWise nos três apps (título da aba, login, mensagem de WhatsApp da plataforma).
- `node tools/lint/brand.ts …` passa (dentro do `npm run lint`).
- Criar o tenant `painel` (e cada slug novo, no teste do contrato) dá `422 slug_reserved`.
- `grep -rn "foodflow\.menu\|foodflow\.com\.br" docs apps packages` só acha o histórico (decisão 16 e as linhas antigas de `decisoes.md`) e o comentário da migration.
- O runbook não cita mais 3 contas, Organizations com contas filhas nem `<ID-CONTA-STAGE>`/`<ID-CONTA-PROD>`, e tem a seção de DNS.
- A decisão 218 existe, e a 55 está marcada "Mudada pela 218".

## Como testar (você, na tela)

1. `npm run dev`: abrir o admin (`localhost:9000`) e ver "EatWise" no login e na aba.
2. Abrir a plataforma (`127.0.0.1:9100`): ver "EatWise" no login; em "Novo restaurante", tentar o slug `painel` e ver a recusa de nome reservado.
3. Na mesma tela, criar um restaurante de teste e conferir que a mensagem do WhatsApp diz "acesso ao EatWise".
4. Ler a seção "DNS: Route 53 e Registro.br" do runbook e ver se dá para seguir sem ajuda.

## Decisões

- Respeita: 82 (identificadores internos não mudam), 214 e 215 (nome e endereços), 147 (slugs reservados).
- Nova: **218** (uma conta AWS); muda a 55.

## Verificação

`npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` (sem migration nova, então sem `lint:sql`).
