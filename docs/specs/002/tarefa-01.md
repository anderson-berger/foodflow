# T01 — Teste genérico de outro tenant nas FKs compostas

> Spec 002: seção 3.1 · Spec 000: 5.5 e seção 15 (I5, G2) · Depende de: — · Revisão Opus: não

## Objetivo

Um único teste parametrizado:
- descobre pelo `pg_catalog` todas as FKs entre tabelas de tenant;
- para cada uma, prova que o banco recusa uma linha do tenant A que aponta para uma linha do tenant B, sem passar pelo service.

Uma FK nova fica coberta sem que ninguém precise lembrar de escrever um caso.

Nenhuma migration muda: as 8 FKs de hoje já são compostas (spec 002, 3.1).

## Arquivos

```
packages/db/__tests__/tenant-fks.test.ts   novo
```

Não mexa em `guardrails.test.ts` nem no teste de FK que já existe em `pizza-catalog.constraints.test.ts`.

## Como montar

Molde de conexão e transação: `pizza-catalog.constraints.test.ts`.
- Cliente `pg` como `foodflow_app` (`DATABASE_URL`).
- Cada caso numa transação sempre revertida.
- O tenant é definido com `set_config('app.tenant_id', $1, true)`.

### 1. Descobrir as FKs

São as FKs (`contype = 'f'`) em que as duas tabelas, a de origem e a referenciada:
- ficam fora de `global-tables.txt`, na mesma definição do G2 (leia o arquivo como o `guardrails.test.ts` lê);
- têm a coluna `tenant_id`.

De cada uma, guarde:
- a tabela de origem;
- a tabela referenciada;
- os pares de colunas (`conkey` ↔ `confkey`);
- o `conname`.

O nome do caso é `<tabela>(<colunas>)`, por exemplo `price_tier_prices(tenant_id,size_id)`.

**Piso:** um caso à parte confere que a descoberta achou pelo menos as 8 FKs de 3.1, pelo nome da tabela e das colunas. Sem isso, uma consulta errada que devolvesse zero FKs passaria em silêncio.

### 2. Gerar linhas válidas

Uma função `insertRow(table, tenantId, fixed)` insere uma linha mínima e devolve os valores da chave dela:

- **Colunas preenchidas:** só as `not null` sem default (`pg_attribute.attnotnull` e sem `pg_attrdef`).
- **`tenant_id`:** sempre o tenant passado.
- **Valor genérico por tipo:**

  | Tipo | Valor |
  |---|---|
  | `uuid` | aleatório |
  | `text` | `'xx'` |
  | `integer` | `1` |
  | `boolean` | `false` |

  Tipo fora dessa lista faz o teste falhar com uma mensagem que nomeia a tabela, a coluna e o tipo.
- **Colunas que são FK para outra tabela de tenant:** o valor vem de uma linha-pai criada antes, recursivamente, **no mesmo tenant**.
- **Colunas que são FK para tabela global:** vêm de uma criação fixa, só de `tenants` e `accounts`. Use `slug` e `email` únicos, `email` em minúsculas e qualquer texto em `password_hash`. Global de outra tabela faz o teste falhar com uma mensagem que a nomeia.
- **`fixed`:** sobrescreve colunas, para o caso montar a referência cruzada (passo 3).

**Mapa de valores fixos**, para colunas cujo CHECK o valor genérico não satisfaz:

```ts
/** Coluna cujo CHECK recusa o valor genérico. Uma linha por coluna, com o motivo. */
const FIXED_VALUES: Record<string, unknown> = {
  'tenant_memberships.role': 'owner', // check: lista de papéis
  'pizza_flavors.category': 'savory', // check: savory ou sweet
};
```

Uma tabela nova com CHECK que o valor genérico não atende faz o teste falhar com o erro do Postgres, que cita o CHECK. A correção é uma linha nova neste mapa. Não acrescente entradas "por precaução": só as que o teste exigir.

### 3. O caso de cada FK

1. Com o tenant B definido, `insertRow(referenciada, B)`, que devolve o id do pai em B.
2. Com o tenant A definido, `insertRow(origem, A, { <coluna da FK que não é tenant_id>: <id do pai em B> })`.
   - As outras FKs da linha recebem pais válidos de A, pela recursão.
   - O `tenant_id` da linha é A.
3. O insert do passo 2 falha com `code: '23503'` **e** `constraint` igual ao `conname` da FK testada. Se o erro vier de outra FK, de um CHECK ou do RLS, o caso falha: ele não pode passar pelo motivo errado.

Antes do passo 2, um controle: a mesma linha com o pai criado em **A** é aceita. Isso prova que o gerador monta linhas válidas, e que a recusa vem da FK.

## Critérios de aceite

- Um caso por FK descoberta (8 hoje), cada um com o controle aceito e a recusa pelo `conname` certo.
- O caso do piso passa.
- O mapa `FIXED_VALUES` tem só as entradas que o teste exige.
- Prova manual, descrita no PR, numa transação revertida como `foodflow_owner`:
  - uma tabela de tenant nova com FK composta para `units` entra sozinha no teste;
  - trocar essa FK por uma simples (`unit_id references units (id)`) faz o caso dela falhar.

  Se a prova não couber no teste, descreva os passos no PR. Não faça commit dela.

## Fora do escopo

Regra nova no squawk (spec 002, 3.1: o G2 já cumpre esse papel). Teste de FK para tabelas globais.
