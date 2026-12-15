# Domínio: unidades

O que existe **hoje** no código: o cadastro de unidades (spec 000) e o funcionamento gravado de cada unidade (spec 005, T01 a T05). O comportamento pedido está na [spec 005](../specs/005-funcionamento-loja.md), e as decisões, no [`decisoes.md`](../decisoes.md) (92 a 97).

## O estado de "aberta"

A unidade está aberta **pelo horário e sem pausa** (D3). A conta é o `openingState` do `opening-hours`, com os turnos da unidade, o `tenants.time_zone` e o `paused_until`.

- **A coluna `units.is_open` não é mais lida nem escrita** (decisão 93). Ela fica no banco, com o default, até uma migration futura. O `isOpen` da API é sempre igual a `status.open`.
- **Sem turno, a unidade está sempre fechada** (D2). Uma unidade nova nasce assim.
- **O relógio é o do banco** (`select now()` na transação), nunca o `ctx.clock`. O fuso é o do restaurante: o service lê o `tenants.time_zone` (tabela global, em `tenantTimeZone`) **antes** de abrir a transação do tenant.
- **`POST /close` pausa:** grava `paused_until` com o fim do turno atual. Fora de turno, `422 unit_not_in_shift`. Já pausada, devolve a unidade sem gravar.
- **`POST /open` retoma:** grava `paused_until = null`. Sem pausa, devolve a unidade sem gravar. Passado o `paused_until`, a pausa acaba sozinha.
- O evento `unit.status_changed` sai só quando o estado muda, com `{ unitId, isOpen, changedBy }` e o `isOpen` já depois da mudança. Pausar e retomar não mexem no `version`.
- O `Unit` do admin traz `status` (`open`, `paused`, `closesAt`, `opensAt`, `timeZone`) e `pausedUntil`. O `timeZone` é o do restaurante: os textos de "hoje", "amanhã" e a hora saem dele, não do navegador (decisão 202). O `GET /operation` traz o mesmo `status`.

A unidade nasce com o tenant (spec 014, decisão 180): o `createTenant` chama `insertFirstUnit`, com o nome do restaurante, sem telefone nem endereço e sem `unit_settings`.

## Conceitos

| Termo | No código | O que é |
|---|---|---|
| Unidade | `units` | Um ponto de venda do tenant: nome, telefone, endereço (texto e campos). `paused_until` guarda a pausa até o fim do turno; a coluna `is_open` não é mais usada |
| Turno | `unit_shifts` | Um intervalo de abertura num dia da semana (0 = domingo), em minutos do dia. `closes_at` menor que `opens_at` vira o dia; igual é 24 h. Até 3 por dia (D1) |
| Configurações | `unit_settings` | Uma linha por unidade: modo de entrega, taxa fixa, retirada, pedido mínimo, tempos, os 5 pagamentos, a chave Pix e o `autoCancelMinutes` (cancelamento automático do pedido sem resposta: nulo = desligado, ou de 5 a 60 min; campo obrigatório no `PUT`, a aba Entrega tem o seletor). Sem linha, a unidade não vende (entrega e retirada desligadas, nenhum pagamento, `version: 0`) |
| Bairro | `unit_neighborhoods` | Nome, taxa, ordem e cidade (`city_ibge_code`, `city_name`, `state`), por unidade. `kind` é `neighborhood` (bairro) ou `city` (cidade inteira, sem contorno). O nome é único por cidade. Nunca se apaga, só se desativa (D7) |

## O endereço da unidade

Spec 023, decisão 198. O endereço é estruturado: CEP, rua, número, complemento, bairro, cidade, UF, código IBGE da cidade e um ponto no mapa (`latitude` e `longitude`, o pino na porta da loja). É o `Address` de [`address.ts`](../../packages/contracts/src/address.ts); o ponto é o centro do futuro mapa de entrega.

