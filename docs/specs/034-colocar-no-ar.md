# 034 — Colocar no ar (EatWise)

Status: plano aprovado em 14/12/2026. Decisões novas: 214 a 217. Esta branch (`docs/034-colocar-no-ar`) é só de docs; cada tarefa abaixo tem branch, sessão e PR próprios.

## Contexto

Uma análise de desempenho e custo antes do primeiro deploy levantou quatro questões:

1. a infra de deploy;
2. o backup e o alerta de erro;
3. o Neon de prod;
4. ajustes de desempenho.

A infra já está especificada na spec 000 (seção 13, T15b e T16): Lambda arm64 com 1024 MB, esbuild, CloudFront na frente e o mesmo artefato promovido de stage para prod. O que travava era o nome e o domínio (decisões 54, 62 e 82). Agora estão definidos: o produto se chama **EatWise** (decisão 214).

Respostas do usuário nesta sessão:

- O Neon de prod fica **ligado 24 h**. Confirma a seção 13 da spec 000, sem decisão nova: a varredura a cada 10 min acordaria o banco de qualquer jeito, e a primeira requisição não espera o compute partir.
- O alerta de erro sai do **CloudWatch, por e-mail**, sem serviço novo (decisão 216).
- Os endereços abaixo (decisão 215).

## Endereços

| | Prod | Stage |
|---|---|---|
| Marca e página comercial (planos, "Entrar") | `eatwise.com.br` | — |
| Admin do restaurante | `painel.eatwise.com.br` | `painel.stage.eatwise.com.br` |
| Lojas | `<slug>.eatwise.com.br` | `<slug>.stage.eatwise.com.br` |
| Plataforma (nós) | `admineatwise.com.br` | `stage.admineatwise.com.br` |
| API | `/api` em cada host acima (decisão 46) | igual |
| Reservado | `api.eatwise.com.br` (API pública e webhooks, no futuro) | — |

`STORE_BASE_DOMAIN` é `eatwise.com.br` em prod e `stage.eatwise.com.br` em stage.

### Por quê

- **A plataforma tem domínio próprio.** É o app com mais poder: o suporte entra em qualquer restaurante. Num domínio registrável separado, nenhuma loja divide "site" com ela. O `SameSite` do cookie protege, e não há cookie de subdomínio.
- **As lojas ficam em `<slug>.eatwise.com.br`.** O endereço é curto, e a marca aparece em todo link que o restaurante divulga. A disputa entre subdomínio e slug (decisão 147) se resolve pelos nomes reservados (`RESERVED_SLUGS`).
- **O admin do restaurante fica em `painel.`, e não na raiz.** O cliente entra por `eatwise.com.br` e clica em "Entrar" (`eatwise.com.br/entrar` leva ao painel). A raiz fica com a página comercial:
  - página comercial costuma levar Analytics, Pixel e chat; na mesma origem do admin, esses scripts leriam o `localStorage` e chamariam a API com a sessão do dono;
  - a página comercial pode ser feita em outra ferramenta e publicada sem o deploy do app.
- **A API continua em `/api` de cada host.** Assim não há CORS nem preflight: um preflight custaria uma ida e volta a mais em cada POST do checkout no 4G. O cookie `__Host-` continua host-only, e a sessão não muda. Quando houver integração externa, `api.eatwise.com.br` aponta para o mesmo API Gateway, sem mexer nos apps.
- **Painel e lojas no mesmo domínio registrável** revê a decisão 16. O `SameSite=Lax` deixa de separar uma loja do painel. O que continua protegendo:
  - o cookie host-only com prefixo `__Host-`, que um subdomínio não lê nem sobrescreve;
  - o `originGuard`, com a lista exata de `ALLOWED_ORIGINS`;
  - o código das lojas, que é todo nosso (Standard e Custom).

### Certificados e DNS

- ACM em us-east-1:
  - `eatwise.com.br` + `*.eatwise.com.br`;
  - `*.stage.eatwise.com.br`;
  - `admineatwise.com.br` + `*.admineatwise.com.br`.
