# 031 — Bairros do IBGE no mapa da Entrega (`entrega/bairros-ibge`)


Status: concluída em 13/12/2026 (plano aprovado no mesmo dia).
Tarefa 3b do [estudo 021](021-estudo-endereco-entrega.md). Decisão nova: 210. Branch `feat/031-bairros-ibge` (da `main` atualizada, `--no-track`, num worktree). O plano vira `docs/specs/031-bairros-ibge.md` no commit.

## Contexto

A 3b estava bloqueada esperando a cidade do piloto. O usuário escolheu o caminho genérico: a carga funciona para **qualquer cidade pelo código IBGE**, e a do piloto entra depois só rodando o script. Isso desbloqueia a tarefa sem mudar o modelo (decisões 199 e 207).

Pesquisa feita agora (13/12/2026):
- O `geoftp.ibge.gov.br` não responde daqui. O **WFS do IBGE** responde e tem a camada `CGMAT:qg_2022_650_bairro_agreg` (Censo 2022, um registro por bairro). Campos: `cd_bairro` (10 dígitos), `nm_bairro`, `cd_mun`, `nm_mun`, `sigla_uf`, `geom`.
- URL que funciona (WFS **1.0.0** devolve `[lng, lat]`; a 2.0.0 inverte os eixos):
  `https://geoservicos.ibge.gov.br/geoserver/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=CGMAT:qg_2022_650_bairro_agreg&outputFormat=application/json&CQL_FILTER=cd_mun='4106902'`
- Curitiba: 75 bairros, 485 KB; 74 `Polygon` e 1 `MultiPolygon` de uma parte; nenhum buraco; até **1.080 pontos** num bairro. CRS SIRGAS 2000 (EPSG:4674), que difere do WGS84 em menos de 1 m: usado sem conversão.
- Cidade sem bairros na malha volta com lista vazia: o mapa fica só com o desenho (a 028 já cobre).

## Objetivo

A plataforma carrega os bairros oficiais de uma cidade com um comando. Na aba Entrega, o dono vê esses bairros no mapa, toca num deles e o adiciona como bairro de entrega, ou usa o contorno num bairro que já existe.

## Como funciona

1. `npm run geo:load-city -- --ibge 4106902` busca a cidade no WFS, deixa cada bairro em um anel de até 500 pontos e grava na tabela global `geo_neighborhoods`, trocando a carga anterior daquela cidade. `--file <geojson>` carrega de um arquivo salvo, sem rede.
2. Uma rota do admin devolve os bairros oficiais da cidade da unidade: pelo `city_ibge_code`; sem ele (um provedor de CEP não traz), pela cidade e UF, comparadas sem acento e sem caixa.
3. No mapa da Entrega, os bairros oficiais ainda não usados aparecem tracejados, atrás das áreas da loja. Tocar num deles abre um painel com o nome e:
   - **"Adicionar bairro"**, com o campo Taxa: cria o bairro na hora (como o "Adicionar bairro" de hoje), já com o contorno;
   - **"Usar em ‹bairro selecionado›"**, se um bairro da lista estiver selecionado: troca o contorno dele, e a barra de salvar grava (e "Descartar" desfaz).
4. Quem copia o contorno é o servidor: o admin manda só o código do bairro oficial, e o servidor grava `area`, `area_source = 'ibge'` e `ibge_code`. Editar os cantos depois vira `drawn` e apaga o código.
5. A loja não recebe nada novo; a área pelo ponto (030) já funciona com o contorno copiado.

## Arquivos

**Banco** — migration `packages/db/migrations/20270111000001_geo_neighborhoods.sql` (modelo: `geo_lookups` em `20270108000001_unit_address.sql`, com o `squawk-ignore-file` justificado):
- Tabela global `geo_neighborhoods`: `code text pk` (`^\d{10}$`), `city_ibge_code text` (`^\d{7}$`), `city_name text`, `state text` (2 letras), `name text` (1..120), `area jsonb` (mesmos CHECKs de forma da 028), `loaded_at timestamptz default now()`; índice em `city_ibge_code`.
- `packages/db/global-tables.txt`: `geo_neighborhoods # malha de bairros do IBGE, igual para todas as lojas; sem dado de tenant`.
- `unit_neighborhoods` ganha `ibge_code text` (`^\d{10}$`), com CHECK: preenchido se e só se `area_source = 'ibge'`.
- Depois: `db:dump` e `db:types` num banco temporário, casos novos no teste de constraints de `unit_neighborhoods`, guardrails passando, `lint:sql`, linhas em `docs/database.md` (seção "Plataforma (globais, sem RLS)").