- **Entrada:** `CreateUnitInput` e `UpdateUnitInput` trazem `address: AddressInput | null`. Obrigatórios: CEP, rua, número, bairro, cidade e UF. `address: null` limpa tudo; campo ausente no `PATCH` não mexe no endereço.
- **O servidor monta o texto:** `address_line` = `formatAddressLine(address)`, "Rua X, 482 – Sala 2 – Centro, Cidade/SP". O admin nunca o envia. A loja, o checklist da Home ("Dados") e o pedido continuam lendo `addressLine`, sem mudança.
- **Loja antiga:** só tem o texto (`address: null`, `addressLine` preenchido). O admin mostra o texto como "Endereço atual" e convida a preencher pelo CEP. Até lá, nada quebra.
- **Banco:** colunas opcionais em `units`, com CHECK de formato. `units_address_complete_check`: CEP, rua, número, bairro, cidade e UF vêm todos juntos ou todos nulos. `units_location_pair_check`: latitude e longitude vêm juntas.
- **CEP e localização:** módulo `geo` da API (`GET /public/cep/:cep` e `GET /staff/geo/locate`), com cache na tabela global `geo_lookups`. Veja [integrações](../integracoes.md).
- **Admin:** em Dados da loja, o cartão "Endereço" (`UnitAddressFields.vue`): CEP com máscara e "Buscar endereço", os campos (editáveis, com a dica "Veio do CEP") e o mapa com o pino arrastável (`FfMapPin.vue`, Leaflet carregado só nessa tela). A regra fica em `address-form.ts`: faltar rua, número, bairro, cidade ou UF bloqueia o salvar, com a mensagem no campo. Sem coordenada do CEP, a tela pede a localização ao Nominatim quando o dono sai do campo Número; sem resultado, o mapa abre no Brasil.

## Onde está

| Parte | Caminho |
|---|---|
| Contratos | [`units.ts`](../../packages/contracts/src/units.ts) (cadastro) e [`operation.ts`](../../packages/contracts/src/operation.ts) (funcionamento) |
| Horário e Pix | [`packages/opening-hours`](../../packages/opening-hours/src/opening-hours.ts) e [`packages/pix`](../../packages/pix/src/pix.ts) |
| API do cadastro | [`units.routes.ts`](../../apps/api/src/modules/units/units.routes.ts) |
| API do funcionamento | [`units.operation.routes.ts`](../../apps/api/src/modules/units/units.operation.routes.ts) |
| Seed | [`units.operation.seed.ts`](../../apps/api/src/modules/units/units.operation.seed.ts) |

## Rotas do funcionamento

Todas sob `/staff/units/:unitId`. Ler pede `units.read`; gravar, `units.update`. Unidade fora do escopo de quem chama ou de outro tenant responde `404`, antes de qualquer leitura ou gravação.

| Rota | O que faz |
|---|---|
| `GET /operation` | O `status`, os turnos, as configurações e os bairros (inativos inclusive) |
| `PUT /shifts` | Troca a semana inteira. A D1 do `opening-hours` falha com `422 shifts_invalid` e o motivo em `details` |
| `PUT /settings` | `version` 0 cria; senão tem de bater (`409`). Depois: D6 (`no_fulfillment_mode`), D10 (`no_payment_method`) e D11 (`pix_key_invalid`). A chave Pix é gravada normalizada |
| `POST /neighborhoods`, `PATCH /neighborhoods/:id`, `PUT /neighborhoods/order` | Nome único sem acento e sem caixa, até 200 por unidade (o limite do reordenar). Desativar o último bairro ativo no modo `neighborhoods` falha. A ordem não sobe o `version` |
| `POST /pix-preview` | O "copia e cola" de um valor, com a chave gravada |

## Trava

Toda gravação de turno, configuração ou bairro toma, no começo, um advisory lock por unidade (`unit-operation:<unitId>`, em [`units.operation.lock.ts`](../../apps/api/src/modules/units/units.operation.lock.ts)). Ele impede, por exemplo, desativar o último bairro ao mesmo tempo que se troca o modo de entrega.

## Seed

