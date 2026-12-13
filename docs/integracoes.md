# FoodFlow — Integrações

O que o FoodFlow usa de fora **hoje**, conferido no código. Além da AWS e do banco, só consulta CEP e localização de endereço (todos públicos e sem chave), e **não recebe webhooks**.

## O que existe

| Serviço | Para quê | Onde no código | Em dev e no CI |
|---|---|---|---|
| **Postgres** (Neon em stage e prod) | Todos os dados | `apps/api/src/platform/db/` | Postgres 18 do devcontainer |
| **Amazon S3** | Imagens: logo, capa e fotos | `apps/api/src/platform/images/s3-storage.ts` | Disco local (`disk-storage.ts`) |
| **AWS Lambda** (invocação) | A API dispara o worker do outbox depois do commit | `apps/api/src/platform/outbox/trigger.ts` (`LambdaWorkerTrigger`) | O worker roda no mesmo processo |
| **CloudFront** | Fica na frente da API e serve as imagens do S3 | `apps/api/src/platform/http/middlewares/origin-secret.ts` | Não existe; o middleware fica desligado |
| **Pix** | O "copia e cola" do pedido | `packages/pix/` | Igual |
| **BrasilAPI e ViaCEP** | Consulta de CEP, pela API | `apps/api/src/modules/geo/geo.providers.ts` | Igual; os testes usam `fetch` falso |
| **Nominatim (OSM)** | Localizar o endereço da loja (admin) e achar o bairro do cliente (loja, só pelo servidor) | `apps/api/src/modules/geo/geo.providers.ts` | Igual; os testes usam `fetch` falso |
| **Tiles do OpenStreetMap** | O mapa do admin, direto do navegador | `apps/admin/src/components/map/FfMapPin.vue` | Igual |

### Imagens (S3)

