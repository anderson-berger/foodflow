# 030 — A área pelo ponto do endereço (`entrega/area-pelo-ponto`)

Status: plano aprovado em 13/12/2026. Tarefa 4 do [estudo 021](021-estudo-endereco-entrega.md). Decisão nova: 209. Branch `feat/030-area-pelo-ponto`.

## Objetivo

No checkout, depois de rua, número e cidade, o servidor localiza o endereço do cliente. Ele marca o bairro cujo contorno, desenhado na 028, contém esse ponto. O cliente ainda pode trocar o bairro. Fora de todos os contornos, a tela só avisa. As duas regras foram escolhidas pelo usuário em 13/12/2026.

## Como funciona

1. O cliente preenche rua, número e cidade, pelo CEP ou à mão. Ao sair do campo Número, a loja chama `GET /public/stores/by-host/:host/delivery-area`, passando a unidade e o endereço.
2. O servidor localiza o endereço pelo Nominatim. Ele usa o mesmo cache e a mesma cota de 1 consulta por segundo da 023, mais um limite por IP. Depois confere, entre os bairros ativos com contorno, qual contém o ponto.
3. A resposta tem três formas:
   - `{ match: id }`: o ponto caiu num bairro;
   - `{ outside: true }`: há contornos, mas o ponto caiu fora de todos;
   - `{ unknown: true }`: não deu para localizar, a loja não tem contornos ou o serviço caiu.
   - A resposta nunca traz o ponto nem os contornos. A loja continua sem os contornos (decisão 207).
4. Com `match`, a área fica marcada com o aviso "Pelo seu endereço". Se o cliente já escolheu outra área, a dele não é trocada. Essa marcação tem prioridade sobre a sugestão pelo nome do CEP (025), que continua valendo quando o resultado é `unknown`.
5. Com `outside`, aparece o aviso "Seu endereço parece fora da área de entrega. Confira o bairro." O cliente ainda pode escolher e pedir.
6. A taxa continua sendo a da área escolhida, calculada pelo servidor no pedido (decisões 14 e 200). Nada muda em `POST /orders`.

## Decisões

- **Respeita:**
  - 197 e 207: a loja não recebe mapa nem contorno;
  - 198: o CEP pelo servidor;
  - 200: a lista fechada continua, e a escolha é do cliente;
  - 104: o limite por IP na rota pública.
- **Nova, 209** (o número é conferido na `main` e nas branches antes do commit): "A loja (cliente) passa a usar a localização pelo Nominatim, só pelo servidor, na rota `delivery-area`. A rota tem limite por IP, cache de 30 dias e a cota global de 1 consulta por segundo. Ela devolve só o id do bairro, 'fora' ou 'desconhecido', nunca o ponto nem o contorno. O ponto marca a área, e o cliente pode trocar. Fora de todos os contornos, a loja só avisa. Muda a 201 nesse ponto."

## Arquivos

**Contratos** (`packages/contracts/src/address.ts` e `units.ts`, ou um `delivery-area.ts`):
- `DeliveryAreaQuery`: `unitId`, `street`, `number`, `city` e `state`.
- `DeliveryAreaResult`: `{ match: uuid } | { outside: true } | { unknown: true }`.
- Testes em `packages/contracts/test/`.

**API:**
- `apps/api/src/modules/geo/index.ts` passa a exportar o `locateAddress`, a porta pública do módulo (regra `module-internals-are-private`).
- Função pura nova `pointInPolygon(point, GeoPolygon)`, por ray casting e sem dependência, em `apps/api/src/modules/units/units.area.ts`. Ela tem teste próprio: dentro, fora, na borda e polígono côncavo.
- Rota nova em `units.public.routes.ts`, `GET /public/stores/by-host/:host/delivery-area`, que segue o padrão de `orders.public.routes.ts`:
  - `resolvePublicTenant` e `withTenant` com `accountId: null`;
  - limite por IP com `throttle.reserveCharges`, chave `delivery_area_ip:`, 60 por hora;
  - lê os bairros ativos com `area` da unidade, com uma função nova no repositório que recebe a unidade;
  - unidade de outro tenant dá 404.
