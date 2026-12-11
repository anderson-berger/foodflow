# FoodFlow — Fluxo de desenvolvimento com IA

> Protocolo obrigatório (decisões 84 e 98). Rigoroso nos pontos de controle, leve no resto: o que não é um dos quatro portões não pede confirmação.

## 1. Papéis

| Quem | Faz |
|---|---|
| **Você (o usuário)** | Decide escopo e rumo, valida o entendimento do módulo, aprova nos portões, faz push, abre o PR e faz o merge |
| **Sessão condutora (Opus)** | Etapas 1, 2, 3, a revisão da 5, a 6 e a 7. Escreve specs e tarefas |
| **Sessão executora** (o modelo da tarefa) | Etapas 4 e 5: implementa, verifica e relata. Uma tarefa por sessão, na branch da funcionalidade, com quantos commits precisar |

Modelo de cada etapa (decisão 24): o mais econômico que dá conta.

| Modelo | Quando |
|---|---|
| Haiku | Mudança mecânica e isolada: mover arquivo, trocar import, constante, lint simples |
| Sonnet | Implementação de complexidade média: o padrão já existe no gabarito |
| Opus | Planejar e quebrar specs, revisar tenant, auth, pagamento e migration, decisão de arquitetura |

## 2. Os níveis de trabalho

| Nível | Exemplo | Onde nasce | Tamanho |
|---|---|---|---|
| Marco | O pedido funciona | [`ROADMAP.md`](ROADMAP.md) | Semanas |
| Spec (funcionalidade) | Catálogo geral (004) | `docs/specs/NNN-nome.md`, com o Opus (Claude Code ou Claude web) | 4 a 8 tarefas |
| Tarefa | `catalogo/migration-produtos` | `docs/specs/NNN/<modulo>-<nome>.md`, escrita pelo Opus a partir da spec | 1 sessão, revisável em 15 a 30 min, na branch da funcionalidade |

**Planejamento amplo, implementação incremental** (decisão 98). A funcionalidade é estudada e planejada por inteiro na spec. A implementação vem em tarefas, uma por vez. O aceite de ponta a ponta da spec só fecha na última.

**Uma branch e um PR por funcionalidade entregue** (decisão 186). A spec, os arquivos das tarefas, os contratos, o código, os testes e os docs vão todos na mesma branch, `feat/NNN-<nome>`. Cada tarefa vira um ou mais commits nela. O push e o PR acontecem uma vez, com a funcionalidade completa. Não há PR só de docs nem PR por tarefa.

### 2.1 Estudo do módulo, antes da spec

Funcionalidade com risco (auth, pagamento, pedidos, tenant, dinheiro) começa por uma **sessão de estudo**, separada da que escreve a spec. Nela, você e o Opus entendem o módulo por completo: o domínio, o código que já existe, as regras, os riscos e as alternativas. O que sai dela é a entrada da spec. Em módulo simples, o estudo pode ficar dentro da própria sessão da spec. Quem decide é você, na etapa 2.

Toda spec nova tem a seção **"Como funciona"**: o módulo explicado em até 10 linhas, sem jargão. Você confirma que entendeu antes de aprovar a spec (portão 2). Se a explicação não fecha, a spec não está pronta.

### 2.2 Nome da tarefa

A tarefa é identificada pelo **módulo e pelo que entrega**, não pela posição na spec:

| Item | Padrão | Exemplo |
|---|---|---|
| ID | `<modulo>/<nome>` | `carrinho/persistencia-24h` |
| Arquivo | `docs/specs/NNN/<modulo>-<nome>.md` | `docs/specs/006/pedidos-checkout.md` |
| Branch | A da funcionalidade: `feat/NNN-<nome>` (decisão 186) | `feat/015-cadastro-produto` |

- **Módulo** é a área do produto ou do código: `auth`, `catalogo`, `carrinho`, `loja`, `admin`, `pedidos`, `pagamento`, `db`… Prefira o nome do domínio em [`docs/domains/`](domains/) quando existir.
- **Nome** é curto, em kebab-case, e diz a entrega: `migration-produtos`, `api-publica`, `pagina-produtos`.
- As dependências são escritas pelo ID: "depende de `catalogo/migration-produtos`".
- A spec continua com o número no arquivo, só para a ordem. Na conversa e no ROADMAP, ela é chamada pelo nome.
- Specs até a 005 mantêm os IDs `NNN-Tnn` e os arquivos `tarefa-NN.md`. O nome por módulo vale a partir da 006.

### 2.3 Tamanho da tarefa

Uma tarefa:

