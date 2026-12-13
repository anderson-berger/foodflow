# 020 — O esgotado só volta quando alguém reativa

Status: **concluída no PR desta branch** (13/12/2026). Decisão 196. Branch: `feat/020-esgotado-manual`.

## Objetivo

Quem marca um item como esgotado é quem desmarca: nada volta sozinho. Saem a aba "Esgotado" da Configuração (o modo `next_day`/`manual`, decisão 191) e a hora de volta (`sold_out_until`).

## Como funciona

- Marcar esgotado grava `sold_out = true`, sem hora. O item fica esgotado até alguém desmarcar, em Produtos (produto e variação) ou na Configuração (opção).
- A etiqueta no admin é só "Esgotado". Somem "Volta às 05:00" e "Até reativar".
- A Configuração do cardápio perde a aba "Esgotado"; a descrição da página perde "e quando o esgotado volta".
- Na loja, "Esgotado hoje" vira "Esgotado". O erro de pedido com item esgotado diz "Produto esgotado" (e "Sabor esgotado", se existir), sem "hoje".
- Quem pode marcar não muda (decisão 89, `catalog.toggle_availability`).
- A migration libera os itens cuja hora de volta já passou (eles já estavam disponíveis na loja) e mantém esgotados os outros, agora sem hora.

## Arquivos

```
packages/db/migrations/20270107000001_sold_out_manual.sql   nova: libera os vencidos; drop das checks e da coluna sold_out_until
                                                            em menu_products, menu_variants e menu_option_items; drop table catalog_settings
packages/db/schema.sql, packages/db/src/types.ts           gerados de novo pelos scripts do repo
packages/db/__tests__/menu.constraints.test.ts             sem as checks de sold_out_until
packages/contracts/src/catalog.ts                          saem SoldOutMode, CatalogSettings, PutCatalogSettingsInput; resultado sem until
packages/contracts/src/menu.ts                             Availability = { soldOut }
packages/contracts/src/errors.ts                           mensagens de esgotado sem "hoje"
packages/api-client/src/catalog-staff.ts                   saem getCatalogSettings e putCatalogSettings
apps/api/src/modules/catalog-availability/                 saem as rotas /staff/catalog/settings, get/putCatalogSettings, modeOf,
                                                           sold-out-until.ts (e os testes dele), dbNow e as funções de settings do
                                                           repositório; setAvailability grava só soldOut
apps/api/src/modules/menu/menu.repository.ts               soldOutNow vira a leitura de sold_out; writeSoldOut sem until
apps/api/src/modules/menu/menu.public.repository.ts        idem
apps/api/src/modules/menu/menu.mapper.ts, menu.public.mapper.ts   availability só com soldOut
apps/admin/src/modules/menu/tabs/SoldOutTab.vue            apagado
apps/admin/src/modules/menu/tabs.ts, pages/ConfigPage.vue  sem a aba esgotado
apps/admin/src/modules/menu/availability.ts                sem a hora; soldOutText → "Esgotado" ou null; ajustar quem usa availabilityLabel
apps/loja/src/modules/menu/components/MenuProductCard.vue, menu-builder/components/MenuPartPicker.vue,
apps/loja/src/dev/ComponentsPage.vue                       "Esgotado hoje" → "Esgotado"
testes                                                     os que citam until, soldOutMode, catalog/settings, "Volta às",
                                                           "Até reativar" ou "Esgotado hoje"
docs/decisoes.md                                           a 196; a 191 vira "Substituída pela 196"
docs/specs/004-catalogo-geral.md (D7, D8), docs/specs/016-esgotado-na-lista.md   nota: desde a 020, decisão 196
docs/domains/cardapio.md, docs/database.md, docs/produto-v1.md   sem modo, sem hora de volta, "esgotado" sem "hoje"
docs/ROADMAP.md                                            a 020 concluída
```

`tenantTimeZone` fica: cupons e unidades usam.

## Etapas

1. Migration, `schema.sql` e `types.ts`.
2. Contratos e api-client.
3. API: `catalog-availability` e `menu`.
4. Admin e loja.
5. Testes.
6. Docs (as decisões e o ROADMAP ficam com o Opus na revisão).

## Critérios de aceite

1. A Configuração do cardápio não tem a aba "Esgotado"; `?aba=esgotado` cai na primeira aba.
2. Marcar esgotado não grava hora, e a resposta não traz `until`.
3. O item não volta sozinho: teste da API com o relógio do banco adiantado continua esgotado.
4. Desmarcar libera o item no admin e na loja.
5. A migration libera os itens com a hora vencida e mantém esgotados os outros.
6. Não sobra `soldOutUntil`, `sold_out_until`, `soldOutMode`, `catalog_settings`, `catalog/settings`, "Volta às", "Até reativar" nem "sgotado hoje" fora das migrations antigas, do `dist` e dos docs históricos.
7. A verificação passa, com o `lint:sql`.

## Como testar

1. Admin, Cardápio › Configuração: não há aba "Esgotado".
2. Cardápio › Produtos: marcar um produto como esgotado. A linha diz "Esgotado", sem hora.
3. Na loja, o produto aparece com "Esgotado" e não dá para pedir.
4. Desmarcar no admin: o produto volta a ser pedido na loja.
5. Numa opção (Configuração › Adicionais), marcar e desmarcar esgotado: mesmo comportamento.

## Decisões

| # | Resumo |
|---|---|
| 196 | **Nova:** o esgotado não volta sozinho; fica até alguém desmarcar. Saem o modo do esgotado (`catalog_settings`, a aba "Esgotado") e a hora de volta (`sold_out_until`). Substitui a 191, a D7 e a D8 da spec 004 e o "volta sozinho no dia seguinte" da 183 |
| 89 | Respeitada: quem pode marcar esgotado não muda |

## Fora do escopo

- Marcar esgotado com prazo, ou perguntar "até quando" ao marcar.
- Mudar quem pode marcar esgotado.