- Na service, a ordem das checagens é:
  1. Sem nenhum contorno, responde `unknown` sem chamar o Nominatim.
  2. Senão, chama o `locateAddress`.
  3. Se o Nominatim cair ou estourar a cota, responde `unknown` (sem 503), porque o checkout não pode travar.
  4. Por fim, faz o ponto em polígono.
- Testes em `units/__tests__/units.delivery-area.test.ts`, com `fetch` falso:
  - ponto dentro;
  - ponto fora;
  - sem contorno, sem chamar o Nominatim;
  - Nominatim fora do ar dá `unknown`;
  - bairro inativo é ignorado;
  - outro tenant dá 404;
  - o limite estoura com 429;
  - o corpo não contém `lat`, `lng` nem `coordinates`.

**api-client:** `packages/api-client/src/units.ts` (ou o arquivo das rotas públicas da loja) ganha `deliveryArea(host, query)`. Um caso novo em `endpoints.test.ts`.

**store-core** (`packages/store-core/src/checkout/`):
- `address-lookup.ts` ganha a regra pura `applyAreaResult(state, result)`. Ela decide o aviso (`by_address`, `outside` ou nenhum) e a área a marcar, sem trocar a escolha do cliente.
- `useCheckout.ts`:
  - `locateArea()` roda só na entrega por bairro, com rua, número e cidade preenchidos, e no máximo uma chamada por endereço;
  - novo estado `areaStatus`;
  - expõe o aviso para a tela.
- Testes em `test/address-lookup.test.ts` e `test/useCheckout.test.ts`:
  - `match` marca a área;
  - não troca a escolha do cliente;
  - `outside` mostra o aviso;
  - `unknown` mantém a sugestão pelo CEP;
  - mesmo endereço não chama de novo.

**Loja:** `apps/loja/src/modules/checkout/pages/CheckoutPage.vue`:
- chama `locateArea` ao sair do campo Número, e também ao sair de Rua ou Cidade, se o Número já estiver preenchido;
- mostra os avisos "Pelo seu endereço" e "Seu endereço parece fora da área de entrega. Confira o bairro." junto dos avisos da 025, com as mesmas classes.
- Testes em `apps/loja/src/__tests__/CheckoutPage.test.ts`: os dois avisos.

**Docs:**
- `docs/integracoes.md`: o Nominatim também atende a loja, pelo servidor;
- `docs/domains/loja.md` e `docs/domains/unidades.md`;
- `docs/decisoes.md`: a 209, na seção da spec 021;
- `docs/ROADMAP.md`:
  - a tarefa 4 fica concluída;
  - a 028 ganha o PR #217;
  - a linha da 021 no Marco 2 é atualizada.

## Etapas (Sonnet, numa chamada; a tarefa é média)

1. Contratos.
2. `pointInPolygon` e o teste dele.
3. Rota, service e repositório, com testes.
4. api-client.
5. store-core.
6. Loja.
7. Docs.
8. A verificação completa, uma vez, no fim (decisões 205 e 206).

## Critérios de aceite

- [ ] Endereço dentro de um contorno marca a área, com o aviso "Pelo seu endereço" e a taxa dela.
- [ ] Endereço fora de todos os contornos mostra o aviso, e o pedido ainda sai com o bairro escolhido.
- [ ] A escolha do cliente nunca é trocada.
- [ ] Sem contornos na loja ou com o Nominatim fora do ar, o checkout segue como na 025, sem erro e sem travar.
- [ ] A resposta nunca traz ponto nem contorno (teste).
- [ ] Limite por IP com 429; cota global de 1 consulta por segundo; cache (teste).
- [ ] A verificação completa passa.

## Como testar (na tela)

1. Na Entrega do admin, desenhe o contorno de um bairro em volta de uma rua que você conhece, e deixe outro bairro sem contorno.
2. Na loja, monte um pedido com entrega e preencha um endereço nessa rua. Ao sair do Número, a área deve vir marcada, com "Pelo seu endereço".
3. Troque para um endereço longe dos contornos: deve aparecer o aviso de fora da área, e mesmo assim dá para escolher um bairro e enviar.
4. Escolha outro bairro à mão e mude o número: a sua escolha deve continuar.
