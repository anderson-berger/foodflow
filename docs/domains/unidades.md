# Domínio: unidades

O que existe **hoje** no código: o cadastro de unidades (spec 000) e o funcionamento gravado de cada unidade (spec 005, T01 a T04). O comportamento pedido está na [spec 005](../specs/005-funcionamento-loja.md), e as decisões, no [`decisoes.md`](../decisoes.md) (92 a 97).

**O estado de "aberta" ainda é o da spec 000.** O `isOpen`, o `open` e o `close` continuam gravando e lendo a coluna `units.is_open`. Eles passam a ser "pausar e retomar", calculados pelo horário, na T05. Até lá, o horário gravado aqui não muda se a loja está aberta.

## Conceitos

| Termo | No código | O que é |
|---|---|---|
| Unidade | `units` | Um ponto de venda do tenant: nome, telefone, endereço. `is_open` é o botão atual de abrir e fechar. `paused_until` existe, mas ninguém grava nem lê ainda |
| Turno | `unit_shifts` | Um intervalo de abertura num dia da semana (0 = domingo), em minutos do dia. `closes_at` menor que `opens_at` vira o dia; igual é 24 h. Até 3 por dia (D1) |
| Configurações | `unit_settings` | Uma linha por unidade: modo de entrega, taxa fixa, retirada, pedido mínimo, tempos, os 5 pagamentos e a chave Pix. Sem linha, a unidade não vende (entrega e retirada desligadas, nenhum pagamento, `version: 0`) |
| Bairro | `unit_neighborhoods` | Nome, taxa e ordem, por unidade. Nunca se apaga, só se desativa (D7) |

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
| `GET /operation` | Turnos, configurações e bairros (inativos inclusive) |
| `PUT /shifts` | Troca a semana inteira. A D1 do `opening-hours` falha com `422 shifts_invalid` e o motivo em `details` |
| `PUT /settings` | `version` 0 cria; senão tem de bater (`409`). Depois: D6 (`no_fulfillment_mode`), D10 (`no_payment_method`) e D11 (`pix_key_invalid`). A chave Pix é gravada normalizada |
| `POST /neighborhoods`, `PATCH /neighborhoods/:id`, `PUT /neighborhoods/order` | Nome único sem acento e sem caixa, até 300 por unidade. Desativar o último bairro ativo no modo `neighborhoods` falha. A ordem não sobe o `version` |
| `POST /pix-preview` | O "copia e cola" de um valor, com a chave gravada |

## Trava

Toda gravação de turno, configuração ou bairro toma, no começo, um advisory lock por unidade (`unit-operation:<unitId>`, em [`units.operation.lock.ts`](../../apps/api/src/modules/units/units.operation.lock.ts)). Ele impede, por exemplo, desativar o último bairro ao mesmo tempo que se troca o modo de entrega.

## Seed

`DEMO_OPERATION` tem o funcionamento da seção 12 da spec: o forno-alto abre 24 h, entrega por bairro (Centro, Jardim e Vila Nova), retirada e os 5 pagamentos, com uma chave Pix de teste; o nonna-verde abre de terça a domingo, das 18:00 às 23:30, com taxa fixa. O `seedUnitOperation` só grava em unidade sem `unit_settings`.
