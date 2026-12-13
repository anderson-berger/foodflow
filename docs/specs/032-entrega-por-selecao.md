# 032 — Entrega por seleção de cidades e bairros

Status: 032a em execução (plano aprovado em 13/12/2026). Decisão nova: 211. Branch da 032a: `feat/032a-entrega-por-selecao` (da `main` atualizada, `--no-track`, num worktree).

## Contexto

Depois da 031, o dono disse que não quer desenhar nem clicar em região no mapa: quer **selecionar** as cidades e os bairros que atende, com uma taxa por item, e o cliente só escolhe o que foi liberado. Respostas desta sessão:

- Cada cidade é **cidade inteira** (uma taxa) **ou** **por bairros** (taxa por bairro). Não mistura.
- Os bairros do IBGE são carregados **na hora** em que o dono adiciona a cidade (mesma lógica do `geo:load-city`).
- O dono também pode **digitar** um bairro que o IBGE não tem.
- **Duas tarefas**: 032a (modelo, API e tela do admin; o checkout atual continua funcionando) e 032b (checkout com cidade e depois bairro). O mapa só leitura fica como 032c, a planejar.


## Modelo (decisão 211)

A cidade fica na própria `unit_neighborhoods`, sem tabela nova. O pedido, a taxa e o `neighborhoodId` do checkout continuam iguais.

- Migration `packages/db/migrations/20270112000001_delivery_cities.sql`:
  - `unit_neighborhoods` ganha `kind text not null default 'neighborhood'` (`neighborhood` | `city`), `city_ibge_code` (7 dígitos), `city_name` (1–120) e `state` (UF), os três opcionais.
  - Check: `kind = 'city'` exige `city_ibge_code` e `area is null`.
  - Linhas antigas recebem a cidade da unidade (`units.city`, `state`, `city_ibge_code`). **Atenção:** a tabela tem `FORCE ROW LEVEL SECURITY`. Conferir como uma migration anterior fez backfill; se não houver como, o serviço trata cidade nula como "cidade da loja".
  - `geo_lookups.kind` passa a aceitar `cities` (lista de municípios por UF) e `neighborhoods` (marca "cidade já buscada no IBGE", inclusive quando veio vazia). Trocar o check com `not valid` + `validate`.
  - `migrate:down` desfaz. `packages/db/schema.sql` e `packages/db/src/types.ts` atualizados.
- Cidade inteira = uma linha `kind = 'city'`, com `name` = nome da cidade e sem contorno: a área pelo ponto (030) não a acha, e o cliente escolhe.
- O nome do bairro é único **por cidade**, não mais por unidade (`assertNameFree` em `apps/api/src/modules/units/units.operation.service.ts:56`).
- "Um ou outro": criar ou reativar uma linha de um modo (`city` ou `neighborhood`) desativa, na mesma transação, as linhas ativas do outro modo na mesma cidade. Assim a troca de modo não esbarra no `no_fulfillment_mode` (desativar o último bairro antes de criar a cidade). O erro `delivery_city_mixed` sai. (Ajuste na revisão da parte 1: recusar a mistura travava a troca numa loja de uma cidade só.)
- Nada se apaga (regra atual): tirar da seleção = `active: false`, e selecionar de novo reativa a mesma linha.
- O desenho (`area_source = 'drawn'`) e a rota de atualizar `area` continuam na API e no banco. Só saem da tela.

## Contratos (`packages/contracts/src/operation.ts`)

- `Neighborhood` + `kind`, `cityIbgeCode`, `cityName`, `state`.
- `CreateNeighborhoodInput` + `kind` (padrão `neighborhood`) e `cityIbgeCode` (obrigatório). Nome e UF da cidade vêm do servidor, pela lista do IBGE, e não do cliente. Com `kind: 'city'`, o servidor grava o nome da cidade.
- `OfficialNeighborhood` perde o `area`: sem mapa, o admin não precisa do contorno (fica bem mais leve). A 032c volta a pedir o contorno se precisar.
- Novos: `IbgeCity { code, name, state }` e `IbgeCityList { items }`.
- O payload público **não** muda nesta tarefa (é da 032b).

## API

