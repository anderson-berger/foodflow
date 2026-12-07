# `loja/desempenho-capa` — LCP da loja com capa e botões de tamanho do montador

> Spec [003](../003-loja-standard.md) v2: seções 7.3 e 9 · Decisões 126 e 129 · Depende de: `loja/aceite-balcao` (PR #120) · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/loja-desempenho-capa` · Commit: `fix(loja): capa descoberta cedo e tamanhos do montador (loja/desempenho-capa)`
> Escrita contra a `main` em `f5bc55c` (PR #120). Com o merge desta, a 003c está aceita.

## Objetivo

Levar o LCP do forno-alto **com capa** a 2,5 s ou menos no `npm run perf:lighthouse` (spec, 9). Hoje fica entre 3,4 e 3,8 s, com nota de 77 a 89 e CLS 0. Sem capa, o LCP é de 1,8 s.

O elemento do LCP é a capa (`img.header__cover`, no `StoreHeader.vue`). Ela é descoberta tarde, porque a URL dela só existe depois de três passos em série:

1. o JS da loja baixa e roda;
2. o `useStorefrontStore().load()` chama a API (`/api/public/stores/by-host/<host>`, junto com os dois cardápios);
3. o `StorePage` desenha o topo.

O `index.html` não diz nada sobre a capa. A correção é anunciar a capa ao navegador antes do JS, sem mudar a API nem a infraestrutura.

Junto, uma correção pequena do montador que a `loja/aceite-balcao` viu: em 1280 px, os botões de tamanho quebram o texto ("Pequen/a", "Grand/e").

## Arquivos

```
apps/loja/index.html                                        script inline: pede a loja cedo e pré-carrega a capa
apps/loja/src/modules/store/components/StoreHeader.vue      fetchpriority="high" e loading="eager" na capa
apps/loja/src/modules/pizza-builder/components/SizePicker.vue  grade que se ajusta à largura
apps/loja/src/__tests__/earlyCover.test.ts                  novo: o script inline
docs/domains/loja.md                                        o pré-carregamento da capa e o LCP medido
docs/guides/demo-montador.md                                a seção "Medir o Lighthouse" sem a pendência
```

## Parte 1 — A capa descoberta cedo

**`index.html`:** um `<script>` inline no `<head>`, antes do ponto de entrada do Quasar. Ele:

1. pede `fetch('/api/public/stores/by-host/' + encodeURIComponent(location.hostname))`. O endereço é o mesmo do `storePath` do `packages/api-client/src/public.ts`: confira e, no comentário, aponte de onde ele vem;
2. se a resposta for 200 e o JSON tiver `appearance.coverUrl`, acrescenta ao `<head>` um `<link rel="preload" as="image" fetchpriority="high" href="<coverUrl>">`;
3. não lança erro em nenhum caso: rede, 404, JSON inválido ou sem capa terminam em silêncio. O app continua carregando a loja como hoje.

O script é ES5 simples, com até 25 linhas e um comentário em português que explica o porquê (LCP, spec 003, seção 9). Ele não guarda a resposta para o app: a loja continua pedindo `getStoreByHost` como hoje. A segunda chamada custa pouco, e reaproveitar a primeira mexeria no `store-core`. Se a medição mostrar que a chamada repetida pesa, diga no relatório; não implemente.

O script não pode quebrar o build nem o `e2e/serve.ts`. Confira que o Vite mantém o script inline no `dist/spa/index.html`.

**`StoreHeader.vue`:** na `img.header__cover`, `fetchpriority="high"` e `loading="eager"`. Nada mais muda.

**Teste (`earlyCover.test.ts`):** leia o `apps/loja/index.html`, extraia o script e rode-o com `fetch` falso e um `document` do happy-dom. Casos:

- com capa: um `link[rel="preload"][as="image"]` com o `href` da capa e `fetchpriority="high"`;
- sem capa, com 404 e com o `fetch` rejeitado: nenhum `link` e nenhum erro.

## Parte 2 — Medir

Mesma montagem da `loja/aceite-balcao`, descrita no `demo-montador.md` ("Medir o Lighthouse"). A capa e o logo do forno-alto precisam existir: se o `apps/api/.uploads` do worktree não tiver os arquivos, copie os do `/workspaces/foodflow/apps/api/.uploads` (só leitura na origem; o destino é ignorado pelo git).

Rode o `npm run perf:lighthouse` **cinco vezes** antes da parte 1 e cinco depois, e informe as dez notas e os dez LCP. O critério vale pela **mediana** das cinco de depois.

**Se a mediana do LCP ficar acima de 2,5 s depois da parte 1, pare e relate.** Inclua as subpartes do LCP (TTFB, atraso de carga, tempo de carga e atraso de renderização) e as três maiores oportunidades. Não mexa no CSS do Quasar nem no build: as aproximadamente 210 KiB de CSS sem uso são o próximo passo, e esse passo pede decisão.

## Parte 3 — Tamanhos do montador

Em 1280 px, a coluna do meio do montador tem cerca de 430 px. Isso acontece porque a sacola entra a partir de 1280 px (decisão 129). Com 4 colunas fixas, cada botão fica estreito demais para "Pequena" e "Grande".

No `SizePicker.vue`, troque as duas grades fixas (2 colunas no celular, 4 a partir de 1024 px) por uma só: `grid-template-columns: repeat(auto-fill, minmax(132px, 1fr))`. O resultado esperado:

- 2 colunas em 360 px;
- 4 colunas quando houver espaço;
- 3 colunas no meio estreito.

O nome do tamanho não quebra dentro da palavra (`overflow-wrap: normal`). Os testes do montador não leem a grade: nenhum deve mudar.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| D1 | `npm run perf:lighthouse` no forno-alto com capa, 5 vezes depois da parte 1 | Mediana do LCP ≤ 2,5 s, mediana da nota ≥ 85, CLS ≤ 0,1; as 10 medições no relatório |
| D2 | `dist/spa/index.html` | O script inline está lá |
| D3 | `earlyCover.test.ts` | Com capa: o `link` de preload; sem capa, 404 ou erro: nada e sem erro |
| D4 | Loja do nonna-verde (sem capa) e endereço sem loja | Abrem como hoje; nenhum erro no console |
| D5 | `perf:size` | Passa; o número no relatório (o script inline não conta no JS da primeira carga; diga se contar) |
| D6 | Montador em 360, 1024, 1280 e 1440 px | Nenhum nome de tamanho quebrado (prints) |
| D7 | `npm test` e `npm run e2e` | Passam, sem mudança de asserção |

### Testes que mudam

Nenhum teste existente muda. O único teste novo é o `earlyCover.test.ts`. Se outro precisar mudar de asserção, pare e relate.

## Revisão Opus

O Opus confere:

- que o script inline não lança erro em nenhum caminho e não atrasa o JS (ele não tem `await` no topo e não bloqueia nada além de si);
- que o endereço do `fetch` é o mesmo do `api-client`;
- as dez medições e a mediana;
- os prints do D6.

## Fora do escopo

- O CSS do Quasar e o build (parte 2: se não bastar, pare).
- Reaproveitar a resposta do script no `store-core`.
- Capa em tamanhos diferentes (`srcset`) e qualquer mudança na API, no CloudFront ou no cabeçalho de cache.
- O Lighthouse no CI (decisão 126).

## Ao terminar

Relatório da etapa 5: D1 a D7, um a um, com as dez medições. Prints em uma pasta fora do repositório: diga onde estão. Atualize o `docs/domains/loja.md` (o pré-carregamento e o LCP medido) e o `demo-montador.md` (tire a pendência do LCP, se o D1 passar). Commit local, sem push.
