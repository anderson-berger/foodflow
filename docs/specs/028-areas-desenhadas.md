# 028 — Áreas de entrega desenhadas no mapa (`entrega/areas-desenhadas`)

Status: concluída em 13/12/2026 (plano aprovado no mesmo dia). Tarefa 3a do [estudo 021](021-estudo-endereco-entrega.md). Decisão nova: 207. Branch `feat/028-areas-desenhadas`.

A tarefa 3 do estudo se divide em duas:
- **3a (esta):** o dono desenha a área de cada bairro no mapa. Isso funciona em qualquer cidade.
- **3b (`entrega/bairros-ibge`, depois):** os bairros oficiais do IBGE aparecem no mapa para clicar. Depende da cidade do piloto, que o usuário ainda não informou.

## Objetivo

Na aba Entrega, o dono vê um mapa centrado na loja, com o contorno de cada bairro de entrega. Para cada bairro, ele pode desenhar e editar esse contorno. A taxa continua na lista, como hoje. O contorno fica guardado no bairro; a tarefa 4 vai usá-lo para escolher a área pelo ponto do endereço.

## Como funciona

1. A aba Entrega ganha um mapa ao lado da lista de bairros, ou acima dela no celular. O mapa abre no pino da loja (tarefa 023); sem pino, abre na cidade da loja ou no Brasil.
2. Cada bairro com contorno aparece no mapa: verde quando ativo, cinza quando inativo.
3. Tocar no bairro, na lista ou no mapa, destaca esse bairro. O destacado ganha os botões "Desenhar área" (sem contorno) ou "Editar área" e "Apagar área".
4. "Desenhar" abre o traço de polígono: o dono clica os cantos e fecha. "Editar" deixa arrastar os cantos.
5. O contorno muda o bairro na hora, como o nome e a taxa. A **barra de salvar** de hoje grava tudo junto, e "Descartar" desfaz.
6. Bairro sem contorno continua valendo, só na lista, como hoje (decisão 199). A loja não recebe o contorno.

## Decisões

- **Respeita:**
  - 197: Leaflet e OSM, com o desenho pelo `@geoman-io/leaflet-geoman-free`.
  - 199: a área é o bairro de hoje com geometria em GeoJSON e origem; bairro sem geometria continua valendo.
  - 194: a barra de salvar.
  - 189: as regras visuais.
- **Nova, 207** (o número é conferido na `main` e nas branches antes do commit): "O contorno do bairro é um GeoJSON `Polygon` de um anel só, sem buraco, com no máximo 500 pontos, guardado em `unit_neighborhoods.area` (`jsonb`), com `area_source = 'drawn'`. A loja não recebe o contorno: quem decide a área pelo ponto é o servidor (tarefa 4). A tarefa 3 do estudo 021 se divide em 3a (desenhar) e 3b (bairros do IBGE)."

## Arquivos

**Banco:** a migration `packages/db/migrations/20270110000001_neighborhood_area.sql`.
- A tabela `unit_neighborhoods` ganha:
  - `area jsonb`, com CHECKs: é objeto, `area->>'type' = 'Polygon'` e `octet_length(area::text) <= 40000`;
  - `area_source text`, com CHECK `in ('drawn', 'ibge')`.
- `area` e `area_source` ficam as duas nulas ou as duas preenchidas.
- Depois: `db:dump` e `db:types` gerados num banco temporário, os casos novos em `unit-operation.constraints.test.ts`, `lint:sql` e uma linha em `docs/database.md`.

**Contratos:**
- `packages/contracts/src/address.ts` (ou um `geo.ts` novo) ganha o `GeoPolygon`:
  - `{ type: 'Polygon', coordinates: [ring] }`, com o anel em `[lng, lat]`;
  - de 4 a 500 pontos, com o primeiro igual ao último;
  - longitude e latitude na faixa válida.
- `packages/contracts/src/operation.ts`:
  - `Neighborhood` ganha `area: GeoPolygon | null` e `areaSource: 'drawn' | 'ibge' | null`;
  - `UpdateNeighborhoodInput` aceita `area: GeoPolygon | null` opcional. A origem é definida pelo servidor: `drawn` quando há contorno, nula quando não há;
  - `PublicUnitOperation` não muda.
- Testes em `packages/contracts/test/`.

**API** (`apps/api/src/modules/units/`):
- `units.operation.service.ts`, `units.operation.repository.ts` e `units.operation.mapper.ts`: gravam e devolvem a área. `version` e o resto da regra não mudam.
- Os mappers públicos continuam sem a área; um teste garante isso.
- Testes em `units.operation*.test.ts`.

