# `admin/kit-entrega` — Tema da Aparência, kit de componentes e Entrega piloto

> Spec [009b](../009b-admin-visual.md): seções Tema, Kit de componentes e Entrega; critérios 1 a 6; decisão 145 · Depende de: — · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-kit-entrega` · Commit: `feat(admin): tema da aparência, kit visual e entrega (admin/kit-entrega)`
> Escrita contra a `main` em `4420309`.

## Objetivo

1. O admin aplica a cor principal e a fonte de título da Aparência, com os tokens da spec.
2. Fundo tingido, cartões e botões do estilo v3 valem para o admin todo (pelo CSS global e pelos componentes da 009).
3. Kit `Ff*` em `apps/admin/src/components/ui/`.
4. Menu lateral no estilo v3.
5. A tela Entrega refeita com o kit, com um Salvar só.

Toda regra fica em `.ts` testável. Os `.vue` só ligam campos e botões. Referência visual: a maquete (link na spec), páginas "Design system (v3)" e "v2" (`EntregaV2`, `EntregaMobile`). Use a maquete como desenho, não copie o HTML dela.

## Arquivos

```
apps/admin/src/theme/admin-theme.ts                 novo: adminThemeVars(tokens) e mix, função pura
apps/admin/src/stores/theme.ts                      novo: carrega a aparência, aplica no :root e no Quasar (setCssVar('primary'))
apps/admin/src/css/fonts.css                        + @font-face das 7 fontes da Aparência (copiar de apps/loja/src/css/fonts.css)
apps/admin/package.json                             + @fontsource-variable/* que faltam, mesmas versões da loja
package-lock.json                                   atualizado sem rede (npm install --offline ou edição mínima)
apps/admin/src/css/app.css                          tokens novos (neutros, estados, forma), fundo var(--ff-bg), h1–h3 em var(--ff-font-display)
apps/admin/quasar.config.ts                         brand.primary vira o hex do DEFAULT_THEME (o store troca em tempo de execução)
apps/admin/src/components/ui/Ff*.vue                novos: FfCard, FfButton, FfField, FfOptionCards, FfSwitchRow, FfSaveBar, FfTag, FfNotice
apps/admin/src/components/PageShell.vue             padding e largura de acordo com a spec
apps/admin/src/components/PageHeader.vue            título 32 px em var(--ff-font-display)
apps/admin/src/components/EmptyState.vue            ícone no quadrado suave, estilo do design system
apps/admin/src/layouts/MainLayout.vue               menu v3: logo da Aparência (ou inicial) + nome no topo, item ativo suave, canto de 28 px; chama o store do tema
apps/admin/src/modules/appearance/...               ao salvar o tema, aplica o novo (theme store)
apps/admin/src/modules/units/delivery-form.ts       novo: o que mudou (configurações e bairros), plano do Salvar, descartar
apps/admin/src/modules/units/tabs/DeliveryTab.vue   reescrita com o kit
apps/admin/src/modules/units/components/UnitOperationPanel.vue  avisos com FfNotice
apps/admin/src/__tests__/admin-theme.test.ts        novo
apps/admin/src/__tests__/theme-store.test.ts        novo
apps/admin/src/__tests__/delivery-form.test.ts      novo
```

Se a estrutura de pastas acima bater num limite do `depcruise`, ajuste o lugar e diga no relatório. Não crie regra nova no depcruise.

## Passos

### 1. Tema

- `adminThemeVars({ primaryColor, font })` devolve as sete variáveis da tabela "Tema" da spec. Use o mesmo `mix` do `packages/store-core/src/theme/color.ts` (copie a função; o admin não depende do `store-core`). Exemplo para Vinho (`#8D303B`): hover `#71262F`, pressionada `#551D23`, suave forte `#EFE2E4`, suave `#F6EEEF`, fundo `#FAF7F7`. Id fora da lista: lança erro (como o `deriveTheme`).
- `useThemeStore`: `load()` chama `api.getAppearance()`; com sucesso aplica `theme`, com qualquer falha (403 incluído) aplica o `DEFAULT_THEME`, sem mostrar erro. `apply(tokens)` grava as variáveis no `document.documentElement.style` e chama `setCssVar('primary', hex)` do Quasar. Guarde também `logoUrl` para o menu.
- O `MainLayout` chama `load()` ao montar. A página de Aparência chama `apply` depois de salvar o tema com sucesso.

### 2. CSS global e componentes da 009

- `app.css`: troque os tokens da 009 pelos da spec (neutros, estados, forma). Mantenha os nomes `--ff-*` que já existem quando o papel é o mesmo, para não quebrar as telas que ainda não foram refeitas.
- `.q-btn` em pílula, 48 px (o `dense` fica com 44 px se couber; não quebre botões redondos de ícone).
- Campos do Quasar `outlined` com raio 14 px.
- As outras telas vão parecer meio a meio até as próximas tarefas. Tudo bem, desde que nada fique ilegível ou quebrado: confira nas capturas.

### 3. Kit

Props e comportamento na seção "Kit de componentes" da spec. Regras:
- Nenhuma cor fixa do tema: use as variáveis. Cores de estado também em variáveis (`--ff-success`, etc.).
- `FfButton` usa `q-btn` por baixo (foco, teclado, `loading`). `variant="danger"` não pede confirmação: quem usa decide.
- `FfField` repassa `v-model`, `prefix`, `suffix`, `inputmode`, `disable` para o `q-input`; `label` vira o rótulo em cima (não o rótulo flutuante do Quasar); o rótulo fica ligado ao campo para leitor de tela.
- `FfOptionCards`: `role="radiogroup"`, cada opção `role="radio"` com `aria-checked`, setas do teclado mudam a escolha.
- `FfSaveBar`: `position: sticky; bottom: 0` dentro do `PageShell`; props `dirty`, `saving`; eventos `save`, `discard`. Some quando `dirty` é falso e não está salvando. (Desde a 019, a barra não some: sem mudança mostra "Tudo salvo" e os botões desabilitados; decisão 194.)

### 4. Menu lateral

Como a maquete v3 e a seção "Menu lateral" do design system: logo da Aparência (sem logo, a inicial do nome no quadrado suave) e o nome no topo, itens com ícone e raio de 14 px, ativo no fundo suave com texto na cor principal. Mantenha a estrutura de grupos e permissões da 009 (`menu.ts` não muda). O card "Loja aberta / Pausar" e o perfil no rodapé **não** entram aqui (são da `admin/inicio-v3`); o "Sair" continua no rodapé.

### 5. Entrega

Seção "Entrega (piloto)" da spec. Detalhes:
- `delivery-form.ts`: `dirtyNeighborhoods(saved, edited)` (ids dos bairros que mudaram), `isDirty(...)` (configurações ou algum bairro), e o que precisar para o Descartar. O Salvar valida tudo antes (as mesmas validações de hoje: `settingsFormError`, `neighborhoodError`), grava as configurações se mudaram e depois cada bairro alterado, em ordem; no primeiro erro, para e mostra qual. Conflito de versão segue o que o `useUnitOperation` já faz.
- Os textos de cada cartão: os da maquete `EntregaV2`. O modo "Sem entrega" passa a se chamar "Não entrego".
- Celular (< 600 px, use o `$q.screen` ou media query): bairros como linhas de toque, edição num `q-dialog` com nome, taxa e chave; o diálogo só muda o formulário em memória, quem grava é a barra.
- Confirmação ao sair com mudança: `onBeforeRouteLeave` com um `q-dialog` ("Sair sem salvar?").
- Quem não tem `units.update` vê tudo desativado e sem a barra.

## Testes

- `admin-theme.test.ts`: as nove cores dão um `--ff-primary` igual ao `PRIMARY_COLORS`; os valores do exemplo Vinho; a fonte vira `'Fraunces Variable', 'DM Sans Variable', sans-serif`; id inválido lança.
- `theme-store.test.ts`: `load` com sucesso aplica o tema da API; com 403 e com erro de rede aplica o `DEFAULT_THEME`; `apply` grava as variáveis no `documentElement`.
- `delivery-form.test.ts`: nada mudou → não sujo; mudar taxa de um bairro → sujo e só esse id; mudar e voltar ao valor gravado → não sujo; plano do Salvar com configurações e dois bairros na ordem certa; parar no primeiro erro.
- Componentes do kit: um teste de montagem do `FfOptionCards` (seta muda a escolha, `aria-checked`) e do `FfSaveBar` (sem mudança fica desabilitada, emite `save`).

## Testes que mudam

- `apps/admin/src/__tests__/appearance.test.ts`: só se precisar do mock do store do tema. Nenhuma asserção muda.
- Testes que procuram o texto "Sem entrega" ou o rótulo "Taxa de entrega (R$)": não há nenhum hoje (`grep` feito); se aparecer, pare e relate.
- Qualquer outro teste que precise mudar de **asserção**: pare e relate.

## Capturas (obrigatório)

Tela só fica pronta depois de vista. Com o Postgres do devcontainer:

1. Confira se as portas 3000 e 9000 estão livres (`ss -ltn`). Se estiverem ocupadas, **não mate o processo**: pule as capturas e diga no relatório.
2. Suba a API e o admin a partir do worktree (`npm run dev` na raiz, ou API e admin separados) e faça login com `dono@forno-alto.test` (a senha está em `e2e/tests/smoke.spec.ts`).
3. Com um script Playwright no scratchpad (não no repositório), capture a 1440 px e a 390 px: Entrega (modo por bairro, com uma mudança para a barra aparecer), Início, Cardápio e Aparência. Troque a Aparência para Vinho + Fraunces e capture a Entrega de novo; depois volte o tema ao que era.
4. Olhe as imagens. Corrija o que estiver quebrado, cortado ou ilegível. Pare os servidores que você subiu.
5. Liste no relatório o caminho absoluto de cada captura.

## Antes do commit

- `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` na raiz.
- `git status --short --ignored`: nada que o teste precise pode ficar fora do commit.
- Não faça push.

## Critérios desta tarefa

Os critérios 1 a 6 da spec, para a Entrega e o tema. As outras telas só precisam continuar funcionando e legíveis.
