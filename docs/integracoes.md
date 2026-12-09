# FoodFlow — Integrações

O que o FoodFlow usa de fora **hoje**, conferido no código. Resumo: o sistema não chama nenhum serviço de terceiros além da AWS e do banco, e **não recebe webhooks**.

## O que existe

| Serviço | Para quê | Onde no código | Em dev e no CI |
|---|---|---|---|
| **Postgres** (Neon em stage e prod) | Todos os dados | `apps/api/src/platform/db/` | Postgres 18 do devcontainer |
| **Amazon S3** | Imagens: logo, capa e fotos | `apps/api/src/platform/images/s3-storage.ts` | Disco local (`disk-storage.ts`) |
| **AWS Lambda** (invocação) | A API dispara o worker do outbox depois do commit | `apps/api/src/platform/outbox/trigger.ts` (`LambdaWorkerTrigger`) | O worker roda no mesmo processo |
| **CloudFront** | Fica na frente da API e serve as imagens do S3 | `apps/api/src/platform/http/middlewares/origin-secret.ts` | Não existe; o middleware fica desligado |
| **Pix** | O "copia e cola" do pedido | `packages/pix/` | Igual |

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

## Notificações do navegador

O painel de pedidos usa APIs do próprio navegador, não um serviço: som, `Notification` e trava de tela acesa (`apps/admin/src/modules/orders/browser-alarm.ts`). Nada sai do aparelho. Veja [pedidos](domains/pedidos.md#o-painel).
