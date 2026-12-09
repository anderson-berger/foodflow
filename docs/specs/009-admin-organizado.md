# 009 — Admin organizado

Status: concluída (PR #133), numa branch só (`feat/admin-organizado`), por escolha do usuário em 09/12/2026 (decisão 144). Maquete aprovada: https://claude.ai/artifact/Cftedvt2aKqrzTXMXL7zRb

## Como funciona

O dono entra e cai no **Início**. Enquanto a loja não está pronta, o Início mostra um roteiro de passos: o que já foi feito, o que falta, e cada passo leva à tela certa. Com tudo pronto, o Início vira a tela de operação: se a loja está aberta ou pausada, o botão de pausar e os pedidos esperando aceite. O menu tem cinco grupos: Início, Pedidos, Cardápio, Promoções e Loja. Horários, entrega, pagamento e dados saem de dentro de Unidades e vão para Loja. Todas as telas seguem o mesmo padrão: título, uma frase do que a tela faz, largura limitada e estado vazio que explica o próximo passo. O admin ganha um visual próprio e sóbrio.

## Fora do escopo

- Nenhuma mudança na API, no banco ou nos contratos. O Início monta o roteiro com as chamadas que já existem.
- Nenhum passo "Abrir a loja": hoje a loja abre pelos horários, e a ativação do restaurante é do admin da plataforma.
- Números de vendas no Início (ficam para a spec de relatórios).
- A loja (`apps/loja`) não muda.

## Visual (tokens)

| Token | Valor | Uso |
|---|---|---|
| Fundo | `#F6F6F3` | Página |
| Superfície | `#FFFFFF`, borda `#E4E4DF`, raio 12 px | Cartões, listas |
| Texto | `#1A1A18`; secundário `#5E5E58` | |
| Destaque (`primary`) | `#2742C9`; fundo suave `#EEF1FD` | Botão principal, item ativo do menu, links |
| Atenção | texto `#A3360A`, borda `#C2410C`; fundo `#FFF4E0` com texto `#7A4800` | Pausar, esgotado, esperando aceite |
| Sucesso (`positive`) | `#1E7A46`; fundo `#E6F4EA` | Concluído, aberta, à venda |
| Fonte | DM Sans (`@fontsource-variable/dm-sans`, já instalada para a loja) | Todo o admin |

- Botões sem caixa alta (`textTransform: none` / `no-caps` global), raio 8 px, altura mínima 40 px.
- Título da página 28 px, peso 700. Frase da página 15 px, cor secundária.
- Conteúdo com largura máxima de 1040 px (formulários: 760 px), centralizado, padding 32 px 40 px (menos no celular).
- Barra superior azul sai. No desktop, o menu lateral é branco e fixo; no celular, uma barra branca com o botão do menu.

## Fases

Uma executora por fase, em ordem, no mesmo worktree. Cada fase termina com a verificação completa e um commit.

### Fase A — tema, componentes de página e navegação

1. Tema: cores de marca do Quasar no `quasar.config.ts`, botões sem caixa alta, DM Sans em `src/css/` (mesmo jeito do `apps/loja/src/css/fonts.css`; adicionar a dependência no `apps/admin/package.json` com a mesma versão da loja e atualizar o `package-lock.json` sem rede: `npm install --offline` ou edição mínima).
2. Componentes em `apps/admin/src/components/` (pasta nova, compartilhada):
   - `PageShell`: largura máxima (prop `narrow` para 760 px) e padding.
   - `PageHeader`: props `title`, `description`, `eyebrow` opcional; slot `actions` à direita.
   - `EmptyState`: ícone, título, texto e slot de ação.
3. `MainLayout`: menu novo, na ordem Início · Pedidos · Cardápio · Promoções · Loja. Loja é um grupo com Dados, Horários, Entrega, Pagamento, Aparência e Unidades, aberto quando a rota começa com `/loja`. Cada item respeita as permissões de hoje. Nome do restaurante no topo do menu, "Sair" no rodapé do menu. No Pedidos, um contador de pedidos esperando aceite é bem-vindo, mas só se der para reaproveitar o que o módulo `orders` já busca sem nova chamada periódica; senão, fica de fora.
4. Rotas:
   - `/inicio` vira a rota inicial e o destino de todos os redirecionamentos que hoje vão para `/unidades` (guard, `''`, rota curinga). Sem `meta.permission`, como a `/unidades` hoje. Nesta fase, a página pode ser um esqueleto com `PageHeader`.
   - **Cardápio** (`/cardapio`): uma página com abas por rota (Pizzas · Produtos · Disponibilidade hoje) que mostra as páginas atuais como filhas. `/cardapio` redireciona para `/cardapio/pizzas`. As URLs de hoje continuam valendo.
   - **Promoções**: o item do menu leva a `/cupons` (a rota continua).
   - **Loja**: `/loja/aparencia` (a `/aparencia` redireciona), `/loja/unidades`, `/loja/unidades/nova`, `/loja/unidades/:id` (as `/unidades*` redirecionam). As outras telas de Loja vêm na fase B.
5. Testes: `guards.test.ts` passa a esperar `/inicio`. Teste novo do menu: grupos, ordem e itens escondidos sem permissão.

### Fase B — telas de Loja

1. Unidade ativa: uma store (`stores/active-unit.ts`) com a unidade em uso nas telas de Loja, guardada no `localStorage` por tenant. Com uma unidade, ela é escolhida sozinha e o seletor não aparece. Com mais de uma, um seletor no `PageHeader` das telas de Loja.
2. Telas novas, cada uma com `PageHeader` (eyebrow "Loja") e `PageShell narrow`:
   - `/loja/dados`: nome, telefone e endereço (o painel "dados" do `UnitFormPage`, extraído para um componente) e, se hoje estiverem nos settings, pedido mínimo e tempo estimado.
   - `/loja/horarios`, `/loja/entrega`, `/loja/pagamento`: reaproveitam `ShiftsTab`, `DeliveryTab` e `PaymentTab` com o `useUnitOperation` da unidade ativa.
3. `UnitFormPage` fica só com os dados da unidade (criar e editar). Abrir `/unidades/:id?aba=horarios` (ou entrega, pagamento) leva à tela de Loja correspondente com essa unidade ativa.
4. Frases das telas (curtas, como na maquete). Horários: "Quando a loja recebe pedidos. Fora desses horários, a loja aparece fechada para o cliente."
5. Testes: store da unidade ativa (uma unidade, várias, unidade guardada que sumiu); redirecionamento do `?aba=`.

### Fase C — Início e padrão nas telas

1. Roteiro do Início, numa função pura (`modules/home/setup-steps.ts`, com teste) que recebe o que as APIs devolvem e diz o estado de cada passo:

   | Passo | Pronto quando | Leva a |
   |---|---|---|
   | Dados da loja | unidade com telefone e endereço | `/loja/dados` |
   | Horários | pelo menos um turno | `/loja/horarios` |
   | Entrega | `deliveryMode !== 'off'` ou retirada ligada | `/loja/entrega` |
   | Pagamento | alguma forma ligada; com Pix ligado, `pix` preenchido | `/loja/pagamento` |
   | Cardápio | pelo menos um sabor de pizza ou produto ativo | `/cardapio/pizzas` |
   | Aparência | logo e capa enviados | `/loja/aparencia` |

   O primeiro passo pendente fica em destaque, com o botão principal. Os prontos mostram "Revisar". Barra "N de 6 passos concluídos".
2. Com todos prontos, o Início mostra a operação: estado da unidade ativa (`unitStatusText`), pausar e retomar (mesma regra e permissão `units.toggle_open` da lista de Unidades), os pedidos esperando aceite com o atalho para o painel (se `orders.read`). Um link "Ver o roteiro" continua acessível.
3. Quem não pode configurar (sem `units.update` e sem `catalog.manage`) vê sempre a operação, nunca o roteiro.
4. Aplicar `PageShell`, `PageHeader` e `EmptyState` em todas as telas: Pedidos, Cardápio, Cupons (vazio: "Crie o seu primeiro cupom" com a explicação da maquete), Unidades e Aparência. O painel de pedidos pode usar a largura toda (é a tela do balcão).
5. e2e: atualizar `smoke`, `aparencia` e `cupons` (hoje esperam o título "Unidades" depois do login e clicam em "Cupons" e "Produtos" no menu). Teste novo: um tenant sem configuração vê o roteiro; se o seed não tiver um tenant assim, criar o cenário no próprio teste pela API ou relatar.

## Testes que mudam

- `apps/admin/src/__tests__/guards.test.ts`: destino `/unidades` vira `/inicio`.
- Testes de `units` que montam o `UnitFormPage` com abas (`units.test.ts`, `unit-operation.test.ts`, `availability.test.ts` se usar a rota): só o caminho de montagem; nenhuma regra muda de asserção.
- e2e: `smoke.spec.ts`, `aparencia.spec.ts`, `cupons.spec.ts`.
- Qualquer outro teste que precise mudar de **asserção** (não só de seletor ou caminho): parar e relatar.

## Critérios de aceite

1. Login cai no Início. Tenant do seed já configurado vê a operação; tenant sem configuração vê o roteiro com o primeiro passo pendente em destaque.
2. Menu com os cinco grupos, na ordem; Loja abre os subitens; nenhum item aparece sem permissão.
3. Horários, entrega e pagamento se editam pela Loja, sem passar por Unidades.
4. Todas as URLs antigas (`/unidades`, `/unidades/:id?aba=...`, `/aparencia`, `/cardapio/*`, `/cupons`, `/pedidos`) continuam levando a algum lugar certo.
5. Nenhuma tela com a barra azul, botão em caixa alta ou lista vazia sem explicação.
6. Funciona a 390 px de largura: menu vira gaveta, cabeçalhos quebram linha.
7. `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` e `npm run e2e` passam.