Tudo passa pela interface `ImageStorage`. O admin envia o arquivo direto ao S3, por um POST assinado com limite de tamanho e validade de 300 s. Depois a API confere os bytes e copia a imagem para a chave final. A imagem antiga é apagada pelo evento `image.discarded`. Os detalhes estão em [aparência](domains/aparencia.md#o-envio-da-imagem) e no [ADR-003](decisions/ADR-003-armazenamento-de-imagens.md).

Variáveis: `IMAGE_BUCKET` (obrigatória no Lambda) e `IMAGE_DISK_DIR` (dev).

### Worker (Lambda)

A API grava o evento no outbox na mesma transação do fato e, depois do commit, invoca a função do worker de forma assíncrona, no máximo uma vez por requisição. Uma varredura agendada pega o que sobrou. Veja [plataforma](domains/platform.md#outbox-e-worker).

Variável: `WORKER_FUNCTION_NAME` (obrigatória no Lambda da API).

### CloudFront

Em stage e prod, a API só aceita requisição com o header `X-Origin-Secret`, que o CloudFront põe. Comparação em tempo constante. Sem o segredo, `403`. `ORIGIN_SECRET` é obrigatória em `stage` e `prod`; em `local` e `test`, sem ela, o middleware não faz nada.

### Pix

É o **Pix estático** (decisões 73 e 97): o BR Code com a chave do restaurante e o valor do pedido, gerado por uma função pura, sem chamar banco nem PSP.

- A chave, o nome e a cidade ficam em `unit_settings`. A chave não sai no catálogo público.
- O `txid` é `PED<número do pedido>`.
- **Não há confirmação automática**: a equipe marca o pedido como pago no painel. Pix automático fica para depois (decisão 73).

### CEP (BrasilAPI e ViaCEP)

`GET /public/cep/:cep` (pública, sem tenant) consulta primeiro o BrasilAPI v2 e, se ele cair ou não achar, o ViaCEP. Cada um tem timeout de 3 s e a chamada leva um `User-Agent` do FoodFlow. A resposta achada fica por 30 dias na tabela global `geo_lookups`; o segundo pedido do mesmo CEP não sai do servidor. O BrasilAPI traz coordenada; o ViaCEP traz o código IBGE e não traz coordenada.

- **Limite:** 60 consultas por hora por IP (`cep_ip:<ip>` em `auth_throttle`), cobradas também quando o CEP está no cache. Passou: `429 too_many_attempts`.
- **Caiu:** os dois fora dá `503 cep_unavailable`; o admin mostra "Preencha à mão" e o formulário continua salvando. CEP que não existe dá `404 cep_not_found`.
- Sem chave nem cadastro. Nada de dado do cliente vai para fora: só o CEP.

### Localização do endereço (Nominatim)

`GET /staff/geo/locate?street&number&city&state` (só staff, permissão `units.update`) consulta o Nominatim (`countrycodes=br`) quando o CEP não trouxe coordenada. É a decisão 201: a loja (cliente) não usa essa rota.

A loja usa o mesmo Nominatim, só pelo servidor, em `GET /public/stores/by-host/:host/delivery-area` (spec 030, decisão 209, que muda a 201 nesse ponto). Mesmo cache e mesma cota global de 1 por segundo, mais limite por IP (`delivery_area_ip:`, 60 por hora). Cota estourada ou Nominatim fora do ar viram `{ unknown: true }`, sem erro: o checkout não trava.

- **Política do OSM:** no máximo 1 consulta por segundo no sistema todo (`nominatim:global` em `auth_throttle`, janela de 1 s) e `User-Agent` próprio. Passou: `429 too_many_attempts`; o admin só abre o mapa no Brasil.
- Cache de 30 dias em `geo_lookups`, por endereço em minúsculas. Só resultado achado é guardado.
- **Caiu:** `503 geocode_unavailable`; o dono põe o pino à mão.

### Bairros do IBGE (WFS)

O comando `npm run geo:load-city` (spec 031, decisão 210) busca os bairros de uma cidade no WFS do IBGE: `https://geoservicos.ibge.gov.br/geoserver/ows`, camada `CGMAT:qg_2022_650_bairro_agreg` (Censo 2022), filtrada por `cd_mun`. Use a versão **1.0.0** do WFS: ela devolve `[lng, lat]`; a 2.0.0 inverte os eixos. O sistema de coordenadas é o SIRGAS 2000, usado sem conversão (difere do WGS84 em menos de 1 m). Sem chave nem cadastro. Desde a 032 (decisão 211), o admin também carrega a cidade na hora em que o dono a abre na Entrega (`ibge-load.ts`, o mesmo código do comando), uma vez por cidade: a marca fica em `geo_lookups` (`kind = 'neighborhoods'`), inclusive para cidade sem bairros. A loja só lê a tabela `geo_neighborhoods`. Fora do ar: o comando falha com mensagem, a rota do admin responde `503 geocode_unavailable`, e nada muda no banco; no comando, use `--file` com um GeoJSON salvo.

### Municípios do IBGE (localidades)

A lista de municípios de uma UF, para o diálogo "Adicionar cidade" (spec 032), vem de `https://servicodados.ibge.gov.br/api/v1/localidades/estados/{UF}/municipios`. Sem chave nem cadastro. A rota `GET /staff/geo/cities?state=` guarda a lista por 30 dias em `geo_lookups` (`kind = 'cities'`).

### Tiles do OpenStreetMap

O mapa do admin (Leaflet) pede os tiles direto do navegador. O endereço (`MAP_TILE_URL`) e a atribuição (`MAP_ATTRIBUTION`) são variáveis do build do admin; o padrão é `https://tile.openstreetmap.org/{z}/{x}/{y}.png` e "© OpenStreetMap", que aparece no canto do mapa. O servidor público do OSM não é para tráfego pesado: se o uso crescer, troque a variável por um provedor de tiles contratado (decisão 197). Se o servidor de tiles cair, o mapa fica cinza, mas o pino e o formulário continuam funcionando. Só o admin usa mapa; a loja não.

## O que não existe

| Integração | Situação |
|---|---|
| Webhooks de entrada | Nenhum. Toda rota está em [plataforma](domains/platform.md#api) e nos documentos de domínio |
| Gateway de pagamento ou PSP | Não há (decisão 73) |
| Sistema do restaurante (PDV, Consumer) | Não há. A H1 foi assumida como "não depende" (decisão 113) |
| WhatsApp, iFood, PDV | Não há. O `orders.channel` já aceita `pos`, `whatsapp` e `ifood`, mas todo pedido nasce `storefront` |
| E-mail e SMS | Não há. Também não há recuperação de senha |
| Impressora | Não há. A comanda (decisão 111) espera a H5 |
| Monitoramento de erros | Não há. Veja [operação](operacao.md) |
| Fontes e scripts de CDN | Não há: as fontes da loja são servidas pelo próprio app |
| Mapa e CEP na loja (cliente) | Não há ainda: o checkout usa a lista de bairros (decisão 200) |

## Notificações do navegador

O painel de pedidos usa APIs do próprio navegador, não um serviço: som, `Notification` e trava de tela acesa (`apps/admin/src/modules/orders/browser-alarm.ts`). Nada sai do aparelho. Veja [pedidos](domains/pedidos.md#o-painel).