- entrega algo verificável sozinho: um teste, uma rota, uma tela;
- cabe numa revisão que você realmente lê, de 15 a 30 minutos;
- toca um módulo ou uma camada, ou é uma fatia vertical fina.

Trabalho mecânico e repetitivo (mover arquivos, trocar imports) vai numa tarefa só, mesmo que mexa em muitos arquivos. Trabalho com decisão ou risco (migration, preço, segurança, tenant) fica separado.

### 2.4 O arquivo da tarefa

**O plano técnico de uma tarefa é o arquivo dela.** O Opus planeja quando quebra a spec em tarefas, e você aprova esse plano na conversa, antes da execução. Por isso, na etapa 3, uma tarefa já escrita só é conferida, não replanejada.

Todo arquivo de tarefa tem: objetivo, arquivos com caminho, código ou contrato já escrito quando houver, módulo de referência, critérios de aceite escritos como teste, fora do escopo, dependências e modelo recomendado. Se o executor precisa perguntar ou inventar estrutura, a tarefa estava aberta demais: volta para o Opus.

## 3. Os quatro portões

Nada passa deles sem a sua palavra explícita:

1. **Começar uma tarefa** (fim da etapa 2).
2. **Aprovar o plano** (etapa 3): a spec com as tarefas, na conversa, ou o plano de uma tarefa que não tinha arquivo ou que precisou mudar.
3. **Push e PR** (etapa 6).
4. **Merge**: sempre seu, nunca automático.

## 4. O ciclo

### Etapa 0 — Estado real (toda sessão nova)

Antes de dizer onde estamos, conferir o repositório, e não a conversa anterior:

```
git fetch origin --prune
git log --oneline -5 origin/main
git status --short && git branch --show-current
```

E ler o "Onde estamos" do `ROADMAP.md`. Se o repositório e o ROADMAP divergirem, vale o repositório, e a divergência é dita antes de qualquer outra coisa.

### Etapa 1 — Seleção da tarefa

- A próxima tarefa é a **primeira Liberada** do ROADMAP, na ordem do marco atual.
- Apresentar o ID e o nome completo, o objetivo, os entregáveis e as dependências (confirmando que estão na `main`).
- **Nunca começar sozinho.** Apresentar não é autorizar.

### Etapa 2 — Alinhamento técnico

- Se a spec e a tarefa estão fechadas: uma linha dizendo isso. Não inventar discussão.
- Se há decisão em aberto, risco ou impacto de arquitetura: apresentar o contexto, as alternativas, a recomendação, **o porquê** e a consequência de cada alternativa. Decisão nova vira linha no [`decisoes.md`](decisoes.md).
- Terminar perguntando se pode seguir. **← Portão 1**

### Etapa 3 — Plano

- **Tarefa já escrita:** conferir o arquivo da tarefa contra a `main` atual (caminhos, imports, o que entrou depois). Responder "vale como está" ou listar os ajustes.
- **Tarefa sem arquivo, ou que precisou mudar:** o Opus escreve o plano com objetivo, estratégia, arquivos, etapas, testes, critérios de aceite, riscos e as decisões de arquitetura que ele respeita.
- **Spec nova:** o Opus quebra em tarefas com nome (seção 2.2), num commit na branch da funcionalidade. A spec traz a seção "Como funciona", que você valida (seção 2.1).
- Nada de implementação antes da aprovação. **← Portão 2**

### Etapa 4 — Execução

A condutora recomenda o modelo e entrega o prompt. Você abre a sessão executora:

```
Execute a tarefa docs/specs/NNN/<modulo>-<nome>.md na branch feat/NNN-<nome>. Siga o README de docs/specs/NNN. Sem push.
```

A executora:

- trabalha na branch da funcionalidade, que nasce da `main` atualizada, numa worktree própria quando outra frente estiver aberta;
- segue a tarefa; **não amplia o escopo nem cria abstração que a tarefa não pede**;
- **para e relata** se algo invalida o plano, em vez de improvisar;
- atualiza a documentação que a tarefa manda atualizar.

### Etapa 5 — Verificação e revisão

A executora roda, na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Mais `npm run lint:sql` se mexeu em migration, `npm run e2e` se a tarefa pede, e a validação manual que a tarefa descreve.

**Testes verdes não bastam:** cada critério de aceite da tarefa é conferido um a um. O relatório diz o que foi feito, os arquivos, os testes e os resultados, os critérios atendidos, as pendências e os riscos.

