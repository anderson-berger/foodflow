# Spec 005 — tarefas

Fonte da verdade: [`../005-funcionamento-loja.md`](../005-funcionamento-loja.md) (v1). **Se uma tarefa e a spec divergirem, vale a spec.** O status de cada tarefa fica no [`ROADMAP.md`](../../ROADMAP.md).

Regra para quem executa: uma tarefa por sessão, um PR. Leia a tarefa inteira e depois só as seções da spec que ela cita. Se precisar inventar estrutura, pare e pergunte. Se um teste fora da lista "Testes que mudam" da tarefa precisar mudar de asserção, pare e relate.

Antes de cada commit, rode na raiz:

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

Com migration, rode também `npm run lint:sql`. Nas tarefas que pedem, rode `npm run e2e`.

**Os `tarefa-NN.md` são escritos depois da aprovação desta página.** Cada um vai na branch da tarefa anterior, como na 004.

## Plano

| # | Fatia | Tarefa | Depende de | Modelo | Revisão Opus | Critérios |
|---|---|---|---|---|---|---|
| T01 | 005a | Migration: `tenants.time_zone`, `units.paused_until`, `unit_shifts`, `unit_settings` e `unit_neighborhoods`, com testes de constraint e RLS | — | Sonnet | ✔ | Seção 6 |
| T02 | 005a | Pacote `opening-hours` (aberta agora, fim do turno, próxima abertura, D1) | — | Sonnet | ✔ | H1–H11 |
| T03 | 005a | Pacote `pix` (normalizar a chave, montar o "copia e cola" com CRC) | — | Sonnet | ✔ | X1–X4 |
| T04 | 005a | API do admin: turnos, configurações, bairros, prévia do Pix, pausar e retomar; esgotado no fuso do restaurante | T01, T02, T03 | Sonnet | ✔ | O1–O9, O12, O13, O15 |
| T05 | 005a | API pública (`PublicStore` com status, entrega, pagamentos), seed e `docs/domains/unidades.md` | T04 | Sonnet | | O10, O11, O14, seção 12 |
| T06 | 005b | Admin: abas Horários, Entrega e Pagamento; Pausar e Retomar na lista | T04 | Sonnet | | M1–M3 |
| T07 | 005c | `store-core` e loja: estado no cabeçalho, barra de condições, aviso de fechada, diálogo de horários; e2e E6; aceite da 005 | T05 | Sonnet | ✔ | L1–L4, E6, 13.5 |

## Ordem e paralelismo

```
T01 ─┐
T02 ─┼─ T04 ─┬─ T05 ─ T07
T03 ─┘       └─ T06
```

- **T01, T02 e T03** não dependem de nada e não mexem nos mesmos arquivos: podem correr juntas.
- **T05 e T06** podem correr juntas depois da T04. A T05 mexe na API pública e no seed; a T06, só no admin e no `api-client`.
- Só uma tarefa por vez roda o e2e: as portas 3000 e 9002 são uma só.

## Riscos

| Risco | Onde | Como a tarefa trata |
|---|---|---|
| Fuso e turno que vira o dia | T02 | Testes com dois fusos (H10) e o caso da meia-noite (H3, H8) |
| CRC e formato EMV do Pix | T03 | Payload de referência do Banco Central, conferido byte a byte (X1) |
| `PublicStore` com campos novos quebra fixtures e testes que contam chaves | T05 | A tarefa lista os testes de chaves que mudam |
| A loja do e2e depende do relógio (nonna-verde fechada) | T07 | O E6 fixa o cenário sem depender da hora em que o teste roda |
| `unaccent` no índice de bairros | T01 | Se a extensão não existir, a unicidade fica no service (T04) |
