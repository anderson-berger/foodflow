# Spec 021 — Endereço, mapa e áreas de entrega · estudo

Status: aprovado em 13/12/2026 (decisões 197 a 200). Maquete: <https://claude.ai/artifact/53NwF5RiWUk5tXeUomj2fm> (Dados da loja, checkout e Entrega com o mapa).

> Estudo, não spec de execução. Ele organiza as três peças e registra as decisões. As tarefas saem dele, cada uma com o seu plano (processo v2, decisão 195).

## 1. De onde vem

O dono pediu três coisas que se completam (13/12/2026):

1. **Endereço de verdade**, e não um texto solto, nos dados da loja.
2. **Mapa da região**, para ver os bairros e marcar onde entrega, inclusive na cidade vizinha.
3. **Preço por área**: nas áreas marcadas, a taxa de cada uma.

As decisões 74 e 95 já previam "CEP e raio depois". Este estudo é esse depois.

## 2. O modelo

```
Endereço estruturado  →  Área de entrega  →  Taxa da área
(CEP, rua, nº, bairro,    (nome, cidade,       (o checkout acha a área
 cidade, UF, ponto)        geometria, origem)    pelo endereço do cliente)
```

- **Endereço** (`Address`): CEP, logradouro, número, complemento, bairro, cidade, UF, código IBGE da cidade e ponto (lat/lng), que é opcional. Um tipo só, usado na loja, no checkout e na cópia gravada no pedido.
- **Área de entrega**: evolui o bairro de hoje (`unit_neighborhoods`). Tem nome, taxa e ativo, como hoje, e ganha cidade, geometria opcional e **origem**:
  - `ibge`: o bairro oficial, copiado da malha do IBGE;
  - `drawn`: um polígono que o dono desenhou;
  - `radius`: um raio em km a partir da loja (depois, decisão 74).
- **Taxa**: continua na área. O que muda é como o pedido encontra a área: hoje o cliente escolhe numa lista; depois, o CEP sugere; no fim, o ponto do endereço decide.

Uma área sem geometria continua valendo: é o bairro de hoje, só na lista. Assim nada do que existe quebra.

### 2.1 Glossário proposto

| Termo | Significa |
|---|---|
| Endereço | O endereço estruturado, da loja ou do cliente |
| Área de entrega | Onde a loja entrega, com a sua taxa. Hoje, "bairro" |
| Bairro oficial | Um polígono da malha do IBGE, igual para todos os tenants |
| Origem | De onde veio a forma da área: `ibge`, `drawn` ou `radius` |

Na tela, o dono continua vendo "bairro" quando a área é um bairro. "Área" aparece só quando ele desenha.

## 3. O que existe hoje

| Peça | Onde | Como é |
|---|---|---|
| Endereço da loja | `units.address_line` (`packages/db/migrations/20261201000002_tenant_tables.sql:18`) | Texto até 200. Editado em `UnitDataForm.vue` (Dados da loja) via `PATCH /staff/units/:unitId`. A loja mostra em `StoreUnits.vue:33`, no fim da página |
| Bairros | `unit_neighborhoods` (`20261230000001_unit_operation.sql:86-102`) | Nome, taxa, ordem, ativo, versão, RLS por tenant. Editados na aba Entrega (`DeliveryTab.vue`) |
| Modo de taxa | `unit_settings.delivery_mode` (`fixed`, `neighborhoods`, `off`) | `operation.ts:25,44` |
| Checkout | `CheckoutPage.vue:174-177`, `store-core/src/checkout/form.ts` | Endereço em texto e bairro num seletor. Endereço guardado no `localStorage` (`ff.customer.v1`) |
| Taxa no servidor | `orders.service.ts:114-143` | Recalcula pelo id do bairro; não aceita taxa do cliente (decisão 14). Grava a cópia do nome e da taxa no pedido |
| Pedido no admin | `OrderDetailDialog.vue:80` | `bairro · endereço` |
| Mapa, CEP, geo | — | Nenhuma dependência. Nenhum cliente HTTP externo no servidor. Sem CSP configurada |

A taxa por bairro já funciona. O que falta é o endereço com estrutura e a forma de cada área.

## 4. Pesquisa

### 4.1 Mapa: Leaflet e OpenStreetMap (decidido)

