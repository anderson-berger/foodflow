# `aparencia/migration` — Tabela da aparência e chave da foto

> Spec [007](../007-aparencia.md): seções 5, 6.1 e 10 · Decisões 119 e 123 · Depende de: `aparencia/listas-tema` · Modelo: Sonnet · Revisão Opus: sim (migration com RLS)
> Branch: `feat/aparencia-migration` · Commit: `feat(db): tabela da aparência e chave da foto (aparencia/migration)`
> Escrita contra a `feat/aparencia-listas-tema` em `74ed1cf`, que vai para a `main` no mesmo PR deste arquivo.

## Objetivo

Criar no banco o lugar do tema e das imagens: a tabela `tenant_appearance`, uma linha por tenant, e a coluna `photo_key` em `products` e `pizza_flavors`. Nenhuma rota e nenhuma tela mudam.

## Arquivos

```
packages/db/migrations/20270101000001_appearance.sql        nova
packages/db/schema.sql                                      regenerado (npm run db:up)
packages/db/src/types.ts                                    regenerado (npm run db:types)
packages/db/__tests__/appearance.constraints.test.ts        novo
packages/db/package.json e package-lock.json                @foodflow/contracts em devDependencies (A5)
```

## Migration

No molde da `20261231000001_orders.sql`: cabeçalho com `-- migrate:up`, comentário da spec e os `squawk-ignore-file` com o motivo de cada um; `-- migrate:down` desfazendo tudo.

```sql
create table tenant_appearance (
  tenant_id      uuid primary key references tenants (id),
  primary_color  text not null default 'manjericao' check (primary_color in (/* ids de PRIMARY_COLORS */)),
  background     text not null default 'farinha'    check (background in (/* ids de BACKGROUNDS */)),
  font           text not null default 'bricolage-grotesque' check (font in (/* ids de FONTS */)),
  radius         text not null default 'arredondado' check (radius in (/* ids de RADII */)),
  logo_key       text check (logo_key ~ '^t/[0-9a-f-]{36}/logo/[0-9a-f-]{36}\.(webp|jpg)$'),
  cover_key      text check (cover_key ~ '^t/[0-9a-f-]{36}/cover/[0-9a-f-]{36}\.(webp|jpg)$'),
  version        integer not null default 1,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
-- RLS habilitado e forçado, policy tenant_isolation como nas outras tabelas.

alter table products      add column photo_key text check (photo_key ~ '^t/[0-9a-f-]{36}/photo/[0-9a-f-]{36}\.(webp|jpg)$');
alter table pizza_flavors add column photo_key text check (photo_key ~ '^t/[0-9a-f-]{36}/photo/[0-9a-f-]{36}\.(webp|jpg)$');
```

- Os ids dos `check` são **exatamente** os de `packages/contracts/src/appearance.ts`, na mesma ordem. Um teste confere (A5).
- A chave guarda só o caminho final (decisão 119); a temporária (`incoming/`) nunca vai para o banco.
- O `check` da chave não confere se o tenant da chave é o da linha: quem garante é a API (I2). Não tente fazer isso em SQL.
- Sem default nas colunas novas: as linhas que existem ficam com nulo (sem foto).
- Ao terminar, `npm run db:up`, `npm run db:types`, `npm run typecheck` e `npm run lint:sql`. A coluna nova entra nos tipos de `products` e `pizza_flavors`: se algum tipo derivado com `Selectable` ou `Omit` na API quebrar o typecheck, **pare e relate** (na 006, isso aconteceu com o `SettingsValues`).

## Critérios

| # | Caso | Esperado |
|---|---|---|
| A1 | Inserir `tenant_appearance` só com o `tenant_id` | Os quatro tokens no padrão, chaves nulas, `version` 1 |
| A2 | `primary_color` `'azul'` · `font` `'arial'` · `radius` `'redondo'` · `background` `'#F6F3EE'` | Violação de check em cada um |
| A3 | `logo_key` com `incoming/` · com `cover/` · com extensão `.png` · uma chave válida | Violação nos três primeiros; grava a última |
| A4 | `photo_key` válida em produto e em sabor · com `logo/` | Grava · violação |
| A5 | Os ids de cada `check` (lidos do catálogo do Postgres, `pg_get_constraintdef`) | Iguais aos ids das listas de `@foodflow/contracts` |
| A6 | Tenant A lendo e gravando a linha do tenant B, como `foodflow_app` | Não vê; `with check` barra a gravação |
| A7 | Segunda linha para o mesmo tenant | Violação de chave primária |
| G | `guardrails.test.ts` | Continua passando: a tabela nova tem RLS forçado e `tenant_id` |

O teste segue o molde do `unit-operation.constraints.test.ts`. No A5, o teste importa as listas de `@foodflow/contracts`. O `packages/db` ainda não depende dele: acrescente `"@foodflow/contracts": "*"` em `devDependencies` do `packages/db/package.json` (só o teste usa; nenhuma regra do depcruise barra) e rode `npm install` para o `package-lock.json`. Se der problema, **pare e relate** em vez de duplicar a lista à mão.

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| Testes da API que comparam uma linha inteira de `products` ou `pizza_flavors` com `toEqual` | Ganham `photoKey: null`. Nenhuma outra asserção muda |

Nenhum e2e muda. Se outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- Rotas, mappers, contratos públicos e o `dev:seed` (a aparência do seed fica sem linha, isto é, no padrão).
- O `ImageStorage` (`imagens/armazenamento`).

## Ao terminar

Relatório da etapa 5: A1 a A7 e G, um a um, mais a saída do `lint:sql`. Commit local, sem push.
