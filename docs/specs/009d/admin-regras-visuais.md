# `admin/regras-visuais`: verde só na ação, cartões com borda e uma largura só

> Spec [009d](../009d-admin-moldura.md) · decisão 189 · depende de `admin/menu-e-cabecalho` (PR #196, na `main`)
> Branch: `feat/admin-regras-visuais` · Modelo: Sonnet · Revisão Opus: sim
> Commit: `feat(admin): regras visuais do conteúdo (admin/regras-visuais)`

Maquete: <https://claude.ai/artifact/Rcff8mLsy8XbmLRV5zr8vV>, página **"Conteúdo (tarefa 2)"**. Cada proposta está ao lado da captura de hoje. Ela é a referência de medidas e cores.

## Objetivo

A moldura nova (tarefa 1) deixou o conteúdo das telas com cara antiga. Esta tarefa troca as regras visuais do conteúdo, sem mudar o que as telas fazem:

1. **Verde só onde importa:** na ação principal (botão cheio), no item ativo do menu, na opção escolhida, na chave ligada e no passo concluído. Ícones de ação e botões de texto ficam em cinza.
2. **Cartão com borda:** 1 px `--ff-border`, raio de 16 px, sem sombra.
3. **Uma largura só:** toda tela ocupa a coluna inteira. Sai o `narrow` (800 px).
4. **Dois jeitos de montar a tela:**
   - tela de **configuração** (Dados, Horários, Entrega, Pagamento, Aparência): cada seção tem o título e a frase numa coluna de 280 px à esquerda e o cartão à direita;
   - tela de **lista** (Início, Pedidos, Promoções, Produtos, Disponibilidade hoje, Configuração): cartões na largura toda, com o título dentro.
5. **Título da tela com 28 px** (24 px no celular).
6. **Produtos no celular:** cada linha tem a foto, o nome, uma linha de detalhe, a chave e um "⋯".

## Arquivos

| Arquivo | O que muda |
|---|---|
| `apps/admin/src/css/app.css` | Tokens: `--ff-radius-card: 16px`; sai `--ff-shadow-card`; entram `--ff-neutral-soft: #f1f1f4`, `--ff-neutral-soft-strong: #e8e8ee` e `--ff-star: #f5a524` |
| `apps/admin/src/components/PageShell.vue` | Sai a prop `narrow`; entra o contêiner `ff-page` |
| `apps/admin/src/components/PageHeader.vue` | Título 28 px (24 px abaixo de 600 px), frase 14 px, `margin-bottom: 24px` |
| `apps/admin/src/components/ui/FfCard.vue` | Borda no lugar da sombra; padding 24 px; título 18 px; prop nova `aside` |
| `apps/admin/src/components/ui/FfButton.vue` | `text` e `tonal` neutros; `text` só ícone em `--ff-text-3`; prop nova `iconRight` |
| `apps/admin/src/components/ui/FfListRow.vue` | Foto vazia neutra |
| `apps/admin/src/components/EmptyState.vue` | Borda; ícone neutro |
| `apps/admin/src/modules/home/pages/HomePage.vue` | Sai `narrow`; os passos viram linhas de um cartão; `.hero` e `.shortcut` com borda; ícones neutros; "Revisar" com seta |
| `apps/admin/src/modules/appearance/pages/AppearancePage.vue` | Sai `narrow`; Logo, Capa e Tema em `FfCard aside` |
| `apps/admin/src/images/ImageSlot.vue` | Prop nova `bare`: sem o próprio `h2` |
| `apps/admin/src/modules/units/components/StoreScreen.vue` | Sai `narrow` |
| `UnitDataForm.vue`, `tabs/ShiftsTab.vue`, `tabs/DeliveryTab.vue`, `tabs/PaymentTab.vue` (em `modules/units`) | `aside` em todo `FfCard`; "Adicionar bairro" vira `secondary` |
| `apps/admin/src/modules/menu/pages/ProductsPage.vue` | Estrela âmbar; foto vazia neutra; no celular, a lista nova |
| `apps/admin/src/modules/orders/components/OrderCard.vue` | Borda no lugar da sombra |
| `apps/admin/src/modules/menu/components/ProductStorePreview.vue` | Nada: a prévia imita o cartão da loja e continua com sombra. Como o token sai, troque o `var(--ff-shadow-card)` dela pelo valor literal de hoje |
| `apps/admin/src/__tests__/ff-kit.test.ts` | Casos novos (critérios 1 a 3) |

## Tokens (`app.css`)

```css
--ff-radius-card: 16px;
--ff-neutral-soft: #f1f1f4; /* hover e fundo neutro */
--ff-neutral-soft-strong: #e8e8ee; /* hover do fundo neutro */
--ff-star: #f5a524; /* estrela de destaque */
```

Sai `--ff-shadow-card`. Antes de tirar, `grep -rn "ff-shadow-card" apps/admin/src`: cada uso dentro da página vira `border: 1px solid var(--ff-border)`. O que flutua (diálogos, `FfSaveBar`, menus) nunca usou esse token e continua com sombra. O `#f1f1f4` que o `MainLayout.vue` e o `StoreStatusPill.vue` escrevem à mão passa a ser `var(--ff-neutral-soft)`.

## `PageShell.vue`

```vue
<script setup lang="ts">
// A coluna de toda tela do admin: a largura toda que sobra do menu (decisões 161 e 189).
</script>

<template>
  <q-page class="page-shell">
    <div class="page-shell__content">
      <slot />
    </div>
  </q-page>
</template>

<style scoped>
.page-shell {
  padding: 28px var(--ff-col-pad) 40px;
}

/* O FfCard `aside` muda de forma pela largura da coluna, não da janela. */
.page-shell__content {
  container: ff-page / inline-size;
}
</style>
```

Tire o `narrow` de `HomePage.vue`, `AppearancePage.vue` e `StoreScreen.vue`. O formulário de produto continua com as duas colunas dele (decisão 185).

## `FfCard.vue`

- `.ff-card`: `border: 1px solid var(--ff-border)`, `border-radius: var(--ff-radius-card)`, sem `box-shadow`, `padding: 24px` (16 px abaixo de 600 px), `margin-bottom: 20px`. `flush` continua sem padding lateral, com o cabeçalho em 24 px (16 px no celular).
- Título: 18 px, 700. Frase: 13.5 px, `line-height: 1.45`, `--ff-text-3`.
- Prop nova `aside?: boolean`. Com ela, o `FfCard` renderiza:

```html
<section class="ff-card-aside">
  <header class="ff-card-aside__text">
    <h2>título</h2>
    <p>frase</p>
    <div>slot actions</div>
  </header>
  <div class="ff-card">slot default</div>
</section>
```

- Com o contêiner `ff-page` de 880 px ou mais (`@container ff-page (min-width: 880px)`): `display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 32px`. Título 17 px. Entre duas seções seguidas (`.ff-card-aside + .ff-card-aside`): `border-top: 1px solid var(--ff-border)`, `padding-top: 28px`, `margin-top: 28px`.
- Abaixo disso: uma coluna, o texto em cima do cartão, `gap: 12px`, e 24 px entre as seções, sem linha.
- O `<section>` de fora tem o `h2`. O e2e da Aparência procura a `section` que tem o heading "Logo" e, dentro dela, o `input[type=file]`: esse caminho tem de continuar valendo.

## `FfButton.vue`

| Variante | Hoje | Agora |
|---|---|---|
| `primary` | verde cheio | igual |
| `secondary` | branca com contorno | igual |
| `tonal` | fundo verde-claro, texto verde | fundo `--ff-neutral-soft`, texto `--ff-text`; hover `--ff-neutral-soft-strong` |
| `text` com rótulo | texto verde | texto `--ff-text-secondary`; hover fundo `--ff-neutral-soft` e texto `--ff-text` |
| `text` só ícone | ícone verde | ícone `--ff-text-3`; hover fundo `--ff-neutral-soft` e ícone `--ff-text` |
| `danger` | — | igual |

- Desabilitado: o Quasar já baixa a opacidade; não mude.
- Prop nova `iconRight?: string`, repassada ao `icon-right` do `q-btn`. Use em "Revisar" (`chevron_right`) no Início.
- Nenhum outro arquivo precisa trocar de variante para ficar cinza: a troca é no `FfButton`. Os únicos usos de `tonal` são "Adicionar bairro" (vira `secondary`) e o `OrderDetailDialog.vue:143` (fica `tonal`, agora neutro).

## Estrela de destaque (`ProductsPage.vue`)

O botão da estrela continua `variant="text"` só ícone. Com destaque, o ícone é `star` na cor `var(--ff-star)` (classe `products-star--on`, que vence o cinza também no hover). Sem destaque, `star_border` no cinza padrão. Os `aria-label` não mudam.

## Cores neutras no resto

- `ProductsPage.vue` `.products-thumb--empty` e `FfListRow.vue` `.ff-row__photo--empty`: fundo `--ff-neutral-soft`, ícone `--ff-text-3`.
- `EmptyState.vue`: borda no lugar da sombra; o ícone em `--ff-text-3` sobre `--ff-neutral-soft`.
- `HomePage.vue`: `.hero__media--empty` e `.shortcut__icon` com as mesmas cores neutras.
- O link "Novo produto" da categoria vazia (`ProductsPage.vue`, `.products-card__empty a`): `--ff-text-secondary`, 600, sem sublinhado; sublinhado no hover.

## Início (`HomePage.vue`)

O roteiro "Deixe a loja pronta" segue a maquete:

- um `FfCard flush`; no topo, o título e, à direita, "4 de 6 passos" (13.5 px, 600, `--ff-text-secondary`); embaixo, a barra de progresso (6 px);
- cada passo é uma linha do cartão, separada por `border-top: 1px solid var(--ff-divider)`, com padding `14px 24px`. Sai a caixa com contorno de cada passo (sem cartão dentro de cartão);
- o passo atual tem fundo `--ff-primary-soft`, sem contorno, e o botão `primary`;
- o número fica num círculo de 28 px com contorno de 1.5 px `--ff-border`; o concluído é o círculo verde cheio com o `check` branco;
- "Revisar" é `text` com `icon-right="chevron_right"`; "Configurar" continua `secondary`.

Os `data-step`, `data-state` e os `aria-label` continuam. A vista depois do roteiro (`.hero`, `.shortcuts`) só troca a sombra pela borda e os ícones pelas cores neutras.

## Telas de configuração

- `UnitDataForm.vue`, `ShiftsTab.vue`, `DeliveryTab.vue`, `PaymentTab.vue`: `aside` em todo `FfCard`. Nada mais muda nelas, além do "Adicionar bairro".
- `AppearancePage.vue`:
  - o Logo e a Capa vão para dentro de um `FfCard aside` cada, com `title="Logo"`, `description="Aparece no topo da loja, ao lado do nome."` e `title="Capa"`, `description="A foto larga no alto da loja."`;
  - o `ImageSlot` recebe `bare` e não mostra o próprio `h2`;
  - sai a classe `.appearance__card`;
  - o Tema vira `FfCard aside`.
- `ImageSlot.vue`: `bare?: boolean`; com ela, sem o `h2`. O resto igual.

## Produtos no celular (`ProductsPage.vue`)

Abaixo de 600 px (`$q.screen.lt.sm`), cada categoria mostra uma lista no lugar da `FfTable`. A linha tem, numa fileira só, com `min-height: 64px` e padding `8px 8px 8px 16px`:

1. a foto (40 px, raio 10 px; sem foto, a inicial do nome em `--ff-text-3` sobre `--ff-neutral-soft`);
2. o nome (15 px, 600, uma linha com reticências; `--ff-text-3` se inativo) e, embaixo, o preço (13 px, `--ff-text-3`, reticências) com a estrela âmbar de 14 px quando tem destaque (`role="img"`, `aria-label="Em destaque"`);
3. a chave "ativo", com o mesmo `aria-label` de hoje;
4. o "⋯": `FfButton` `text` só ícone `more_horiz`, 44 px, `aria-label="Mais ações de <nome>"`. Ele abre um `q-menu` com "Editar" e "Destacar" (ou "Tirar o destaque"), itens de 44 px, desabilitados como os botões de hoje.

Tocar na linha (fora da chave e do "⋯") abre o produto, como hoje. A partir de 600 px, a `FfTable` fica como está. Saem as regras de celular da `.products-table` que deixam de valer.

## Critérios de aceite

1. `ff-kit.test.ts`: o `FfCard` com `aside` põe o `h2` e a frase fora do `.ff-card`, dentro da mesma `section`; sem `aside`, fica como hoje.
2. `ff-kit.test.ts`: o `FfButton` com `iconRight` renderiza o ícone depois do rótulo.
3. `ff-kit.test.ts`: o `ImageSlot` com `bare` não tem `h2`; sem `bare`, tem.
4. `grep -rn "narrow\|ff-shadow-card" apps/admin/src` vazio.
5. `grep -rn "#f1f1f4" apps/admin/src` só acha o `app.css`.
6. Nenhum `color: var(--ff-primary)` sobra em ícone de ação. Confira o `grep -rn "ff-primary" apps/admin/src` e justifique na entrega cada uso que ficou (ação principal, item ativo, opção escolhida, chave, foco, passo concluído).
7. Capturas, olhadas, a 1440 × 900 e a 390 × 844, das 11 telas do menu, mais o formulário de produto e o menu do "⋯" aberto a 390. Confira em cada uma:
   - nenhum cartão com sombra; borda e raio iguais em todos;
   - as telas de configuração com o título à esquerda a 1440 e em cima a 390;
   - nenhuma tela parando em 800 px a 1440;
   - nenhum ícone de ação verde (lápis, setas, chave inglesa, lixeira);
   - a estrela âmbar só no produto em destaque;
   - Produtos a 390: nada passa por baixo da chave, e o nome longo ("Chocolate com morango") corta com reticências.
8. A verificação da raiz passa, e o `npm run e2e` também (com o dev parado).

## Testes que mudam

Nenhum, até onde a condutora viu: nenhum teste olha a classe de cor, o `narrow`, a sombra ou a estrutura da linha de produto. Os e2e usam `getByRole('button', { name: 'Editar Margherita' })` e `'Editar Pudim'` no desktop (1280 px), onde a tabela continua.

Antes de fechar, `grep` nos `apps/admin/src/__tests__` e nos `e2e/tests` por `narrow`, `ff-card`, `ff-btn--`, `section`, `Adicionar bairro`, `Revisar`, `Configurar`, `Destacar`, `destaque`, `Editar ` e `heading`. Qualquer teste que precise mudar de asserção: pare e relate.

## Fora do escopo

- A tela "Iniciar turno" de Pedidos (tarefa 3).
- Os diálogos: só herdam o raio de 16 px pelo token.
- Mudar o texto, a ordem ou o comportamento de qualquer campo.
- O `apps/platform` (decisão 156).

## Documentação

- `docs/ROADMAP.md`: nada (a condutora atualiza).
- `docs/domains/`: nada; nenhum domínio descreve o visual do admin.
