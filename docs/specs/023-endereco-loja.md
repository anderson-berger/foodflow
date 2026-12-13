# 023 — Endereço da loja (`endereco/loja`)

Status: plano aprovado em 13/12/2026. Primeira tarefa do [estudo 021](021-estudo-endereco-entrega.md). Decisão nova: 201. Branch `feat/023-endereco-loja`.

## Objetivo

O endereço da loja deixa de ser texto solto. Passa a ter CEP, rua, número, complemento, bairro, cidade e UF, preenchidos a partir do CEP, mais um pino no mapa que marca a porta da loja. Esse pino é o centro do futuro mapa de entrega (tarefa 3 da 021).

## Como funciona

1. Em Dados da loja, o dono digita o CEP e toca em "Buscar endereço".
2. A API consulta o CEP no BrasilAPI e, se ele falhar, no ViaCEP. A resposta fica guardada no banco por 30 dias, numa tabela global sem tenant.
3. Rua, bairro, cidade e UF vêm preenchidos e podem ser corrigidos. Se o serviço de CEP cair, o dono digita tudo à mão.
4. Se o CEP trouxe coordenada, o mapa abre ali. Se não trouxe, a API localiza rua, número e cidade no Nominatim (OSM). Essa rota é só do admin, guarda o resultado e faz no máximo 1 consulta por segundo no sistema todo. Se nada for encontrado, o mapa abre no Brasil.
5. O dono arrasta o pino até a porta e salva. O servidor grava os campos e também monta o `address_line` em texto. Com isso a loja, o checklist da Home e o resto continuam funcionando sem mudança.
6. Loja antiga, que só tem o texto, vê esse texto como "endereço atual" e é convidada a preencher pelo CEP.

## Decisões

- **Respeita:** 197 (Leaflet e OSM só no admin, tiles em configuração), 198 (`Address` único; CEP pelo servidor com cache; `address_line` montado), 14 (o servidor decide), 104 (rota pública com limite por IP), 189 (seção com título em coluna de 280 px), 194 (barra de salvar).
- **Nova, 201** (conferir o número na `main` e nas branches antes do commit): "Quando o CEP não traz coordenada, o admin localiza o endereço da loja pelo Nominatim, numa rota só de staff, com cache e no máximo 1 consulta por segundo no sistema todo (política do OSM). A loja (cliente) não usa essa rota sem decisão nova."

## Arquivos

**Banco**: `packages/db/migrations/20270108000001_unit_address.sql` (dbmate, padrão das anteriores)
- `units` ganha colunas, todas opcionais e com CHECK:
  - `postal_code` (`^\d{8}$`), `street` (≤120), `street_number` (≤20), `complement` (≤80), `district` (≤80), `city` (≤80), `state` (`^[A-Z]{2}$`), `city_ibge_code` (`^\d{7}$`);
  - `latitude` e `longitude` em `numeric(9,6)`, as duas nulas ou as duas preenchidas, dentro da faixa válida;
  - um CHECK de completude: CEP, rua, número, bairro, cidade e UF vêm todos juntos ou ficam todos nulos.
- Tabela global `geo_lookups` (`kind` `cep` ou `geocode`, `key`, `payload jsonb`, `fetched_at`; chave primária `(kind, key)`), sem RLS de tenant, como as tabelas de plataforma. O Sonnet confere o padrão em `docs/database.md`.
- Gerar de novo com `db:dump` e `db:types`. Teste de constraints em `packages/db/__tests__/unit-address.constraints.test.ts`. Uma linha nova na tabela de migrations de `docs/database.md`.

**Contratos**: novo `packages/contracts/src/address.ts`, exportado no index
- `PostalCode`: aceita com ou sem hífen e normaliza para 8 dígitos.
- `GeoPoint` (`lat`, `lng`) e `Address` (os campos acima e `location: GeoPoint | null`).
- `AddressInput`: obrigatórios CEP, rua, número, bairro, cidade e UF; opcionais complemento, código IBGE e `location`.
- `CepLookupResult`: rua, bairro e `location` podem ser nulos, porque há CEP de cidade inteira.
- `GeocodeInput` e `GeocodeResult` (`location | null`).
- Funções puras `formatAddressLine(address)` ("Rua X, 482 – Sala 2 – Centro, Cidade/SP") e `formatPostalCode`.
- Em `units.ts`: `Unit` ganha `address: Address | null` e mantém `addressLine`. `CreateUnitInput` e `UpdateUnitInput` trocam `addressLine` por `address: AddressInput | null`. `PublicStore` não muda.
- Teste em `packages/contracts/test/address.test.ts`.
- Erros novos em `errors.ts`: `cep_not_found` (404), `cep_unavailable` (503) e `geocode_unavailable` (503). O limite usa o `too_many_attempts` (429) que já existe.

**API**: novo módulo `apps/api/src/modules/geo/` (index, routes, service, providers, repository, `__tests__`)
- `GET /public/cep/:cep`: público, sem tenant, limite por IP pelo `throttle.ts` (`LIMITS.cepIp`, por exemplo 60 por hora). Lê o cache e, sem cache, chama BrasilAPI v2 e depois ViaCEP, com timeout de 3 s cada e `User-Agent` próprio.
- `GET /staff/geo/locate?street&number&city&state`: precisa de sessão de staff. Lê o cache e, sem cache, chama o Nominatim (`countrycodes=br`, `User-Agent` próprio), com no máximo 1 consulta por segundo no sistema todo. O Sonnet vê se a janela do `throttle.ts` aceita 1 s; se não aceitar, usa um limitador simples dentro do módulo.
- Os provedores recebem o `fetch` por parâmetro, e os testes passam um `fetch` falso. Os testes cobrem: cache acertado, BrasilAPI cai e o ViaCEP responde, os dois caem e dá `cep_unavailable`, CEP inexistente e limite estourado.
- Módulo units (`units.service.ts`, `units.repository.ts`, `units.mapper.ts`): grava as colunas e monta `address_line = formatAddressLine(...)`; com `address: null`, limpa tudo. O mapper monta o `address`. `units.first-unit.ts` não muda, porque tudo fica nulo. Testes de rota em `units/__tests__/`.