- **Municípios por UF**: `GET /staff/geo/cities?state=SC` em `apps/api/src/modules/geo/geo.routes.ts`, com a mesma permissão do `locate`. Busca em `https://servicodados.ibge.gov.br/api/v1/localidades/estados/{UF}/municipios` (responde do devcontainer: 200 em 0,1 s), com um provedor novo em `geo.providers.ts` que reusa o `getJson`, e guarda em `geo_lookups` (`kind = 'cities'`) por 30 dias.
- **Carga na hora**: mover o `fetchCity` e o `loadCity` de `apps/api/src/cli/geo-load-city.ts` para `apps/api/src/modules/geo/ibge-load.ts` (`loadCityNeighborhoods(ibge, deps)`), que reusa `convertIbgeNeighborhoods` e `geoNeighborhoodsRepo.replaceCity`. A CLI passa a chamar esse módulo; o teste dela continua passando.
- `GET /staff/units/:unitId/neighborhoods/official?city=<7 dígitos>` (em `units.operation.routes.ts`): sem `city`, usa a cidade da unidade, como hoje. Se a cidade não tem a marca `neighborhoods` em `geo_lookups`, carrega do WFS e grava a marca. Se o IBGE falhar, devolve o mesmo erro de provedor fora que o `locate` já usa.
- `createNeighborhood` e `updateNeighborhood`: gravam a cidade; `officialFor` confere que o código do bairro é da cidade da linha; aplicam o "um ou outro" e o nome único por cidade. O limite de 200 linhas por unidade continua.

## Admin (`apps/admin/src/modules/units/tabs/DeliveryTab.vue`, hoje 869 linhas)

- **Sai da tela:** o `FfMapAreas`, desenhar, editar contorno e tocar no bairro do mapa, e as setas de ordem (a lista de cada cidade fica em ordem alfabética; a rota de ordenar continua na API).
- **Apagar** `apps/admin/src/components/map/FfMapAreas.vue`, `apps/admin/src/modules/units/area-form.ts` e o teste dele, se mais nada os importar. Remover também `@geoman-io/leaflet-geoman-free` de `apps/admin/package.json` e do lockfile (`npm uninstall -w apps/admin`). O Leaflet fica, por causa do `FfMapPin`.
- O modo de entrega (taxa fixa ou por bairro) continua como está.
- **"Adicionar cidade"** (diálogo): uma lista fixa de UFs no código; o município num `q-select` com busca (rota de municípios); vem preenchido com a cidade e a UF da loja. Depois o dono escolhe **Cidade inteira** (campo de taxa) ou **Por bairros**.
- **Um cartão por cidade**, com o título "Cidade – UF" e o modo.
  - Cidade inteira: um campo de taxa.
  - Por bairros: uma busca, e cada bairro do IBGE numa linha com caixa de marcar; marcado, abre o campo de taxa. Os marcados vêm primeiro. "Adicionar bairro pelo nome" cria um bairro digitado. Se o IBGE não tem bairros, o cartão diz isso e oferece cidade inteira ou bairro digitado.
  - Menu do cartão: trocar o modo (pede confirmação; o servidor desativa as linhas do outro modo) e remover a cidade (desativa todas as linhas dela).
- O salvar segue o padrão de hoje: `apps/admin/src/modules/units/delivery-form.ts` (`planSave`, `dirtyNeighborhoods`, `runSteps`), estendido para linha nova com `kind` e cidade, e para desativar. "Salvar" no cabeçalho e no fim da tela (decisão 208). As linhas antigas aparecem no cartão da cidade delas.
- O cliente da API em `packages/api-client/src/units-operation.ts` ganha `cities(state)` e o parâmetro `city` no `official`.

## Docs no mesmo commit

- `docs/specs/032-entrega-por-selecao.md`: contexto, as três tarefas (a, b, c), o modelo, os critérios de aceite da 032a e o escopo da 032b. A 032b ficará assim: no checkout, um select de cidade e depois um de bairro, só com o que está ativo; a cidade inteira não pede bairro da lista, e o cliente digita; o payload público ganha a cidade; o servidor confere a cidade do endereço.
- `docs/decisoes.md`: decisão 211, que muda a 199 e a 207 no que toca à tela.
- `docs/ROADMAP.md`: seção 032 com as tarefas a, b e c e o "Onde estamos". Pendências de PR das tarefas anteriores: 031 → PR #219 (e #220), 029 → PR #216, 027 → PR #214.
- `docs/domains/unidades.md` (bairro, contorno, cidade), `docs/database.md` (colunas e tipos de `geo_lookups`) e `docs/integracoes.md` (API de localidades do IBGE; WFS também na hora, não só pelo comando).