A condutora revisa (o Opus revisa a fundo quando a tarefa marca "Revisão Opus", e sempre que o diff mexe em tenant, auth, pagamento ou migration) e recomenda **uma** destas:

1. Pronto para PR.
2. Precisa de correções.
3. Precisa de revisão de arquitetura.
4. Precisa de validação manual (diz o quê e como).

### Etapa 6 — Git e PR

A condutora confere e mostra: branch e base certas, working tree limpa, commits, diff sem nada fora do escopo, e que a branch entra na `main` sem conflito.

Você autoriza e faz o push e o PR (o terminal do agente não tem credencial do GitHub). **← Portão 3.** O merge é seu. **← Portão 4**

### Etapa 7 — Atualização

Depois de **conferir o merge no remoto**:

- atualizar o status no `ROADMAP.md` (Concluída, com o PR) e o "Onde estamos";
- liberar o que dependia da tarefa e registrar pendências;
- apresentar a próxima tarefa liberada (volta para a etapa 1).

O ROADMAP é atualizado na própria branch da funcionalidade, a cada tarefa, e vai no mesmo PR. Entre um e outro, a etapa 0 de cada sessão garante que o estado real prevalece.

## 5. Como a condutora se comunica

Ao fim de cada etapa:

> **Onde estamos:** marco e tarefa.
> **O que foi feito:** as entregas.
> **Resultado:** a situação da etapa.
> **Pendências:** o que ainda falta, e de quem.
> **Próximo passo:** a ação recomendada.
> **Aprovação necessária:** o que depende de você (ou "nenhuma").

A próxima tarefa nunca aparece como se já estivesse autorizada. Quando houver decisão, explicar o que se recomenda, por que, e o que acontece com as alternativas.

## 6. Convenções de Git

| Item | Padrão |
|---|---|
| Branch de funcionalidade | `feat/NNN-<nome>` (ex.: `feat/015-cadastro-produto`), com spec, tarefas, código e docs (decisão 186). Antes da 015: uma branch por tarefa |
| Branch de docs | `docs/assunto`, só para docs sem funcionalidade (processo, decisão avulsa) |
| Branch de ajuste | `fix/assunto`, para uma correção pequena fora de spec |
| Commit | `tipo(modulo): descrição (<modulo>/<nome>)`; tipos `feat`, `fix`, `test`, `docs`, `chore`. Até a 005: `tipo(NNN): descrição (Tnn)` |
| PR | Um por funcionalidade, contra a `main`, merge commit |
| Base | Sempre a `main` atualizada; nunca a branch de outra funcionalidade |

## 7. Regras fundamentais

1. O ROADMAP é a referência do planejamento; as specs, do escopo técnico; o `decisoes.md`, das decisões.
2. Decisão de arquitetura aprovada é respeitada; mudar exige decisão nova.
3. Não pular dependência.
4. Não começar tarefa sem autorização.
5. Não fazer push nem merge sem autorização.
6. Não mudar escopo em silêncio.
7. Não declarar pronto sem conferir os critérios de aceite.
8. Não repetir análise já documentada.
9. Toda sessão começa pelo estado real (etapa 0), e cada sessão cuida de uma tarefa só (seção 8).
10. Explicar as decisões técnicas de modo que você acompanhe e aprenda.

## 8. Economia de contexto

A cada resposta, o modelo relê a conversa inteira. Uma sessão longa custa cada vez mais por passo: a maior delas, com 680 mil tokens de contexto, gastou sozinha 30% de tudo o que o projeto gastou até 03/12/2026 (decisão 115).

1. **Uma tarefa, uma sessão.** No fim da tarefa, ou de uma conversa de planejamento, `/clear` ou sessão nova. A etapa 0 reconstrói o estado pelo repositório, então nada se perde.
2. **Teto de cerca de 150 mil tokens de contexto.** Passou disso, `/compact` ou sessão nova. Quem conduz avisa quando a sessão chegar perto.
3. **Ler só o trecho necessário.** Nada de `cat` em documento grande (`ROADMAP.md`, `decisoes.md`, `produto-v1.md`, specs): procurar com `grep -n` e ler a seção com `sed -n` ou com o Read por faixa de linhas. O mesmo vale para `git diff` e `git log`: `--stat` primeiro, depois só o arquivo que importa.

## 9. Specs no Claude web

Épicos e specs grandes podem nascer numa conversa no Project FoodFlow do Claude web. O entregável sempre vira arquivo no repositório (decisão 26): a spec em `docs/specs/`, a ADR em `docs/decisions/` e a linha no `decisoes.md`. O repositório é a fonte da verdade; o Project guarda só o resumo.
