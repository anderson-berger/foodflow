# `plataforma/aceite` — A 010 de ponta a ponta, revogação com suporte e fechamento

> Spec [010](../010-admin-plataforma.md): seções 2, 4.1 (A6), 10 e 11 (P3, P14, P15); decisão 159 · Depende de: todas as tarefas da 010 · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/plataforma-aceite` · Commit: `test(plataforma): 010 de ponta a ponta e revogação desliga o suporte (plataforma/aceite)`
> Escrita contra a `main` em `02db9e8`.

## Objetivo

Fechar a 010 com quatro entregas:

1. **A6 (decisão 159):** o `platform:operator-revoke` desliga também os vínculos de suporte ativos do operador. Hoje ele só revoga a linha em `platform_operators`, e o operador revogado segue entrando no admin do restaurante pelo vínculo `support`;
2. o e2e P15: o operador cria o restaurante, o dono define a senha pelo link e entra no admin, o operador entra como suporte, cria a unidade e sai, e por fim suspende o restaurante e a loja some;
3. as capturas do P14, olhadas;
4. o roteiro de implantação (`docs/guides/implantacao.md`): o passo a passo que vamos seguir com o primeiro cliente.

Fora a A6, esta tarefa não muda código de produção. Se o e2e só passar mudando uma tela, uma rota ou um contrato, pare e relate.

## A6: revogar desliga o suporte

Regra da spec (4.1): "Revogar o operador desliga também os vínculos `support` ativos dele, em todos os restaurantes, inclusive os suspensos. Cada vínculo desligado grava `support.leave` na auditoria."

Em `revokeOperator` (`apps/api/src/cli/platform-operator.ts`), nesta ordem:

1. Acha a conta e confere que é operadora ativa. Sem isso, o erro de hoje, sem mexer em nada.
2. Lista os restaurantes em que a conta tem membership `support` ativa. A RLS só deixa ler as memberships da própria conta sem tenant ativo (`own_memberships_read`): use o caminho do `membershipsRepo.listByAccount`, numa transação de conta. Se o `listByAccount` filtrar restaurante suspenso, escreva uma consulta irmã no mesmo repositório que não filtre: o suspenso também tem de ser desligado.
3. Para cada um, um `withTenant` com o `disableSupport` do `platform-admin` e uma linha `support.leave` em `platform_audit`, na mesma transação. `operator_account_id` é a própria conta revogada, e `details` leva `{ "reason": "operator.revoke" }`.
4. Por último, revoga a linha em `platform_operators`.

A ordem importa. Se o passo 3 falhar no meio, o operador ainda está ativo, e rodar o comando de novo termina o serviço. Ao contrário, um segundo `revoke` falharia com "Não há operador ativo" e deixaria vínculos ligados.

A saída do CLI diz quantos vínculos desligou: `Operador revogado. Vínculos de suporte desligados: 2.` (ou `: 0.`).

Não reaproveite o `leaveSupport` do serviço se isso obrigar o CLI a importar rota ou contexto HTTP. O que se reaproveita é o `disableSupport` do repositório e a função que grava a auditoria. Se o `depcruise` reclamar do CLI importando o repositório de outro módulo, exporte uma função pelo `index.ts` do `platform-admin` (por exemplo, `disableSupportOfAccount(accountId)`) e chame essa.

## Arquivos

```
apps/api/src/cli/platform-operator.ts                  A6
apps/api/src/cli/__tests__/platform-operator.test.ts   + casos da A6
apps/api/src/modules/platform-admin/...                 só se precisar exportar a função da A6
apps/api/src/platform/auth/memberships.repo.ts         só se precisar da consulta sem filtro de status do tenant
e2e/serve.ts                                           + site platform na porta 9100
e2e/playwright.config.ts                               + origem http://127.0.0.1:9100 como platform no ALLOWED_ORIGINS
e2e/tests/plataforma.spec.ts                           novo: E8 (P15)
docs/guides/implantacao.md                             novo
docs/domains/platform.md                               + revogação desliga o suporte; + seção curta do e2e
```

**Moldes:**
- o e2e: o `smoke.spec.ts` (login no admin, criar unidade, abrir a loja num contexto novo) e o `cupons.spec.ts` (um teste, um `test.step` por etapa);
- o CLI: os testes que já existem em `platform-operator.test.ts`;
- o roteiro: o `docs/guides/demo-montador.md` (seções curtas, comandos prontos para copiar).

## O e2e (`plataforma.spec.ts`)

Um teste, `E8: operador cria o restaurante, o dono entra, o suporte implanta e a suspensão tira a loja do ar (P15)`. Três contextos de navegador, um por pessoa: **operador na plataforma** (`http://127.0.0.1:9100`), **dono no admin** (`http://localhost:9000`) e **operador no admin** (`http://localhost:9000`). Os hosts diferentes são obrigatórios: o navegador não separa cookie por porta.