## Testes

- Contratos: `packages/contracts/test/operation.test.ts`.
- Banco: `packages/db/__tests__/unit-operation.constraints.test.ts` (check de `kind = 'city'`).
- API: `apps/api/src/modules/units/__tests__/units.operation.test.ts` e `units.operation.routes.test.ts` (criar com cidade, nome repetido em outra cidade, "um ou outro", bairro de outra cidade recusado, carga na hora com fetch falso e marca de cidade vazia); `apps/api/src/modules/geo/__tests__/geo.test.ts` (municípios com cache); `apps/api/src/cli/__tests__/geo-load-city.test.ts` continua passando.
- Admin: `apps/admin/src/__tests__/delivery-form.test.ts` (plano de salvar com linha nova por cidade, troca de modo e remoção).
- Loja: `CheckoutPage.test.ts` e `useCheckout.test.ts` passam sem mudança (o checkout não muda).

## Critérios de aceite (032a)

1. O dono adiciona uma cidade escolhendo UF e município; a lista vem do IBGE e fica em cache.
2. Ao escolher "por bairros", os bairros do IBGE aparecem sem rodar comando; a segunda vez não vai ao IBGE.
3. Ele marca bairros, dá a taxa de cada um e salva; desmarcar desativa; marcar de novo reativa a mesma linha.
4. "Cidade inteira" grava uma linha com a taxa e desativa os bairros ativos da mesma cidade; voltar para "por bairros" desativa a linha da cidade. Numa loja de uma cidade só, a troca funciona nos dois sentidos.
5. Bairro digitado funciona; o mesmo nome em duas cidades é aceito, e na mesma cidade é recusado.
6. A tela não tem mapa de áreas nem setas de ordem; o Geoman saiu do pacote.
7. As áreas antigas (desenhadas ou do IBGE) continuam valendo na 030, e o checkout atual segue fechando pedido com taxa.

## Verificação

`npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test`, mais `npm run lint:sql`, e a migration conferida pelo `foodflow_test` (memória db:check). O usuário testa a tela à mão. Execução pelo subagente Sonnet, em worktree, com um commit (código e docs juntos). Push e PR ficam com o usuário.

## Tarefas

| Tarefa | Entrega | Depende de |
|---|---|---|
| 032a `entrega/selecao-admin` | Modelo, API e tela de seleção no admin (este plano) | — |
| 032b `entrega/selecao-checkout` | Checkout com select de cidade e depois de bairro, só o que está ativo; cidade inteira pede o bairro digitado; payload público com a cidade; o servidor confere a cidade do endereço | 032a |
| 032c `entrega/mapa-leitura` | Mapa só leitura no admin, destacando as cidades e os bairros escolhidos | 032a |

## Etapas da execução (032a)

O executor roda em duas partes (decisão 205):

1. **Banco, contratos e API**: migration, `schema.sql`, `types.ts`, contratos, provedor de municípios, `ibge-load.ts` e CLI, rotas e serviço, erro `delivery_city_mixed`, testes de banco, contratos e API.
2. **Cliente da API e admin**: `api-client`, `DeliveryTab.vue`, `delivery-form.ts`, remoção do `FfMapAreas`, do `area-form.ts` e do Geoman, testes do admin.

Os docs (decisão, ROADMAP, domains, database, integrações) ficam com o Opus, no mesmo commit.

## Como testar (na tela)

1. Admin → Entrega, modo "por bairro": a tela não tem mais mapa de áreas.
2. "Adicionar cidade": escolha a UF e a cidade da loja, "Por bairros". Os bairros do IBGE aparecem. Marque dois, dê a taxa e salve.
3. Adicione outra cidade como "Cidade inteira", com taxa, e salve.
4. Desmarque um bairro e salve; recarregue a página: ele continua desmarcado. Marque de novo: volta com a mesma linha.
5. Na loja, faça um pedido de entrega num dos bairros marcados: a taxa é a dele.
