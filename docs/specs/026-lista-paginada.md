# 026 — Lista de restaurantes paginada

## Contexto

Na `main`, `GET /platform/tenants` traz todos os restaurantes e calcula a situação de cada um com um `withTenant` por linha. Com milhares no banco local, a tela da plataforma trava.

A correção já foi feita no commit `30e10d6` (10/12), na branch local `fix/plataforma-lista-paginada`, mas nunca entrou na `main`:
- a branch saiu do PR #165;
- registrou a decisão **161**, que o PR #166 usou para outra coisa;
- o trecho do ROADMAP dela está velho.

Objetivo: levar a mesma correção para a `main` sem mudar o comportamento. Ela entra como tarefa nova, num commit só.

## Números conferidos (main + worktrees abertas)

- Decisões: a `main` vai até a 201. A worktree da 024 (horários) usa a 202 e a da 025 (endereço no checkout) usa a 203. **Esta usa a 204.**
- Specs: 024 (horários) e 025 (endereço no checkout) estão tomadas. **Esta é a 026.**
- Simulação do merge (`git merge-tree`): o código entra sem conflito, inclusive a plataforma depois da 018 e o `platform-admin.service.ts`, que mudou com o suporte. Só `docs/ROADMAP.md` e `docs/decisoes.md` conflitam.

## Como funciona (sem mudança em relação ao commit original)

- `GET /platform/tenants?page&pageSize&q` devolve `{ items, total, page, pageSize }`, com 20 por página, do mais novo para o mais antigo.
- A busca por nome (sem acento e sem diferença de maiúsculas) ou por slug é feita no servidor. `%` e `_` contam como texto comum.
- A situação é calculada só para a página.
- A tela usa `q-pagination` pelo total, mostra a faixa ("21–40 de 175") e guarda a busca e a página na URL.
- O endpoint é só do operador da plataforma e consulta o repositório global (`tenants.repo.ts`), que não passa por RLS. Nenhum dado de tenant fica exposto a outro tenant.

## Arquivos (os do commit `30e10d6`)

- `packages/contracts/src/platform.ts`: schemas da query e da resposta paginada.
- `packages/api-client/src/platform.ts` e o teste dele: parâmetros `page`, `pageSize` e `q`.
- `apps/api/src/platform/db/global-repos/tenants.repo.ts`: `limit`/`offset`, `count` em paralelo e busca com `%`, `_` e `\` escapados. O acento sai por `translate`, porque o `unaccent` não está instalado.
- `apps/api/src/modules/platform-admin/platform-admin.{routes,service}.ts` e os testes: situação calculada só para a página.
- `apps/platform/src/pages/TenantListPage.vue`, `components/TenantTable.vue`, `pages/TenantNewPage.vue` e os testes: paginação e URL.
- Docs: `docs/domains/platform.md` e `docs/specs/010-admin-plataforma.md`. A referência "decisão 161" passa a ser **204**.
- `docs/decisoes.md`: a linha nova entra como **204**. A 161 atual fica intacta.
- `docs/ROADMAP.md`: descartar o trecho da branch. No "Onde estamos" (Marco 3), acrescentar que a 026 (lista paginada; decisão 204) está em revisão.
- `docs/specs/026-lista-paginada.md`: este plano.

## Etapas

1. Criar a worktree no scratchpad, com a branch `feat/026-lista-paginada` criada da `origin/main` com `--no-track`.
2. Aplicar `git cherry-pick -n 30e10d6`. Resolver `decisoes.md` (a linha vira a 204) e `ROADMAP.md` (fica o da `main`, mais a linha da 026). Trocar "161" por "204" nos outros docs.
3. Gravar a spec 026.
4. Rodar `npm ci` na worktree e a verificação completa. Se algo falhar por causa do que a `main` mudou desde o PR #165, a correção vai para o Sonnet com o prompt padrão. Se for de poucas linhas, eu faço direto.
5. Revisar o diff. Ler a fundo `tenants.repo.ts`, por causa do SQL e do escape da busca.
6. Fazer um commit: `fix(plataforma): lista de restaurantes paginada no servidor (026)`. Entregar o comando de push.
7. Apagar a branch local antiga `fix/plataforma-lista-paginada`, que fica sem uso.

## Critérios de aceite

- `GET /platform/tenants` sem parâmetros devolve no máximo 20 itens, com `total` certo.
- `q` acha "pizzaria são joão" buscando "SAO JOAO". Busca por `%` não devolve tudo.
- A situação é calculada só para os itens da página (teste de rota).
- A tela mostra a faixa e a paginação, e recarregar a página mantém a busca e a página (pela URL).
- A decisão 161 da `main` continua igual, e a 204 existe e descreve a paginação.
- A verificação completa passa.

## Como testar (você, na tela)

1. `npm run dev` e abra a plataforma (porta 9100).
2. Com muitos restaurantes no banco local, a lista abre rápido e mostra "1–20 de N".
3. Vá para a página 3 e recarregue: continua na página 3.
4. Busque um nome sem acento e em maiúsculas: o restaurante aparece, e a contagem muda.
5. Limpe a busca: volta à página 1 com o total completo.

## Decisões

- Respeita a 156 (plataforma em Quasar puro) e a 161 atual (largura do admin).
- Nova: **204**, a lista da plataforma paginada no servidor. Revê a busca no front da spec 010.
