# T21 — Documentação do domínio no fim da 001b

> Fluxo de trabalho: "Fim de cada fatia: o agente atualiza `docs/domains/`" · Spec 001: seção 10 (aceite da 001b) · Depende de: T12–T20 (todas as tarefas da 001b no `main`)

## Objetivo

O `docs/domains/catalogo.md` descreve o catálogo como ele está depois da 001b: o cadastro pelo admin existe, e o seed deixa de ser a única origem do cardápio. Só documentação: nenhuma linha de código muda.

## Arquivos

```
docs/domains/catalogo.md               atualizado (abaixo)
docs/specs/001-catalogo-montador.md    só a linha de status do cabeçalho: "001a, 001c e 001b entregues"
docs/specs/001/README.md               só a linha de status da 001b, se houver
```

## O que muda em `catalogo.md`

- Tirar o aviso de que o cadastro "ainda não existe".
- **Permissões:** a tabela de 6.4 (quem lê, quem cadastra) e a nota de que não há escopo de unidade (decisão 61).
- **Rotas do admin:** a lista das 13 rotas de 6.2, com um link para [`pizza-catalog.routes.ts`](../../apps/api/src/modules/pizza-catalog/pizza-catalog.routes.ts). Sem repetir os contratos: link para `pizza.ts`.
- **Preços completos:** a regra de 6.3 como a API aplica (os pontos que bloqueiam, o formato dos `details` e a trava `lockCatalogPrices`, com o motivo em uma frase). A seção "Cuidados para a 001b" vira "Cuidados", e o item de preços completos passa a dizer que o admin garante a regra; o `price_not_configured` fica como defesa.
- **De onde vem o cardápio:** do admin; o `dev:seed` continua gravando o cardápio de demonstração, e não altera um tenant que já existe.
- **Telas do admin:** uma linha por aba, com o caminho do arquivo, e a nota de que a aba Regras calcula o exemplo com o mesmo `quotePizza`.
- **Testes:** acrescentar na tabela os testes da 001b (API: rotas, isolamento, concorrência, os três bloqueios de 6.3; admin: estado, matriz, sabores, grupos, exemplos).

Leia o diff da 001b (`git log` das tarefas T12–T20) para escrever a partir do que foi feito, não do que as tarefas pediam. Se algo diverge da spec ou das tarefas, registre na seção "Cuidados" e avise no PR.

## Critérios de aceite

- Todo link relativo do arquivo abre um arquivo que existe (confira com `ls` cada caminho citado).
- Nenhuma frase diz que o admin "ainda não" existe.
- `npm run format:check` verde (o Prettier formata Markdown).

## Fora do escopo

Guia novo ou roteiro de demonstração do admin. ADR.