- O CloudFront aceita o curinga numa distribuição (lojas) e o nome exato noutra (painel). A 034c confere isso no primeiro deploy.
- As duas zonas (`eatwise.com.br` e `admineatwise.com.br`) ficam no Route 53 da conta única (decisão 218), sem delegação. Os nomes `stage.…` são registros dentro da mesma zona. A validação dos certificados é por DNS, nessas zonas.

## Tarefas

| Tarefa | O quê | Depende de |
|---|---|---|
| **034a** `marca/eatwise` | `BRAND.name = 'EatWise'` (`packages/contracts/src/brand.ts`). Faltam em `RESERVED_SLUGS` (`packages/contracts/src/platform.ts`): `painel`, `stage`, `entrar`, `mail`, `blog`, `ajuda`, `status` e `docs`. Trocar `foodflow.menu` e `foodflow.com.br` nos docs, no runbook e nos exemplos. Identificadores internos não mudam (decisão 82) | 034 |
| **034b** `loja/pausa-polling` | A loja (`RELOAD_MS`, 60 s, em `apps/loja/src/pages/StorePage.vue`) e o acompanhamento (`POLL_MS`, 15 s, em `packages/store-core/src/order/useOrderTracking.ts`) param de consultar com a aba escondida (`visibilitychange`) e consultam na hora em que ela volta. O painel do admin não muda: o alarme de pedido depende dele | 034 |
| **034c** = 000-T15b `infra/stage` | A T15b como escrita, com os endereços acima e mais a retenção de logs e os alarmes (decisão 216) | 034a; runbook T15a executado pelo usuário; zonas no Route 53 |
| **034d** = 000-T16 `infra/prod` | A T16 como escrita, mais o backup (decisão 217): `docs/runbooks/backup.md` e a seção "Backup e recuperação" do `operacao.md` | 034c |

### Critérios de aceite

- **034a:** o nome visível é EatWise nos três apps; `tools/lint/brand.ts` passa; um slug reservado novo dá `422 slug_reserved`.
- **034b:**
  - com a aba escondida, nenhuma consulta sai;
  - ao voltar, uma consulta sai na hora e o intervalo recomeça;
  - os testes do `store-core` cobrem os dois casos.
- **034c:**
  - a T15b passa, com os critérios dela;
  - os grupos de log do Lambda da API e do worker têm retenção de 14 dias em stage e de 30 em prod;
  - um erro forçado em stage chega por e-mail.
- **034d:**
  - a T16 passa, com os critérios dela;
  - um ensaio de restauração em stage foi feito e anotado no runbook.

### Alarmes da 034c

Todos vão para um tópico SNS com assinatura por e-mail. O e-mail é um parâmetro do deploy, nunca escrito no repositório.

- `Errors` do Lambda da API e do worker acima de 0 em 5 min.
- Metric filter no log `erro não tratado`.
- Metric filter no log do evento `dead` do outbox.
- 5xx do API Gateway.

## Fora do escopo

- **Cache do CloudFront no `/api`.** A spec 000 usa `CachingDisabled`, e o ganho para uma pizzaria é pequeno. As rotas públicas já mandam `max-age=10` para o navegador.
- **Nominatim no checkout.** Fica com a 032b, que troca a área pelo ponto pela seleção de cidade e bairro.
- **Página comercial em `eatwise.com.br`.** Vira tarefa própria. Até lá, a raiz pode redirecionar para o painel.
- **Domínio próprio do restaurante** (ex.: `pizzariax.com.br`). O `tenant_domains` já prevê isso, mas fica para depois do piloto.

## O que o usuário faz por fora

- Registrar `eatwise.com.br` e `admineatwise.com.br` no Registro.br e conferir o nome no INPI (decisão 54). O registro foi feito em 14/12/2026.
- Executar o runbook [`bootstrap-aws-neon.md`](../runbooks/bootstrap-aws-neon.md) antes da 034c: conta AWS única, Neon, GitHub Pro ou Team e Serverless. As zonas do Route 53 e a troca dos servidores no Registro.br estão na seção "DNS: Route 53 e Registro.br" do runbook.
