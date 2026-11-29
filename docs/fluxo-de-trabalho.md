# FoodFlow — Fluxo de trabalho com IA

## Visão geral

O trabalho acontece em três lugares, e o que passa de um para outro é sempre arquivo no repositório, nunca texto copiado de conversa.

```
Claude web (Opus)        épicos, fatias, modelagem, ADRs
      ↓
Repositório: docs/       specs e ADRs (fonte da verdade)
      ↓
Claude Code · Opus       quebra a fatia em specs de tarefa
      ↓
Claude Code · Sonnet     uma tarefa, uma sessão, um PR
      ↓
CI + sua revisão         o Opus revisa tenant, auth, pagamento e migrations
      ↺ o merge atualiza docs/
```

## Como dividir o trabalho

| Nível | Exemplo | Onde nasce | Tamanho |
|---|---|---|---|
| Épico | Catálogo | Claude web: regras, modelagem, ADR | Semanas |
| Fatia | Cadastrar pizza com tamanhos e sabores, e ela aparecer na loja | Claude web, como doc curto de comportamento | 2 a 4 sessões |
| Tarefa | `POST /products` com validação e testes | Claude Code com Opus, a partir da fatia | 1 sessão, 1 PR |

Regra prática: a tarefa cabe numa sessão do agente e gera um PR revisável em uns 10 minutos.

## Como as decisões chegam ao repositório

1. Fechamos no Claude web a fatia ou a decisão.
2. O Claude web entrega o arquivo: `docs/specs/012-montador-pizza.md` ou `docs/decisions/ADR-007-...md`.
3. Você salva no repositório e faz commit. É o único copiar e colar, uma vez por fatia; com GitHub, nem isso.
4. Claude Code com Opus: "leia a spec 012 e quebre em tarefas" → `docs/specs/012/tarefa-01.md`, `tarefa-02.md`...
5. Claude Code com Sonnet: "execute a tarefa-01" → implementa, roda os testes, abre o PR.
6. Você revisa. Tenant, auth, pagamento ou migration → o Opus revisa antes do merge.

## O que toda spec de tarefa precisa ter

- Comportamento e critérios de aceite, escritos como casos de teste
- Os arquivos a criar ou alterar, com o caminho de cada um
- O contrato (schema Zod ou DTO) já escrito
- O módulo de referência a copiar
- O que está fora do escopo da tarefa

Se o Sonnet começa a perguntar ou inventar estrutura, a spec estava aberta demais: volte ao Opus.

## Ritmo semanal

| Quando | Onde | O quê |
|---|---|---|
| 1x por semana, ~1h | Claude web (Project FoodFlow) | Fechar a próxima fatia |
| Dias de semana, blocos curtos | Claude Code | Uma tarefa por sessão |
| Fim de cada fatia | Claude Code + você | O agente atualiza `docs/domains/`; você lê só o diff |

## Uso do Project no Claude web

- Uma conversa por assunto (ex.: "Identidade e tenancy", "Catálogo e montador"), cada uma terminando com uma ADR ou spec.
- Depois de cada conversa: o entregável vai para o repositório e a linha correspondente entra em `decisoes.md`.
- O repositório é a fonte da verdade; o Project guarda só o resumo.
