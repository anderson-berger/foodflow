# FoodFlow — Fluxo de desenvolvimento com IA

> Protocolo obrigatório (decisão 195, que substitui o ciclo das decisões 84, 98 e 187). Objetivo: mais entrega com menos token. Planejar no plan mode, executar com o Sonnet, pesquisar com o Haiku, um commit por tarefa, e o teste de tela é seu.

## 1. Papéis

| Quem | Faz |
|---|---|
| **Você (o usuário)** | Decide o que vem, aprova o plano, testa as telas à mão, faz push, abre o PR e faz o merge |
| **Opus (sessão principal)** | Planeja no plan mode, chama os subagentes, revisa, atualiza os docs e faz o commit |
| **Sonnet (subagente)** | Implementa o plano aprovado e roda a verificação. Não faz commit |
| **Haiku (subagente `Explore`)** | Pesquisa no código: onde está, qual padrão segue, quem usa. Devolve a conclusão, não os arquivos |

O Opus não lê arquivo inteiro para se situar: pede ao Haiku. Não implementa: chama o Sonnet. Exceção: um ajuste de poucas linhas, que ele faz direto.

## 2. Unidade de trabalho

**Uma tarefa = um plano = uma branch = um commit = um PR.**

| Item | Padrão | Exemplo |
|---|---|---|
| Plano | `docs/specs/NNN-<nome>.md` | `docs/specs/020-turno.md` |
| Branch | `feat/NNN-<nome>`, da `main` atualizada, com `--no-track` | `feat/020-turno` |
| Commit | Um, com plano, código, testes, docs, decisão e ROADMAP juntos | `feat(admin): iniciar turno (020)` |

- Nada é commitado durante o planejamento. O commit só existe depois da execução revisada.
- Ajuste pedido depois da revisão ou do seu teste vira **commit novo** na mesma branch. Commit já empurrado não é reescrito.
- Funcionalidade grande demais para uma sessão vira **várias tarefas** (020, 021…), cada uma com o seu plano, a sua branch e o seu PR. Não há mais pasta `docs/specs/NNN/` com arquivos de tarefa. As pastas até a 019 ficam como histórico.
- Tarefa do tamanho certo: o Sonnet faz numa sessão, e você testa em até 15 minutos.

## 3. Os três portões

Nada passa deles sem a sua palavra explícita:

1. **Aprovar o plano**: a aprovação do plan mode. Ela também autoriza criar a branch, executar e commitar.
2. **Push e PR**: seus. O terminal do agente não tem credencial do GitHub.
3. **Merge**: sempre seu.

## 4. O ciclo

### Etapa 0 — Estado real

```
git fetch origin --prune && git log --oneline -3 origin/main && git status --short && git branch --show-current
```

E o "Onde estamos" do `ROADMAP.md`. Se divergirem, vale o repositório, e a divergência é dita primeiro.

### Etapa 1 — Plano (plan mode)

O Opus entra no plan mode. A pesquisa vai para o Haiku (`Explore`). O plano tem:

- **objetivo**, em duas linhas;
- **como funciona**, em até 10 linhas e sem jargão, quando o módulo é novo ou tem risco (tenant, auth, pagamento, dinheiro);
- **arquivos**, com caminho, e o que muda em cada um;
- **etapas** da execução;
- **critérios de aceite**, verificáveis;
- **como testar**: 3 a 5 passos para você seguir na tela;
- **decisões**: as que ele respeita e as novas, com o número conferido na `main` e nas branches abertas.

Você aprova ou pede ajuste. **← Portão 1**

### Etapa 2 — Execução (Sonnet)

O Opus:

1. cria a branch da `main` atualizada, numa worktree quando houver outra sessão aberta;
2. grava o plano em `docs/specs/NNN-<nome>.md`;
3. chama o subagente com `model: sonnet` e este prompt:

```
Implemente o plano docs/specs/NNN-<nome>.md na worktree <caminho>, branch feat/NNN-<nome>.
Não faça commit nem push. Não amplie o escopo. Se algo invalida o plano, pare e relate.
Rode: npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
(e npm run lint:sql se mexer em migration).
Economize token (decisão 205):
- Durante o trabalho, rode só os testes dos arquivos afetados (npx vitest run <arquivos>).
  A verificação completa roda uma vez, no fim. Se falhar, corrija, rode de novo só o que
  falhou e depois a completa uma última vez.
- Não espere com sleep nem confira várias vezes. Comando longo vai em segundo plano
  (run_in_background), e você espera a notificação.
- Não tire captura de tela nem leia imagem.
- Leia só o trecho necessário (grep -n e depois sed -n), não o arquivo inteiro.
Relate em até 15 linhas: arquivos alterados, resultado da verificação, cada critério de aceite (ok ou não), pendências.
```