`DEMO_OPERATION` tem o funcionamento da seção 12 da spec: o forno-alto abre 24 h, entrega por bairro (Centro, Jardim e Vila Nova), retirada e os 5 pagamentos, com uma chave Pix de teste; o nonna-verde abre de terça a domingo, das 18:00 às 23:30, com taxa fixa. O `seedUnitOperation` só grava em unidade sem `unit_settings`.

## O que a loja pública recebe

`GET /api/public/stores/by-host/:host` (cache de 10 s) devolve, por unidade, o `PublicUnitOperation` (D12), definido em [`operation.ts`](../../packages/contracts/src/operation.ts) e usado pelo `PublicStore` em `units.ts`:

- `status` (o mesmo do admin) e `week` (os turnos);
- `delivery`: o modo, a taxa só no modo `fixed`, os bairros **ativos** (por `sort`, `name`) só no modo `neighborhoods`, e os tempos (`null` com a entrega desligada);
- `pickup` (ligada ou não, com os tempos), `minOrderCents` e `payments` (cinco booleanos).

**A chave Pix nunca sai:** nem o tipo, nem o nome do recebedor, nem a cidade. A loja só sabe **quais** formas de pagamento estão ligadas. Unidade sem `unit_settings` sai com entrega `off`, retirada desligada, mínimo 0 e nenhum pagamento.

## Telas do admin

Em `apps/admin/src/modules/units/`. As regras ficam em `.ts` testável; as telas só ligam os campos.

- **Sem lista de unidades** (spec 014, decisão 181): o menu não tem "Unidades", e `/loja/unidades`, `/loja/unidades/nova`, `/loja/unidades/:id` e as `/unidades*` antigas levam a `/loja/dados`. O dono não cria unidade pelo admin. Sem unidade, as telas de Loja e o painel de pedidos dizem "Esta loja ainda não tem unidade. Fale com o suporte."
- **Pausar e Retomar:** ficam no cartão da loja (`StoreStatusCard`), no rodapé do menu. Mostra o `unitStatusText` (hora no fuso da loja, `status.timeZone`): "Aberta até 23:30", "Pausada até 21:10", "Fechada · abre hoje às 18:00" (ou "amanhã", ou o dia da semana) e "Fechada · sem horário". O botão **Pausar** (aberta) ou **Retomar** (pausada) chama `POST /close` ou `POST /open`; fechada pelo horário, não há botão. Sem `units.toggle_open`, só o texto. `422 unit_not_in_shift` mostra a mensagem do erro.
- **Trocar de empresa:** no menu do perfil, no cabeçalho, acima de "Sair", só com mais de um vínculo; leva a `/empresa`.
- **Dados, Horários, Entrega e Pagamento:** telas de Loja (`/loja/dados` etc.), sobre a unidade ativa. O estado das telas de operação é o `useUnitOperation`, que lê `GET /operation` e recarrega depois de cada gravação (`409` recarrega e avisa).
- **Horários** (`/loja/horarios`, spec 024a, decisão 202): cartão "Semana padrão" em largura inteira, uma linha por dia (`ShiftDayRow`): toggle, turnos inline (até 3, "+1 dia", "24 horas"), linha do tempo de 06h às 06h e o menu "Copiar para…" e "Limpar". O toggle é atalho: um dia está aberto se e só se tem turno; desligar guarda os turnos na sessão e ligar os restaura (ou cria 18:00–23:00). No topo do cartão: resumo ("6 dias abertos · 36,5 h por semana"), "Copiar horários" (`CopyDaysDialog`) e "Aplicar modelo" (Só jantar, Almoço e jantar). Sem turno gravado, o estado vazio (`ShiftsEmptyState`) oferece os modelos; "Continuar" só preenche o formulário, sem salvar. Os erros aparecem por dia (`dayErrors`: hora inválida, sobreposição, começa antes de fechar o turno da noite anterior) e bloqueiam o salvar. O salvar é o de sempre (`FfSaveBar`, decisão 208: botão à direita do título e barra no fim da tela, sem barra presa): "Salvar alterações" grava com `PUT /shifts` e recarrega a unidade ativa. O cabeçalho tem Pausar/Retomar (`units.toggle_open`), e o item "Horários" do menu ganha um ponto laranja quando a unidade não tem nenhum turno.
- **Entrega** e **Pagamento** (`settings-form.ts`): um formulário só, gravado junto com o "Salvar" de qualquer das duas abas (`PUT /settings`). O que o modo desligado não usa vai como `null` (taxa fora do modo fixo, tempos do que está desligado, Pix com o Pix desligado). Os bairros têm Salvar por linha, setas e uma linha para criar; só a criação, a edição e a ordem chamam a API de bairros.
- **Prévia do Pix:** "Gerar prévia de R$ 1,00" chama `POST /pix-preview` e mostra o "copia e cola" num campo só leitura, com "Copiar". Usa a chave **gravada**: salve antes de gerar. Sem QR code.