**Admin:**
- Dependência nova: `@geoman-io/leaflet-geoman-free`.
- Novo composable `apps/admin/src/components/map/useLeafletMap.ts`, com o que hoje está em `FfMapPin.vue`: tiles e atribuição vindos da configuração, ponto de partida e destruição no `onBeforeUnmount`. O `FfMapPin.vue` passa a usá-lo, sem mudar de comportamento.
- Novo `apps/admin/src/components/map/FfMapAreas.vue`:
  - props: `areas` (`{ id, name, active, area }`), `selectedId`, `editing` (`'draw' | 'edit' | null`), `center` e `storePoint`;
  - emite `select(id)` e `change(id, GeoPolygon | null)`;
  - pinta os polígonos e mostra o pino da loja (o `divIcon` do `FfMapPin`);
  - o Geoman entra só no modo de desenhar ou editar;
  - destrói o mapa ao sair da tela.
- Novo `apps/admin/src/modules/units/area-form.ts`, com regras puras:
  - `toGeoPolygon(latlngs)`: fecha o anel e arredonda para 6 casas;
  - `areaError`: avisa quando há menos de 3 cantos ou mais de 500 pontos;
  - `sameArea(a, b)`.
  - Testes em `apps/admin/src/__tests__/area-form.test.ts`.
- `settings-form.ts` e `delivery-form.ts`:
  - o `NeighborhoodForm` ganha `area`;
  - `sameNeighborhood` compara a área com `sameArea`;
  - o `planSave` e o `runStep` mandam a área quando ela muda.
  - Os testes `delivery-form.test.ts` ganham casos de área.
- `tabs/DeliveryTab.vue`:
  - o mapa entra ao lado da lista no desktop e acima dela no celular;
  - linha selecionada e botões Desenhar, Editar e Apagar área;
  - um selo "sem área" na linha de quem não tem contorno.
  - O ponto da loja chega do `StoreOperationPage.vue`, que já carrega a unidade ou passa a carregar pelo `useUnits`. A executora escolhe o caminho mais curto e informa qual usou.
- Fixtures do admin (`fixtures.ts`, `api-mock.ts`): o bairro ganha `area: null` e `areaSource: null`.

**Fixtures fora do admin, que só mudam pelo campo novo:**
- `apps/api/src/modules/orders/__tests__/fixtures.ts`;
- `packages/api-client/__tests__/endpoints.test.ts`;
- `packages/store-core/test/checkout.test.ts`, só se tipar com o `Neighborhood` do admin.

**Docs:**
- `docs/domains/unidades.md`;
- `docs/decisoes.md`, com a 207 na seção da spec 021;
- `docs/ROADMAP.md`:
  - na seção 021, a linha 3 vira 3a (concluída) e 3b (bloqueada, à espera da cidade do piloto), e a 4 depende da 3a;
  - a 021 ganha uma frase sobre a 028;
  - a mudança de processo entra com o PR #215.

## Etapas (Sonnet, num worktree)

1. Migration, tipos, teste de constraints e `lint:sql`.
2. Contratos e os testes deles.
3. API e os testes dela.
4. Admin:
   1. `useLeafletMap`, depois o `FfMapPin` usando o composable;
   2. `FfMapAreas` e o `area-form` com teste;
   3. os formulários e o `DeliveryTab`.
5. Docs e a verificação completa (decisão 206: commit da tarefa).

## Critérios de aceite

- [x] O mapa da Entrega abre no pino da loja e mostra os bairros com contorno: verde para os ativos, cinza para os inativos.
- [x] Desenhar o contorno de um bairro, salvar e recarregar mantém o contorno.
- [x] Editar os cantos e "Descartar" volta ao contorno salvo. "Apagar área" e salvar deixa o bairro sem contorno, e ele continua na lista e na loja.
- [x] Contorno com menos de 3 cantos ou com mais de 500 pontos é barrado, no admin com mensagem e na API com 400. O banco recusa um tipo que não seja `Polygon` (CHECK).
- [x] A rota pública da loja não devolve `area`, garantido por teste.
- [x] O `FfMapPin` continua funcionando como na 023.
- [x] A verificação completa e o `lint:sql` passam.

## Como testar (na tela)

1. Aplique a migration nova no banco de dev. No admin, abra **Loja › Entrega**, com o modo por bairro e dois bairros cadastrados.
2. Selecione um bairro, toque em **Desenhar área**, contorne uma região no mapa e salve. Recarregue a página: o contorno deve continuar lá.
3. Toque em **Editar área**, arraste um canto e toque em **Descartar**: o contorno volta ao que estava.
4. Toque em **Apagar área** e salve: o bairro fica com o selo "sem área" e continua aparecendo no checkout da loja.
5. Abra **Dados da loja** e confira se o pino da loja continua funcionando.
