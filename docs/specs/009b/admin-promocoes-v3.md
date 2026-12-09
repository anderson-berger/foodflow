# `admin/promocoes-v3` — Cupons com o kit

> Spec [009b](../009b-admin-visual.md): seções Como funciona, Tema e Kit; critérios 3, 5 e 6; decisão 145 · Depende de: `admin/pizzas-v3` (usa `FfListRow`) · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-promocoes-v3` · Commit: `feat(admin): cupons com o kit v3 (admin/promocoes-v3)`
> Escrita contra a `main` em `25b499c`; rode depois do merge da `admin/pizzas-v3`.

## Objetivo

A tela de cupons (lista, diálogo de criar e editar, confirmação de arquivar) com o kit. No celular, a tabela vira lista de toque. Nenhuma regra de cupom muda.

Referência visual: a maquete (link na spec), quadro `Cupons` (página "v1"; o desenho do vazio vale, o estilo é o da página "Design system (v3)"). Use a maquete como desenho, não copie o HTML dela.

**Fora desta tarefa**: as "Ideias para começar" (modelos de cupom) do quadro `Cupons`. É função nova, não visual; se quiser, vira tarefa própria.

## Arquivos

```
apps/admin/src/modules/coupons/pages/CouponsPage.vue        lista com o kit; tabela no desktop, lista no celular
apps/admin/src/modules/coupons/components/CouponDialog.vue  diálogo com o kit
apps/admin/src/modules/coupons/coupon-text.ts               + o que precisar para a linha do celular (função pura)
apps/admin/src/__tests__/coupon-text.test.ts                + os textos novos
```

## Passos

### 1. Lista

- `PageHeader` "Cupons" com a descrição "Descontos que o cliente aplica no checkout com um código." e "Novo cupom" (`FfButton` `primary`) nas ações, só quando há cupons (como hoje).
- Vazio: o `EmptyState` com o título "Crie o seu primeiro cupom", o texto do quadro `Cupons` e o botão "Criar cupom".
- **Desktop** (`gt.sm`): a tabela de hoje dentro de um `FfCard` `flush`, com o estilo do kit (cabeçalho em rótulo 13 px/600, linhas com divisória, sem borda externa). Continua `table` com `row`: o `e2e/tests/cupons.spec.ts` procura `getByRole('row')` com o código e o texto "Divulgado".
- Situação em `FfTag` (`success` para ativo; `neutral` para os outros); "Divulgado" em `FfTag` `primary`.
- Ações da linha: "Editar" (`text`), "Pausar" ou "Retomar" (`text`) e "Arquivar" (`text`, na cor de erro), com os `aria-label` de hoje.
- **Celular**: cada cupom é um `FfListRow` (ícone de etiqueta no lugar da foto): código, o resumo do desconto (o texto que a tabela já mostra) e os selos; as ações num menu de três pontos (`FfButton` só ícone, `aria-label` "Ações do cupom CÓDIGO") com Editar, Pausar ou Retomar, e Arquivar.

### 2. Diálogo

`CouponDialog` com o kit: título h2, campos `FfField` (os rótulos de hoje: "Código", "Percentual", "Valor do desconto (R$)", "Pedido mínimo (R$)", "Início", "Fim", "Limite total de usos", "Limite por telefone"), o tipo de desconto com `FfOptionCards` se hoje for escolha entre duas opções, e as chaves "Só no primeiro pedido" e "Divulgar na loja" com `FfSwitchRow`. Botões "Fechar" (`secondary`) e "Salvar" (`primary`). No celular, ocupa a tela (`maximized` abaixo de 600 px).

O e2e usa `getByLabel('Código')`, `getByLabel('Percentual', { exact: true })`, `getByLabel('Divulgar na loja')` e o botão "Salvar": o `FfSwitchRow` já dá o título como `aria-label` da chave. Confira no e2e que o `getByLabel('Divulgar na loja')` acha a chave; se não achar, pare e relate.

### 3. Arquivar

A confirmação "Arquivar cupom" com o kit: "Voltar" (`secondary`) e "Arquivar" (`danger`).

## Testes

- `coupon-text.test.ts`: os textos novos da linha do celular, se houver.

## Testes que mudam

- `coupons.test.ts`, `coupon-form.test.ts`, `coupon-text.test.ts` (os casos que já existem): nenhuma asserção muda.
- `e2e/tests/cupons.spec.ts` passa por esta tela e **não muda**.
- Qualquer teste que precise mudar de **asserção**: pare e relate.

## Capturas (obrigatório)

Como na `admin/kit-entrega` (portas livres; ocupadas, **não mate o processo**, pule e diga; login `dono@forno-alto.test`; script Playwright no scratchpad). A 1440 px e a 390 px:

1. Cupons vazio (se o seed tiver cupom, capture numa empresa sem cupom, ou diga).
2. Cupons com dois ou três cupons, um divulgado e um pausado.
3. O diálogo de novo cupom.
4. A confirmação de arquivar.
5. A 390 px, o menu de ações de um cupom aberto.

Desfaça o que mudou no banco. Olhe as imagens, corrija o que estiver quebrado e liste os caminhos absolutos no relatório. Pare os servidores que você subiu.

## Antes do commit

- `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` na raiz.
- `npm run e2e` (Postgres do devcontainer): o `cupons` passa por esta tela.
- `git status --short --ignored`: nada que o teste precise pode ficar fora do commit.
- Não faça push.

## Critérios desta tarefa

Critérios 3, 5 e 6 da spec, para Cupons. A lista cabe a 390 px sem rolagem lateral.