## A loja

A página da loja ([`StorePage.vue`](../../apps/loja/src/pages/StorePage.vue)) mostra a **unidade principal** (`primaryUnit`): a primeira aberta ou, sem nenhuma, a primeira. A escolha entre unidades é da spec 006 (decisão 92). Os textos são funções puras do `store-core` (`operation/status-text.ts` e `operation/conditions.ts`), com a hora do fuso do restaurante (`status.timeZone`, não o do navegador; decisão 202). O ajudante do fuso fica em `operation/zoned-time.ts`, porque o store-core não importa o `opening-hours`:

- **Cabeçalho:** `statusText`: "Aberta · fecha às 23:30", "Pausada · volta às 21:10", "Fechada · abre hoje às 18:00" (ou "amanhã", ou o dia da semana) e "Fechada" sem turno.
- **Barra de condições:** `deliverySummary`: entrega (fixa ou "a partir de" o menor bairro), tempo, pedido mínimo (só se maior que 0) e "Retirada no balcão". O botão "Horários e pagamento" abre o diálogo com `weekRows` (7 dias a partir de hoje no fuso da loja; "vira o dia", "24 horas" ou "Fechado") e `paymentNames`.
- **Loja fechada:** um aviso com `role="status"`. O cardápio, o montador e o carrinho continuam funcionando; o bloqueio do pedido é da 006.
- **Recarga:** o estado vem da API. Enquanto a página está montada, o `reloadStore()` relê a loja a cada 60 s, só com a aba visível (ao voltar, relê na hora; 034b); se falhar, mantém a loja atual.
- A lista "Nossas unidades" segue com "Aberta agora"/"Fechada" por unidade.

## Entrega por seleção (spec 032, decisão 211)

- **Dado:** cada cidade atendida é **cidade inteira** (uma linha `kind = 'city'`, com a taxa) ou **por bairros** (linhas `kind = 'neighborhood'`, do IBGE ou digitadas). Criar ou reativar uma linha de um modo desativa, na mesma transação, as linhas ativas do outro modo na mesma cidade. Linha antiga sem cidade vale na cidade da loja.
- **API:** `POST /neighborhoods` exige `cityIbgeCode`; nome e UF da cidade vêm do servidor (da loja ou da lista do IBGE). `GET /neighborhoods/official?city=` devolve código e nome dos bairros do IBGE, carregando a cidade na hora se ela ainda não foi buscada. `GET /staff/geo/cities?state=` lista os municípios da UF. IBGE fora do ar: `503 geocode_unavailable`.
- **Admin:** a aba Entrega tem um cartão por cidade e o diálogo "Adicionar cidade" (UF e município). Não tem mapa de áreas nem setas de ordem: a lista de cada cidade fica em ordem alfabética.

## Contorno do bairro (spec 028, decisão 207)

> Desde a 032 (decisão 211), o desenho e o clique no mapa saíram da tela. O contorno guardado e o `PATCH` com `area` continuam, e a área pelo ponto (030) segue usando-os.