O operador é o `operador@foodflow.test` do `dev:seed`, com a senha `DEV_PASSWORD`. O global-setup já roda o `dev:seed` no banco do e2e.

| Etapa | O que faz | Confere |
|---|---|---|
| 1. Plataforma | Login do operador. **Novo restaurante**: nome "Cantina Aceite", slug `cantina-aceite`, dono "Dona Aceite", e-mail `dona@cantina-aceite.test` | A tela mostra o link do dono. Guarde o link lido da tela |
| 2. Lista | Volta para a lista | A linha "Cantina Aceite" tem o selo "Acesso pendente" |
| 3. Senha | No contexto do dono, abre o link | "Olá, Dona Aceite". Define a senha duas vezes e cai no login com "Senha definida" |
| 4. Dono | Login do dono com a senha nova | Entra no admin da Cantina Aceite |
| 5. Suporte | Na plataforma, abre o detalhe e clica em **Entrar como suporte** | Aparece o link do admin. Na lista, o selo "Suporte ativo" |
| 6. Implantação | No contexto do operador no admin, login com a própria senha e escolha da Cantina Aceite, se o admin pedir | A faixa "Modo suporte" no topo. Cria a unidade "Centro", como o `smoke.spec.ts` faz |
| 7. Sair | Toca em **Sair do suporte** na faixa | O admin volta ao login com o aviso de suporte encerrado. Na plataforma, depois de recarregar, o selo "Suporte ativo" sumiu |
| 8. Suspender | Na plataforma, **Suspender** | A auditoria do detalhe mostra, nesta ordem a partir do topo: suspensão, saída do suporte, entrada no suporte, criação |
| 9. Loja | Contexto novo em `http://cantina-aceite.loja.localhost:9002/` | A loja responde como inexistente, igual a um slug que nunca existiu |
| 10. Conta suspensa | Num contexto novo, login do dono | "Esta conta está suspensa. Fale com o suporte." |

Notas:

- **Antes da etapa 8**, abra a loja uma vez com o restaurante ativo e confira que ela responde (ainda vazia: o restaurante nasce ativo; seção 13 da spec). Sem isso, a etapa 9 passaria mesmo se a loja nunca tivesse existido.
- Leia os componentes antes de escrever os seletores: as páginas de `apps/platform/src/`, a `SetPasswordPage` e o `SupportBanner.vue` do admin, e o aviso de conta suspensa no login. Use papéis e rótulos acessíveis, não classes CSS.
- Os textos da auditoria estão em `apps/platform/src/tenants/`. Confira a frase exata de cada ação ali, não invente.
- Este arquivo roda depois do `montador.spec.ts` e antes do `produtos.spec.ts`, por ordem alfabética. Ele só cria um restaurante novo; não toca no forno-alto nem no nonna-verde. Rode o `npm run e2e` inteiro e confira que os 14 que já existem continuam passando.
- O link do dono não pode ir para o log do teste. Guarde numa variável e use; não faça `console.log`.

### A plataforma no e2e

- `e2e/serve.ts`: um terceiro site, `{ port: 9100, app: 'platform' }`. O `npm run e2e` já faz o build do `apps/platform`. Confira que o servidor responde em `127.0.0.1:9100`, e não só em `localhost`.
- `e2e/playwright.config.ts`: `ALLOWED_ORIGINS` ganha `'http://127.0.0.1:9100': 'platform'`. O `webServer` dos fronts passa a esperar também a 9100, se o Playwright permitir mais de uma URL; senão, deixe como está e confira que o teste não corre antes da plataforma subir.
- Nada mais muda na configuração: nem `workers`, nem `retries`, nem a ordem dos arquivos.

