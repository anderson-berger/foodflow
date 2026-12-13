# 027 — Execução mais barata pelo subagente

> Status: **em revisão** nesta branch (`docs/027-economia-subagente`). Decisão: **205**.

Branch: `docs/027-economia-subagente`, criada da `main` atualizada (`29da4b3`), com `--no-track` e em worktree. Só documentação.

## Contexto

De 07 a 13/12/2026, as requisições subiram 89% e o custo estimado cerca de 38%, com a mesma entrega (94 PRs contra 93). Cerca de 70% do aumento veio dos subagentes Sonnet:

- leram 433 capturas de tela como imagem;
- esperaram com `sleep` 341 vezes (44 na semana anterior);
- rodaram a verificação completa várias vezes por tarefa.

As execuções com mais de 80 requisições foram as mais caras. A decisão 195 já tirou a captura obrigatória; esta tarefa grava o resto nas regras do processo.

## O que muda

1. `DEVELOPMENT_WORKFLOW.md`, etapa 2: o prompt do executor ganha as regras de economia: testes focados e verificação completa uma vez, sem `sleep`, sem imagem e leitura só do trecho necessário.
2. `DEVELOPMENT_WORKFLOW.md`, seção 9: tarefa grande é executada em partes; o prompt da etapa 2 não perde as regras.
3. `decisoes.md`: decisão 205.
4. `ROADMAP.md`: menção à 027 no "Onde estamos".

Fica de fora: código, configuração do harness e o `CLAUDE.md`.

## Critérios de aceite

- O prompt da etapa 2 tem as 4 regras novas.
- A seção 9 tem os 2 itens novos.
- A decisão 205 está registrada e cita a 195.
- Esta spec existe e o ROADMAP menciona a 027.

## Como testar

Na próxima tarefa com executor, conferir no relatório que a verificação completa rodou uma vez e que não houve captura nem `sleep`.
