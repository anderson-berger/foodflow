# 009b — Admin com o visual da loja

Status: aprovada em 09/12/2026 (decisão 145). Tarefas em [`009b/README.md`](009b/README.md).
Maquete e design system: https://claude.ai/artifact/Cftedvt2aKqrzTXMXL7zRb (páginas "Design system (v3)", "v3" e "v2").

## Como funciona

O admin passa a ter a cara do restaurante. A cor principal e a fonte dos títulos vêm da Aparência da loja; o resto (fundo, texto, bordas, cores de estado) é neutro e igual para todos. O fundo da tela é levemente tingido pela cor principal. Cada tela é feita de cartões brancos arredondados, um assunto por cartão, com botões em pílula. Formulário tem um "Salvar" só, numa barra presa no rodapé, que aparece quando algo muda. No celular, tabela vira lista de toque. O menu lateral mostra o logo e o nome da loja.

A 009 organizou o menu e as rotas. A 009b troca o que fica dentro delas, uma tela por tarefa. A primeira tarefa monta o kit de componentes e refaz a Entrega como piloto.

## Fora do escopo

- Nenhuma mudança na API, no banco ou nos contratos.
- O fundo da Aparência (`background`) e o raio (`radius`) não valem no admin: só `primaryColor` e `font`.
- Números de vendas e sabores mais pedidos no Início (spec de relatórios).
- Mascote, ilustrações e marca da referência visual: não entram.
- A loja (`apps/loja`) não muda.

## Tema

O admin lê a aparência (`GET /staff/appearance`, permissão `catalog.read`) depois do login e aplica o tema. Sem aparência gravada, sem permissão ou com erro, vale o `DEFAULT_THEME` de `@foodflow/contracts` (o mesmo da loja). Salvar a Aparência no admin aplica o tema novo na hora.

Tokens (variáveis CSS no `:root`, calculadas por uma função pura do admin):

| Token | Valor | Uso |
|---|---|---|
| `--ff-primary` | `PRIMARY_COLORS[primaryColor].hex` | Botão principal, link, item ativo, chave ligada |
| `--ff-primary-hover` | principal + 20% de preto | Mouse no botão principal |
| `--ff-primary-pressed` | principal + 40% de preto | Botão sendo clicado |
| `--ff-primary-soft-strong` | principal + 86% de branco | Botão tonal no mouse, espaço de foto, destaque |
| `--ff-primary-soft` | principal + 92% de branco | Item ativo do menu, opção escolhida, aviso de informação |
| `--ff-bg` | principal + 96% de branco | Fundo de todas as telas |
| `--ff-font-display` | `'<Fonte> Variable', 'DM Sans Variable', sans-serif` | Títulos (h1 a h3, números grandes) |

Neutros fixos: superfície `#FFFFFF`; texto `#1C1B22`; texto 2 `#4B4A55`; texto 3 `#6E6D78`; borda `#E3E2EA`; divisória `#EFEEF3`. Estados fixos (texto / fundo / ponto): sucesso `#1E7A46` / `#E3F6EA` / `#2FB36B`; atenção `#9A4A00` / `#FFF1E6` / `#E8590C`; erro `#B42318` / `#FEE4E2` / `#D92D20`. Texto do corpo, campos e botões: sempre DM Sans.

Forma: cartão com raio 22 px, sem borda, sombra `0 1px 2px rgba(20,20,40,.04), 0 8px 24px rgba(20,20,40,.05)`; campo com raio 14 px e altura 48 px; botão em pílula, 48 px (compacto 44 px); opção e lista com raio 18 px; menu lateral branco com o canto direito de 28 px. Margem interna do cartão: 28 px no desktop, 18 px no celular; 24 px entre cartões.

Tipografia: título da tela 32 px/700; título do cartão 20 px/700; título pequeno 17 px/700; texto 15 px; rótulo 13 px/600; ajuda 13 px na cor texto 3. Nada abaixo de 12 px.

O design system da maquete é a referência visual de cada peça. Se ele e esta seção divergirem, vale esta seção.

## Kit de componentes

Em `apps/admin/src/components/ui/`, prefixo `Ff`. Cada um embrulha o Quasar quando isso ajuda (acessibilidade, teclado) e aplica o visual por CSS, nunca por cor fixa no template.

| Componente | Faz |
|---|---|
| `FfCard` | Cartão de seção: `title`, `description`, slot `actions` no cabeçalho, slot padrão; prop `flush` tira a margem do conteúdo (listas) |
| `FfButton` (saiu na 018: hoje é o `q-btn` direto, decisão 193) | Pílula. `variant`: `primary`, `secondary`, `tonal`, `text`, `danger`; `compact`; `loading`; `icon` só ícone exige `aria-label` |
| `FfField` | Rótulo em cima, ajuda embaixo, erro no lugar da ajuda; envolve `q-input` / `q-select` (`prefix`, `suffix`) |
| `FfOptionCards` | Escolha única em cartões (`title` e `description` por opção), `role="radiogroup"` |
| `FfSwitchRow` | Linha com título, ajuda e chave à direita |
| `FfSaveBar` | Barra presa no rodapé, sempre visível desde a 019 (decisão 194): "Tudo salvo" ou "Alterações não salvas", Descartar e Salvar; estado salvando; no celular, os dois botões lado a lado |
| `FfTag` | Selo com ponto e palavra: `success`, `attention`, `error`, `neutral`, `primary` |
| `FfNotice` | Aviso da tela: `info`, `attention`, `error`; erro com `role="alert"` |

`PageShell`, `PageHeader` e `EmptyState` (da 009) passam a usar os tokens novos.

## Entrega (piloto)

Segue a maquete `EntregaV2` (desktop) e `EntregaMobile` (celular), com estes cartões:

1. **Como você entrega**: `FfOptionCards` Taxa fixa · Por bairro · Não entrego; a taxa fixa e o tempo de entrega (de / até, em minutos) aparecem conforme o modo.
2. **Bairros atendidos** (só no modo por bairro): linhas com nome, taxa e chave "Atende"; subir e descer; "+ Adicionar bairro". No celular (`< 600 px`), cada bairro é uma linha de toque (nome, taxa e situação) que abre um diálogo de edição.
3. **Retirada no balcão**: `FfSwitchRow` e o tempo até ficar pronto.
4. **Pedido mínimo**.
5. **Pedido sem resposta**: o "Cancelar pedido sem resposta" fica aqui por enquanto, num cartão próprio; vai para Pedidos na tarefa daquela tela.

Um "Salvar" só, na `FfSaveBar`: grava as configurações (`saveSettings`) e cada bairro alterado (`updateNeighborhood`), em sequência, e para no primeiro erro mostrando qual falhou. Adicionar, subir e descer bairro continuam ações imediatas (não esperam o Salvar). Descartar volta ao que está gravado. Sair da tela com mudança não salva pede confirmação.

## Critérios de aceite

1. Com a Aparência em Vinho e Fraunces, o admin inteiro (menu, botões, fundo, títulos) segue o Vinho e a Fraunces; trocando para Petróleo e salvando, muda sem recarregar.
2. Sem aparência gravada ou sem `catalog.read`, o admin usa o `DEFAULT_THEME`.
3. Toda cor do tema sai das variáveis: nenhum hexadecimal de cor principal fixo nos componentes do kit nem na Entrega.
4. A Entrega tem os cinco cartões, um Salvar só, e cabe a 390 px sem rolagem lateral.
5. Capturas a 1440 px e a 390 px de cada tela entregue, olhadas antes de dar por pronta.
6. `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` passam.