**api-client**: `packages/api-client/src/geo.ts` (`lookupCep`, `locate`) e a troca do campo em `units.ts`. Casos novos em `__tests__/endpoints.test.ts`.

**Admin**
- Dependências `leaflet` e `@types/leaflet` em `apps/admin/package.json`.
- `apps/admin/quasar.config.ts`: `build.env` com `MAP_TILE_URL` e `MAP_ATTRIBUTION`, que por padrão são o OSM (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`, "© OpenStreetMap").
- `apps/admin/src/components/map/FfMapPin.vue`, reaproveitável na tarefa 3:
  - Leaflet com o CSS importado no próprio componente;
  - pino em `divIcon` com SVG, sem as imagens padrão do Leaflet, que quebram no bundler;
  - `v-model` com o `GeoPoint | null`, arrastar e clicar movem o pino, prop `center`;
  - texto acessível ("Arraste o pino até a porta da loja");
  - destrói o mapa no `onBeforeUnmount`.
- `apps/admin/src/modules/units/address-form.ts`, regra pura no padrão de `settings-form.ts`:
  - `toAddressForm`, `addressFormError`, `toAddressInput`, `addressChanged`;
  - `applyCepResult`: preenche só o que veio e marca quais campos vieram do CEP.
  - Testado em `apps/admin/src/__tests__/address-form.test.ts`.
- `apps/admin/src/modules/units/components/UnitAddressFields.vue`:
  - CEP com máscara `#####-###`, no padrão do telefone de `UnitDataForm.vue:59`, e o botão "Buscar endereço";
  - os campos em `FfField`, em grade, e o `FfMapPin` ao lado;
  - estados: buscando, não encontrado, serviço fora ("Preencha à mão");
  - endereço antigo em texto mostrado como "Endereço atual".
- `UnitDataForm.vue` e `useUnits.ts`: o campo `addressLine` vira o cartão "Endereço" (`FfCard aside`). `changesFrom` compara `address` por valor. `FIELD_MESSAGES` ganha as mensagens dos campos do endereço.

**Loja**: nada muda. Ela continua lendo o `addressLine`, agora montado pelo servidor.

**Docs**
- `docs/integracoes.md`: CEP (BrasilAPI e ViaCEP), Nominatim e tiles do OSM, com limites, atribuição e o que acontece quando cada um cai.
- `docs/domains/unidades.md`: o endereço estruturado.
- `docs/specs/023-endereco-loja.md`: este plano.
- `docs/decisoes.md`: a decisão 201.
- `docs/ROADMAP.md`: tarefa 1 da 021 concluída, no commit.

## Etapas (Sonnet, num worktree)

1. Migration, `db:dump`, `db:types` e teste de constraints. Rodar `lint:sql`.
2. Contratos e testes de contrato.
3. Módulo `geo` (provedores, cache, limites, rotas) e testes.
4. Módulo units (gravar, montar o texto, mapper) e testes.
5. api-client e testes.
6. Admin: dependência, `FfMapPin`, `address-form.ts` com teste, `UnitAddressFields`, `UnitDataForm` e `useUnits`.
7. Docs. Depois, a verificação completa.

## Critérios de aceite

- [ ] CEP válido preenche rua, bairro, cidade e UF; o número fica em foco.
- [ ] Com o BrasilAPI fora, o ViaCEP responde; com os dois fora, aparece "Preencha à mão" e o formulário continua salvando.
- [ ] O segundo pedido do mesmo CEP não chama o serviço externo (teste com o `fetch` falso).
- [ ] Sem coordenada no CEP, o mapa abre no ponto do Nominatim; sem resultado, abre no Brasil. O pino arrasta e o ponto é salvo.
- [ ] Salvar grava os campos e o `address_line` montado; a loja mostra o texto novo e o passo "Dados" da Home continua concluído.
- [ ] Faltar rua, número, bairro, cidade ou UF bloqueia o salvar, com mensagem no campo; o banco recusa endereço pela metade (CHECK).
- [ ] Endereço antigo só em texto aparece como "Endereço atual" até ser refeito.
- [ ] `/public/cep` responde 429 depois do limite por IP; `/staff/geo/locate` responde 401 sem sessão.
- [ ] O mapa mostra a atribuição "© OpenStreetMap", e o endereço dos tiles vem da configuração.
- [ ] Verificação: `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` e `npm run lint:sql`.

## Como testar (na tela)

1. `npm run dev`, abra o admin e vá em **Loja › Dados da loja**.
2. Digite um CEP real da sua cidade e toque em **Buscar endereço**: confira rua, bairro, cidade e UF, e se o mapa abriu perto.
3. Preencha o número, arraste o pino até a porta e **Salve**. Recarregue a página: tudo deve continuar lá.
4. Abra a loja e confira o endereço novo na seção da unidade.
5. Digite um CEP inexistente (00000-000): deve aparecer a mensagem, e os campos ficam livres para digitar.