**Contratos** (`packages/contracts/src/operation.ts`, testes em `packages/contracts/test/`):
- `Neighborhood` ganha `ibgeCode: string | null`; `areaSource` já aceita `'ibge'`.
- `CreateNeighborhoodInput` ganha `ibgeCode?` (10 dígitos).
- `UpdateNeighborhoodInput` ganha `ibgeCode?`; `area` e `ibgeCode` juntos são recusados (refine).
- Novo `OfficialNeighborhood { code, name, area: GeoPolygon }` e a resposta `OfficialNeighborhoodList { items }`. `GeoPolygon` de `address.ts` é reusado.

**API**:
- `apps/api/src/modules/geo/ibge-neighborhoods.ts` (puro, testado sem rede): lê o GeoJSON do WFS com zod; do `MultiPolygon` fica a maior parte; do `Polygon`, só o anel externo; arredonda para 6 casas; simplifica com Douglas-Peucker, aumentando a tolerância até caber em 500 pontos; fecha o anel; valida com `GeoPolygon`. Bairro que não fica válido é pulado e contado.
- `apps/api/src/platform/db/global-repos/geo-neighborhoods.repo.ts`: `replaceCity(cityCode, rows)` numa transação; `listByCityCode`; `listByCityName(state, name)`; `findByCode`.
- `apps/api/src/cli/geo-load-city.ts` no padrão de `platform-operator.ts` (`runIfMain`, `parseArgs` + zod): `--ibge` obrigatório, `--file` opcional; imprime "N bairros gravados, M pulados". Script em `apps/api/package.json` e o repasse no `package.json` da raiz, como o `tenant:create`.
- `units.operation.service.ts` / `repository.ts` / `mapper.ts`:
  - `createNeighborhood` e `updateNeighborhood` com `ibgeCode`: buscam o bairro oficial (`findByCode`; 400 se não existir **ou se a cidade não for a da unidade**) e gravam `area`, `areaSource: 'ibge'`, `ibgeCode`. Com `area` (desenho), `ibgeCode` vira nulo.
  - O mapper devolve `ibgeCode`; os mappers públicos continuam sem área nem código (o teste da 028 cobre; acrescentar `ibgeCode`).
- Rota nova em `units.operation.routes.ts`: `GET …/neighborhoods/official`, com a permissão das outras leituras da operação; devolve `{ items: [] }` quando a cidade não tem malha ou a unidade não tem cidade.
- Testes: o conversor (polígono de 1.080 pontos → ≤ 500 e válido; `MultiPolygon`; buraco descartado), o CLI com `--file` contra o banco de teste, a rota (por código e por nome da cidade) e o create/update com `ibgeCode` (sucesso, código de outra cidade → 400, `area`+`ibgeCode` → 400).

**api-client** (`packages/api-client/src/units-operation.ts`): `listOfficialNeighborhoods(unitId)`; `createNeighborhood`/`updateNeighborhood` já levam os tipos novos.

**Admin**:
- `components/map/FfMapAreas.vue`: prop `officialAreas` (`{ code, name, area }[]`), desenhadas tracejadas, atrás, sem clique durante desenho/edição; emite `pickOfficial(code)`; destaca a escolhida.
- `modules/units/tabs/DeliveryTab.vue`: carrega a lista oficial junto da aba (falha não quebra a tela, só some a camada); esconde os oficiais cujo código já está num bairro; painel do oficial escolhido com "Adicionar bairro" (Taxa + cria na hora, reusando o fluxo do `addRow`) e "Usar em ‹selecionado›".
- `delivery-form.ts` / `settings-form.ts`: o `NeighborhoodForm` ganha `ibgeCode`; "Usar em" põe `ibgeCode` e a área (só para a prévia); `runStep` manda `{ ibgeCode }` em vez de `area` quando o código mudou; desenhar/editar limpa o `ibgeCode`. Casos novos em `delivery-form.test.ts`.
- Linha do bairro: selo "IBGE" quando `areaSource = 'ibge'`, ao lado do "sem área" de hoje.
- Fixtures (`fixtures.ts`, `api-mock.ts`) e as de fora do admin que tipam `Neighborhood` (`apps/api/.../orders/__tests__/fixtures.ts`, `packages/api-client/__tests__/endpoints.test.ts`): `ibgeCode: null`.

