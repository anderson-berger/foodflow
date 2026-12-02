# T04 — ADR-001: tema por loja só com tokens validados

> Spec 002: decisão 66 · Spec 000: decisão 22, seção 17 e "Fora do escopo" (tema e Open Graph) · Spec 001: decisão 63 e seção 12 · Depende de: — · Revisão Opus: não

## Objetivo

Registrar o limite de segurança do tema por loja **antes** da fatia que o implementa. A ADR não desenha o tema inteiro (telas, quais tokens, onde ficam no banco). Isso é da fatia de tema. Ela fixa o que o tenant pode e não pode mandar.

## Arquivos

```
docs/decisions/ADR-001-tema-por-loja.md   novo
docs/decisoes.md                           decisão 66 com o link da ADR
```

`docs/decisions/` está vazia: esta é a primeira ADR. Use este formato, curto, e ele vira o modelo das próximas:

```md
# ADR-001 — <título>

> Status: Proposta | Aceita | Substituída por ADR-xxx · Data: <dd/mm/aaaa> · Decisão: 66

## Contexto
## Decisão
## Consequências
## Em aberto
```

## O que a ADR precisa dizer

**Decisão:**

- O tema é um conjunto fechado de **tokens**, cada um validado no contrato (Zod) e no banco (check), no molde da cor do sabor (decisão 63):
  - cores em `#rrggbb` minúsculo;
  - fonte escolhida de uma lista fechada, mantida no código, sem URL de fonte enviada pelo tenant;
  - textos (nome, slogan) com limite de tamanho.
- O tenant **nunca** envia CSS, JS ou HTML, nem URL que vire `src` ou `href` de script, estilo ou fonte.
- Os tokens entram na loja como variáveis CSS (`--...`) montadas a partir dos valores validados, pela ligação de estilo do Vue. Nunca por concatenação de texto num `<style>`.
- Texto do tenant é sempre interpolado com escape. `v-html` com dado do tenant é proibido. Vale uma regra de lint, se o ESLint do Vue tiver uma.
- A injeção de Open Graph na borda (decisão 22) escapa o texto do tenant para atributo HTML.

**Consequências:** o tema fica menos flexível que um CSS livre, e isso é intencional. Pedido de personalização fora dos tokens vira um token novo, com validação, e não um campo livre.

**Em aberto**, sem decidir agora:

- Contraste mínimo entre as cores do tema e o texto: o admin avisa ou recusa?
- Logo da loja: upload é um padrão novo, com ADR própria (seção 17 da 000).

## Critérios de aceite

- A ADR existe, no formato acima, com status **Aceita** (decisão 66 aceita em 01/12/2026).
- `decisoes.md` tem a decisão 66 com o link para ela.
- Nenhum código muda.

## Fora do escopo

Implementar o tema. Escolher a lista de fontes e os tokens exatos.
