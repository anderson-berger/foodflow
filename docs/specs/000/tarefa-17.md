# T17 — Docs de domínio e guia de novo módulo

> Spec: seção 17 · Depende de: T14 (decisão 62) · Revisão Opus: não

## Arquivos

```
docs/domains/platform.md       o que existe hoje: tenants, unidades, contas, memberships, papéis, sessões, outbox; com links para o código
docs/guides/novo-modulo.md     o checklist da seção 17, com os caminhos reais do repositório e um exemplo completo para um módulo fictício
docs/decisions/                as decisões 42–57 como ADRs curtas, se o dono decidir mantê-las como ADR (perguntar antes)
```

## Regras

- `platform.md` descreve o que o código faz **hoje**, conferido no código, não o que a spec dizia. Onde houver diferença, a doc segue o código e a diferença é listada no PR.
- O guia termina com "o que fazer quando o gabarito não tem o padrão": ADR curta antes de implementar (seção 17).
- Atualizar `docs/decisoes.md`: as linhas 42–57 com o status final e o link da ADR, quando houver. As decisões de deploy, ainda não postas em prática (decisão 62), continuam Proposta.

## Critérios de aceite

- Um leitor consegue criar um módulo novo seguindo só o guia, sem abrir a spec 000.
- Todo caminho de arquivo citado no guia existe no repositório (um script no CI confere os caminhos entre crases).

## Fora do escopo

Documentação de API gerada (OpenAPI) — se for desejada, vira tarefa própria.