- **Dado:** `unit_neighborhoods.area` é um GeoJSON `Polygon` de um anel só, em `[lng, lat]`, de 4 a 500 pontos, fechado (`GeoPolygon`, em [`address.ts`](../../packages/contracts/src/address.ts)). `area_source` é `drawn` (desenhado no admin) ou `ibge` (copiado do bairro oficial, spec 031). As duas colunas vêm juntas ou nulas; o banco recusa tipo que não seja `Polygon`.
- **API:** `PATCH /neighborhoods/:id` aceita `area` (ou `null` para apagar); a origem é do servidor. Contorno inválido responde `400`. `Neighborhood` devolve `area` e `areaSource`; a rota pública da loja não devolve o contorno (teste garante).
- **Admin:** na aba Entrega, o mapa (`FfMapAreas.vue`, Leaflet e Geoman, carregado só nessa tela) abre no pino da loja, que vem da unidade ativa (`useActiveUnitStore`). Verde: bairro ativo; cinza: inativo. Tocar no bairro, na lista ou no mapa, o seleciona; "Desenhar área", "Editar área" e "Apagar área" mudam só o formulário. A barra de salvar grava junto, e "Descartar" volta ao gravado. Bairro sem contorno continua valendo e ganha o selo "sem área". A regra pura fica em `area-form.ts` (`toGeoPolygon`, `areaError`, `sameArea`); `useLeafletMap.ts` é a base comum com o `FfMapPin.vue`.

## Área pelo ponto do endereço (spec 030, decisão 209)

- **Rota pública:** `GET /public/stores/by-host/:host/delivery-area?unitId&street&number&city&state`, em `units.delivery-area.ts`. Limite por IP (60 por hora, chave `delivery_area_ip:`; passou: `429`). Unidade de outro tenant: `404`.
- **Ordem:** sem nenhum bairro ativo com contorno, responde `{ unknown: true }` sem chamar o Nominatim. Senão localiza o endereço (`locateAddress`, porta pública do módulo `geo`, com cache e cota global) e confere o ponto em cada contorno (`pointInPolygon`, ray casting em `units.area.ts`; a borda conta como dentro).
- **Resposta:** `{ match: id }`, `{ outside: true }` ou `{ unknown: true }`. Nominatim fora do ar ou cota estourada também dão `unknown`. Nunca traz o ponto nem o contorno (teste).

## Bairros do IBGE (spec 031, decisão 210)

- **Malha:** tabela global `geo_neighborhoods` (sem tenant), uma linha por bairro da cidade: código de 10 dígitos, nome, cidade, UF e `area` (`Polygon` de um anel, até 500 pontos). Carregada por `npm run geo:load-city -- --ibge <código da cidade>` (veja `operacao.md`). O conversor (`modules/geo/ibge-neighborhoods.ts`) fica com a maior parte do `MultiPolygon`, descarta buracos e simplifica (Douglas-Peucker) até caber em 500 pontos.
- **Rota:** `GET /staff/units/:unitId/neighborhoods/official` (permissão `units.read`) devolve `{ items: [{ code, name, area }] }` da cidade da unidade: pelo `city_ibge_code` e, sem ele, pela cidade e UF, sem acento e sem caixa. Sem cidade ou sem malha: lista vazia.
- **Gravação:** `POST /neighborhoods` e `PATCH /neighborhoods/:id` aceitam `ibgeCode`. O servidor busca o bairro oficial, exige que seja da cidade da unidade (senão `400`) e copia `area`, com `area_source = 'ibge'` e `ibge_code`. `area` e `ibgeCode` juntos dão `400`. Gravar `area` (desenho) zera o `ibge_code`. `Neighborhood` devolve `ibgeCode`; a rota pública continua sem contorno e sem código.
- **Admin:** na aba Entrega, os bairros oficiais ainda não usados aparecem tracejados no mapa, atrás das áreas da loja (`officialAreas` do `FfMapAreas.vue`). Tocar num deles abre o painel com "Adicionar bairro" (Taxa; cria na hora, com o contorno) e, com um bairro da lista selecionado, "Usar em ‹bairro›" (troca o contorno no formulário; a barra de salvar grava e "Descartar" desfaz). A linha do bairro ganha o selo "IBGE". Editar os cantos depois vira `drawn`. Falha ao carregar a lista só some com a camada.
