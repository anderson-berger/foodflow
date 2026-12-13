# FoodFlow — instruções para toda sessão

SaaS multi-tenant de delivery para restaurantes; a v1 substitui o MenuDino numa pizzaria. Visão geral em `docs/PROJECT.md`.

## Antes de qualquer coisa

1. **Confira o estado real**, não o que uma conversa anterior disse: `git fetch origin --prune`, `git log --oneline -5 origin/main`, `git status --short`, `git branch --show-current`.
2. Leia o "Onde estamos" de `docs/ROADMAP.md`. Se ele e o repositório divergirem, vale o repositório: diga a divergência primeiro.
3. Siga o protocolo de `docs/DEVELOPMENT_WORKFLOW.md` (decisão 195): plano no plan mode, execução pelo subagente Sonnet, pesquisa pelo subagente Haiku (`Explore`), um commit por tarefa.
4. **Economize contexto** (seção 9 do workflow): uma tarefa por sessão, `/clear` no fim, teto de ~150 mil tokens, e documento grande lido só no trecho que importa (`grep -n` e depois `sed -n`).

## Onde está cada coisa

| Assunto                           | Arquivo                                                     |
| --------------------------------- | ----------------------------------------------------------- |
| Planejamento e status das tarefas | `docs/ROADMAP.md` (único lugar com status)                  |
| Escopo técnico (plano da tarefa)  | `docs/specs/NNN-*.md` (até a 019, também `docs/specs/NNN/`) |
| Decisões                          | `docs/decisoes.md`                                          |
| Escopo da v1                      | `docs/produto-v1.md`                                        |
| O que o código faz hoje           | `docs/domains/`                                             |
| Como criar um módulo              | `docs/guides/novo-modulo.md`                                |
| Banco de dados                    | `docs/database.md`                                          |
| Integrações externas              | `docs/integracoes.md`                                       |
| Logs, falhas, backup, monitoração | `docs/operacao.md`                                          |

## Regras que não se negociam

- **Não executar sem plano aprovado, não fazer push, não abrir PR e não fazer merge.** Push, PR e merge são do usuário.
- Uma tarefa por sessão. Uma tarefa = um plano, uma branch, um commit e um PR, com plano, código e docs juntos, criada da `main` atualizada. Ajuste depois é commit novo.
- Não ampliar o escopo em silêncio. Se algo invalida a tarefa, pare e relate.
- Não declarar pronto só porque os testes passaram: confira cada critério de aceite.
- Decisão de arquitetura aprovada é respeitada; mudar exige decisão nova no `decisoes.md`.

## Verificação antes do commit

Vai pelo risco (decisão 206):

| Caso                                                   | Basta                                                                              |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Só docs (spec, ROADMAP, decisões, conflito de texto)   | `npm run format:check`                                                             |
| Merge da `main` que traz código nos arquivos da tarefa | `npm run typecheck` e os testes dos pacotes afetados (`npx vitest run <caminhos>`) |
| Commit da tarefa (código novo ou alterado)             | a verificação completa, abaixo                                                     |

Verificação completa:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Mais `npm run lint:sql` com migration. Não há e2e nem captura de tela obrigatória: o usuário testa as telas à mão. Arquivo fora do Prettier: `npx prettier --write <arquivo>`.

## Idioma

Docs, commits e comentários em português, frases curtas. Identificadores de código em inglês.