### Etapa 3 — Revisão e commit (Opus)

- Lê o relatório e o `git diff --stat`. Lê a fundo só o que mexe em tenant, auth, pagamento ou migration.
- Confere cada critério de aceite. Testes verdes não bastam.
- Atualiza `docs/domains/`, `decisoes.md` e o ROADMAP (status e "Onde estamos").
- Faz **um commit** e entrega o comando de push pronto.

### Etapa 4 — Seu teste, PR e merge

Você segue o "como testar" do plano. Se algo falhar, o Opus corrige num commit novo. Depois, push e PR **← Portão 2**, e merge **← Portão 3**.

O número do PR entra no ROADMAP no commit da próxima tarefa.

## 5. Verificação

Vai pelo risco do commit (decisão 206):

| Caso | Basta |
|---|---|
| Só docs (spec, ROADMAP, decisões, conflito de texto) | `npm run format:check` |
| Merge da `main` que traz código nos arquivos da tarefa | `npm run typecheck` e os testes dos pacotes afetados (`npx vitest run <caminhos>`) |
| Commit da tarefa (código novo ou alterado) | a verificação completa, abaixo |

Verificação completa:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Mais `npm run lint:sql` com migration. Não há e2e, e não há captura de tela obrigatória: as telas são testadas por você (decisão 195).

## 6. Como o Opus se comunica

Curto. No fim de cada etapa, três linhas:

> **Feito:** o que foi entregue.
> **Falta:** o que ainda falta, e de quem.
> **Você:** o que depende de você (ou "nada").

Quando há decisão: a recomendação, o porquê e o que acontece com a alternativa. Nada de resumo do que já foi dito.

## 7. Convenções de Git

| Item | Padrão |
|---|---|
| Branch de tarefa | `feat/NNN-<nome>` |
| Branch de ajuste | `fix/assunto`, para correção pequena fora de plano |
| Branch de docs | `docs/assunto`, só para processo ou decisão avulsa |
| Commit | `tipo(modulo): descrição (NNN)`; tipos `feat`, `fix`, `test`, `docs`, `chore` |
| PR | Um por tarefa, contra a `main`, merge commit |
| Base | Sempre a `main` atualizada |

## 8. Regras fundamentais

1. O ROADMAP é o único lugar com status. Os planos guardam o escopo técnico, e o `decisoes.md`, as decisões.
2. Decisão de arquitetura aprovada é respeitada; mudar exige decisão nova.
3. Não executar sem plano aprovado. Não fazer push nem merge.
4. Não mudar escopo em silêncio: se algo invalida o plano, parar e relatar.
5. Não declarar pronto sem conferir os critérios de aceite.
6. Não repetir análise já documentada.
7. Explicar as decisões técnicas de modo que você acompanhe e aprenda.

## 9. Economia de contexto

A cada resposta, o modelo relê a conversa inteira. Uma sessão longa custa cada vez mais por passo (decisão 115).

1. **Uma tarefa, uma sessão.** No fim, `/clear` ou sessão nova. A etapa 0 reconstrói o estado pelo repositório.
2. **Teto de cerca de 150 mil tokens.** Passou disso, `/compact` ou sessão nova.
3. **Subagente para ler e para escrever código.** O contexto do Opus recebe só a conclusão do Haiku e o relatório do Sonnet.
4. **Ler só o trecho necessário.** Documento grande, `git diff` e `git log`: `grep -n` ou `--stat` primeiro, depois só a parte que importa.
5. **Sem imagem por padrão.** Captura de tela só quando você pedir.
6. **Tarefa grande, executor em partes.** Se o plano prevê muitos arquivos ou mais de uma camada, o Opus chama o executor mais de uma vez, cada vez com uma parte do plano. Nenhuma execução acumula contexto demais (decisão 205).
7. **O prompt do executor é o da etapa 2.** Ele leva as regras de economia, e o Opus não as tira.

## 10. Specs no Claude web

Planos grandes podem nascer numa conversa no Project FoodFlow do Claude web. O entregável sempre vira arquivo no repositório (decisão 26). O repositório é a fonte da verdade.