## Capturas (P14)

A 1440 px e a 390 px, com dados reais do `dev:seed` mais a Cantina Aceite:

- plataforma: login, lista (com um "Acesso pendente" e um "Suporte ativo"), cadastro com o link na tela, detalhe com o cartão "Situação" e a auditoria;
- admin: "definir senha", a faixa "Modo suporte" e o aviso de conta suspensa no login.

São 14 imagens. Guarde todas numa pasta do seu scratchpad e ponha os caminhos completos no relatório. Olhe cada uma antes de entregar: texto cortado, rolagem lateral a 390 px, botão fora da tela ou sobreposição é defeito. Se um defeito pedir mudança de tela, pare e relate; não corrija aqui.

Use o `npm run dev` só com as portas livres. O e2e precisa do dev parado.

## O roteiro (`docs/guides/implantacao.md`)

Em português, com frases curtas. É o que o operador segue com um cliente de verdade. Seções:

1. **Antes:** criar o operador (`npm run platform:operator-add`) e revogar (`platform:operator-revoke`, que agora desliga o suporte). O endereço da plataforma ainda está em aberto (seção 13 da spec); em local, `http://127.0.0.1:9100`.
2. **Cadastrar:** os campos, o slug que vira o endereço da loja, e o link de 72 h mandado pelo WhatsApp com a mensagem pronta da tela.
3. **Primeiro acesso do dono:** o que ele vê, e o "gerar outro link" se o link venceu ou se perdeu.
4. **Implantar:** entrar como suporte, entrar no admin com a própria senha, o que configurar (unidades, cardápio, funcionamento, aparência), e sair do suporte. Lembre que a loja já responde no endereço durante a implantação.
5. **Acompanhar:** o que cada número da situação quer dizer e o que fazer quando ele sobe (cancelados sem aceite, falhas).
6. **Suspender e reativar:** o efeito na loja e no admin.

Cada afirmação tem que bater com o código. Na dúvida, abra o arquivo e confira. Nada de passo que o sistema ainda não faz.

## Testes

Casos novos em `platform-operator.test.ts`:

| Caso | Esperado |
|---|---|
| Revogar operador com suporte ativo em dois restaurantes, um deles suspenso | Os dois vínculos ficam `disabled`; duas linhas `support.leave` com `reason: operator.revoke`; a linha em `platform_operators` fica revogada; a saída diz 2 |
| Revogar operador sem suporte ativo | Só a revogação; a saída diz 0; nenhuma linha de auditoria |
| Revogar quem não é operador ativo | O erro de hoje; nenhum vínculo muda, mesmo se a conta tiver `support` ativo |
| Sessão `admin` aberta do operador no restaurante, depois do revoke (P3) | A próxima requisição em `/staff/*` daquele restaurante dá `403` |
| Vínculo de outro operador no mesmo restaurante | Continua ativo |

E mais:

- `npm run e2e`: o E8 passa, e os 14 que já existiam continuam passando;
- a verificação de sempre: `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test`. O `format:check` também cobre os `.md`.

### Testes que mudam

Nenhum. Se um teste existente quebrar, pare e relate.

## Os critérios da seção 11

Esta tarefa fecha a 010. No relatório, uma tabela com P1 a P15: para cada critério, o teste que o cobre (arquivo e nome do caso) ou a captura. Os de P1 a P13 já foram feitos nas tarefas anteriores; ache o teste e confira que a asserção bate com o "Esperado" da spec. Se algum não tiver teste, ou se o teste conferir menos do que a spec pede, relate. Não escreva o teste que falta sem avisar.

## Fora do escopo

- Criar ou revogar operador pela tela (A1).
- Avisar o operador revogado no admin. Ele recebe o mesmo `403` de quem saiu do suporte.
- Corrigir telas por causa das capturas: relate.
- O endereço definitivo da plataforma e a CSP de stage e prod.

## Ao terminar

Relatório da etapa 5 com:

- os casos da A6, um a um;
- as dez etapas do E8 e a saída do `npm run e2e`;
- os caminhos das 14 capturas e o que você viu em cada uma;
- a tabela P1 a P15;
- a lista das afirmações do `implantacao.md`, cada uma com o arquivo que a confirma.

Confira `git status --short --ignored`. Faça um commit local, sem push.