**Docs**: `docs/domains/unidades.md` (seção nova depois da 207, e tirar o "3b, ainda não usada"); `docs/integracoes.md` (WFS do IBGE: URL, camada, versão 1.0.0, sem chave); `docs/operacao.md` (como carregar uma cidade); `docs/decisoes.md` (210, na seção da 021); `docs/ROADMAP.md`: linha 3b → 031 concluída, a 030 com o PR #218, a 026 concluída (PR #212), e a frase da 021 sem "espera a cidade do piloto".

## Decisões

- **Respeita:** 197 (Leaflet/OSM), 199 (malha global, área copia o contorno, sem PostGIS), 207 (anel único, ≤ 500 pontos, `area_source`), 209 (a loja não recebe contorno), 194/208 (salvar), 189 (regras visuais).
- **Nova, 210** (conferida livre na `main` e nas branches em 13/12/2026): "A malha de bairros vem do WFS do IBGE (camada `qg_2022_650_bairro_agreg`, Censo 2022, versão 1.0.0, em `[lng, lat]`), carregada por cidade pelo comando `geo:load-city`, na tabela global `geo_neighborhoods`. Na carga, cada bairro vira um anel só (a maior parte, sem buracos), simplificado até 500 pontos. O admin manda só o código do bairro oficial; o servidor copia o contorno e grava `area_source = 'ibge'` e `ibge_code`. A cidade da unidade é achada pelo código IBGE e, sem ele, pelo nome e UF. A 3b não depende mais da cidade do piloto."

## Etapas (Sonnet, num worktree)

1. Migration, tipos, constraints, guardrails, `lint:sql`.
2. Contratos e testes.
3. Conversor + teste; repo global; CLI + teste com `--file`.
4. Serviço, rota e testes da API; api-client.
5. Admin: `FfMapAreas`, formulário com teste, `DeliveryTab`, fixtures.
6. Docs e a verificação completa. Conferência manual do Opus: rodar `geo:load-city` de verdade contra o WFS no banco de dev (Curitiba, 4106902) e conferir a contagem.

## Critérios de aceite

- [ ] `npm run geo:load-city -- --ibge 4106902` grava 75 bairros, todos com ≤ 500 pontos; rodar de novo não duplica.
- [ ] `--file` carrega sem rede; código inválido ou cidade sem bairros termina com mensagem clara (0 gravados não é erro).
- [ ] A rota oficial devolve os bairros da cidade da unidade pelo código IBGE e, sem ele, pelo nome e UF; sem cidade ou sem malha, lista vazia.
- [ ] Tocar num bairro oficial e "Adicionar bairro" cria o bairro com o contorno e o selo "IBGE"; ele some da camada tracejada.
- [ ] "Usar em ‹selecionado›" troca o contorno; "Descartar" desfaz; salvar grava `ibge`. Editar os cantos depois vira `drawn`.
- [ ] Código de bairro de outra cidade, ou `area` com `ibgeCode`, dá 400. O banco recusa `ibge_code` sem `area_source = 'ibge'`.
- [ ] A rota pública continua sem área e sem código (teste).
- [ ] A cidade sem malha mostra o mapa como na 028, sem erro.
- [ ] Verificação completa + `lint:sql` passam.

## Como testar (na tela)

1. Aplique a migration no banco de dev e rode `npm run geo:load-city -- --ibge <código da cidade da sua loja de dev>` (Curitiba é 4106902; o código aparece no CEP da loja em Dados da loja).
2. Abra **Loja › Entrega**: os bairros oficiais aparecem tracejados no mapa.
3. Toque num deles, ponha uma taxa e **Adicionar bairro**: ele entra na lista com o selo "IBGE" e sai da camada tracejada.
4. Selecione um bairro desenhado, toque noutro oficial, **Usar em ‹bairro›**, salve e recarregue: o contorno ficou o do IBGE.
5. No checkout da loja, um endereço dentro desse bairro marca a área sozinho (030).

## Verificação

`npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` e `npm run lint:sql` (decisão 206: commit da tarefa com código e migration). `db:check` pelo banco de teste.