- O Leaflet é livre, inclusive para uso comercial.
- O servidor de tiles do OSM (`tile.openstreetmap.org`) aceita uso leve, com atribuição visível e identificação da aplicação. Uso pesado sem permissão pode ser bloqueado ([política de tiles](https://operations.osmfoundation.org/policies/tiles/)).
- O admin é uso leve: o dono abre o mapa para configurar as áreas, poucas vezes. Cabe.
- Um mapa na loja, para cada cliente, já seria uso pesado. Os planos gratuitos do Stadia e do MapTiler não permitem uso comercial ([Stadia](https://stadiamaps.com/faqs/), [MapTiler](https://www.maptiler.com/cloud/pricing/)). Se a loja tiver mapa um dia, vai precisar de provedor pago ou servidor próprio.
- **Proposta:** o endereço dos tiles e a atribuição ficam numa configuração do ambiente, para a troca de provedor não exigir código.
- Para desenhar e editar polígonos: `@geoman-io/leaflet-geoman-free`. Mantido, com desenhar, editar, recortar e "encaixar" na borda vizinha na versão gratuita. O `leaflet-draw` está parado.

### 4.2 Contornos dos bairros

- O IBGE publica a **Malha de Bairros do Censo 2022** em SHP e GeoPackage, do Brasil e por UF ([metadados](https://metadadosgeo.ibge.gov.br/geonetwork_ibge/srv/api/records/c0a902c4-1e02-43b3-ac7b-1318cc733da5)). São cerca de 17,5 mil bairros.
- Ela só cobre os bairros **criados por lei municipal**. Cidade sem lei de bairros não tem nenhum. Bairro "popular" que não está na lei também não aparece.
- No OSM, bairro é `boundary=administrative` com `admin_level=10`, e a cobertura no Brasil é irregular ([talk-br](https://lists.openstreetmap.org/pipermail/talk-br/2014-April/006734.html)).
- **Conclusão:** a malha do IBGE é o ponto de partida, mas o desenho pelo dono não é opcional. Ele precisa existir já na primeira entrega do mapa.

### 4.3 CEP e ponto do endereço

- **ViaCEP** e **BrasilAPI**: gratuitos, devolvem logradouro, bairro, cidade e UF pelo CEP. O BrasilAPI v2 tenta devolver a coordenada, mas nem sempre vem. Os limites de uso oficiais não foram achados (pendência).
- **Nominatim** (geocodificação do OSM): no máximo 1 consulta por segundo **somando todos os usuários** do sistema, com identificação e atribuição ([política](https://operations.osmfoundation.org/policies/nominatim/)). Serve com cache e baixo volume. Para escala, servidor próprio ou provedor pago.
- O nome do bairro que vem pelo CEP (base dos Correios) nem sempre bate com o do IBGE, nem com o nome que o restaurante usa. Casar por nome exige tolerância (sem acento, sem caixa) e, às vezes, apelidos.
- Seria o **primeiro cliente HTTP externo** do servidor (`docs/integracoes.md` hoje diz "sem CEP, sem mapa").

### 4.4 Onde fazer a conta "o ponto está dentro da área?"

- **PostGIS**: o certo para escala, mas pede extensão no Postgres do devcontainer, do teste e da Neon (a Neon tem).
- **TypeScript** (`@turf/boolean-point-in-polygon`) com a geometria guardada em GeoJSON (`jsonb`): basta para dezenas de áreas por loja. Sem extensão nova.
- **Proposta:** TypeScript e GeoJSON na v1. Se um dia precisar de índice espacial, a migração para PostGIS é local.

## 5. Propostas

| # | Proposta | Recomendação |
|---|---|---|
| A | Tipo `Address` único em `contracts`, com ponto opcional | Sim |
| B | Busca por CEP pelo **servidor** (uma rota `GET /public/cep/:cep`), com cache, e não direto do navegador | Sim: um lugar só para trocar o provedor, para o limite e o cache, e nada de CSP nova na loja |
| C | Provedor de CEP: BrasilAPI, com o ViaCEP de reserva | Sim, depois de confirmar os limites |
| D | `unit_neighborhoods` ganha `city`, `geometry` (GeoJSON), `source` e `ibge_code`, em vez de uma tabela nova | Sim: os pedidos já apontam para ela, e o nome "bairro" segue na tela |
| E | Malha do IBGE numa tabela **global** (`geo_neighborhoods`), sem tenant, carregada por cidade por um script da plataforma | Sim: igual para todos, e só carrega a cidade que tem cliente |
| F | Ao marcar um bairro oficial, a área **copia** a geometria. A malha pode mudar sem mexer na área do dono | Sim |
| G | No mapa, o dono clica no bairro oficial para ligar ou desligar e desenha quando o bairro não existe | Sim |
| H | Taxa digitada na própria área, no mapa e na lista | Sim: a lista de hoje continua, o mapa é outra vista dela |
| I | Checkout: a lista fechada de áreas continua, e o CEP **sugere** a área pelo nome | Sim na v1 |
| J | Checkout: o ponto do endereço escolhe a área sozinho | Depois. Depende do geocodificador e do erro de casar nomes |
| K | Mapa na loja, para o cliente | Não na v1 (custo dos tiles, 4.1) |
| L | Raio em km como origem `radius` | Depois, sem mudar o modelo |
| M | Endereço do pedido gravado estruturado (colunas novas) e o `address_line` mantido como texto montado | Sim: a comanda e o painel continuam funcionando |
| N | Geometria em GeoJSON e conta em TypeScript, sem PostGIS | Sim na v1 |

## 6. Decidido no estudo

Aprovado pelo usuário em 13/12/2026, sobre este estudo e a maquete.

| Nº | Decisão | Propostas |
|---|---|---|
| 197 | Mapas com Leaflet e tiles do OpenStreetMap, só no admin; o endereço dos tiles e a atribuição ficam em configuração. Desenho de área com `@geoman-io/leaflet-geoman-free`. Mapa na loja exige decisão nova | 4.1, K |
| 198 | Endereço estruturado, num tipo só (`Address`), para a loja, o checkout e o pedido, com o ponto opcional. O CEP é buscado pelo servidor, com cache (BrasilAPI, ViaCEP de reserva). O pedido guarda o endereço estruturado e mantém o `address_line` montado | A, B, C, M |
| 199 | A área de entrega é o bairro de hoje com cidade, geometria em GeoJSON, origem (`ibge`, `drawn`, `radius`) e código IBGE. A malha do IBGE fica numa tabela global, carregada por cidade, e a área copia o contorno ao ser ligada. O dono liga bairros no mapa, desenha o que falta e dá a taxa na área. A conta "ponto dentro da área" é em TypeScript, sem PostGIS | D, E, F, G, H, N |
| 200 | No checkout, a lista fechada de áreas continua, e o CEP só sugere a área pelo nome. A área escolhida pelo ponto do endereço e o raio em km ficam para depois, sem mudar o modelo. Realiza o "CEP e raio depois" das decisões 74 e 95 | I, J, L |

## 7. Riscos

- **Cidade sem bairros no IBGE.** O mapa abre vazio, e o dono só desenha. Mitigação: o desenho existe desde a primeira entrega do mapa (4.2).
- **Nome do CEP diferente do nome da área.** A sugestão erra, e o cliente escolhe na lista. O pedido nunca fica sem área por causa disso (proposta I).
- **Bloqueio do servidor de tiles do OSM.** Mitigação: tiles em configuração (4.1).
- **Primeiro serviço externo.** Se o CEP cair, o checkout não pode travar: o cliente digita o endereço à mão.
- **Tamanho da malha.** A malha do Brasil inteiro é grande. Mitigação: carregar só a cidade pedida e simplificar o polígono ao importar.

## 8. Divisão sugerida

Cada linha é uma tarefa, com o seu plano, a sua branch e o seu PR (decisão 195). Cada uma funciona sozinha.

| Ordem | Tarefa | Entrega |
|---|---|---|
| 1 | `endereco/loja` | `Address` em `contracts`, rota de CEP no servidor, componente de endereço com busca por CEP, Dados da loja com endereço estruturado e o ponto da loja no mapa (o dono ajusta o pino) |
| 2 | `endereco/checkout` | O mesmo componente no checkout, o pedido gravado com o endereço estruturado, o CEP sugerindo a área |
| 3 | `entrega/mapa-areas` | Malha do IBGE carregada por cidade, a aba Entrega com o mapa, clicar para ligar o bairro, desenhar área, taxa na área |
| 4 | `entrega/area-pelo-ponto` | O ponto do endereço escolhe a área (proposta J) |
| — | `entrega/raio` | Raio em km (proposta L), quando o dono pedir |

A ordem 1 → 2 → 3 entrega valor a cada passo. A 3 pode vir antes da 2 se o mapa for mais urgente: ela só precisa do ponto da loja, que sai na 1.

## 9. Pendências

- **Cidade do piloto**: conferir se ela tem bairros na malha do IBGE. Isso decide se a tarefa 3 começa por "clicar nos bairros" ou por "desenhar".
- Limites de uso oficiais do BrasilAPI e do ViaCEP.
- O endereço exato do serviço de tiles na produção (o OSM direto ou um provedor), antes do deploy de stage.
- A comanda (não conferida no levantamento) mostra o endereço como o painel?
