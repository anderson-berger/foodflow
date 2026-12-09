# `admin/inicio-v3` — Início no estilo v3 e estado da loja no menu

> Spec [009b](../009b-admin-visual.md): seções Como funciona, Tema e Kit; critérios 3, 5 e 6; decisão 145 · Depende de: `admin/kit-entrega` · Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/admin-inicio-v3` · Commit: `feat(admin): início no estilo v3 e estado da loja no menu (admin/inicio-v3)`
> Escrita contra a `main` em `25b499c`.

## Objetivo

1. O Início no estilo v3, com o kit `Ff*`: destaque com a capa, pedidos esperando aceite e atalhos.
2. O roteiro de implantação continua (mesma regra da 009), agora com o kit.
3. O menu lateral ganha, no rodapé, o cartão do estado da loja (aberta, pausada ou fechada, com Pausar e Retomar) e o perfil.

Referência visual: a maquete (link na spec), página "v3", quadro `InicioV3`. Use a maquete como desenho, não copie o HTML dela.

**Fora desta tarefa** (spec, "Fora do escopo"): números de vendas ("31 pedidos", "R$ 2.184,00"), "Mais pedidos hoje", a busca do topo e o ícone de configurações da conta. Nada disso entra, nem como texto fixo.

## Arquivos

```
apps/admin/src/stores/active-unit.ts                pausar e retomar passam a morar aqui (setPaused, toggling, toggleError)
apps/admin/src/modules/home/useHome.ts              usa o setPaused do store; perde a cópia local
apps/admin/src/modules/home/home-view.ts            novo: saudação pela hora, texto do destaque, textos dos atalhos (funções puras)
apps/admin/src/modules/home/pages/HomePage.vue      reescrita com o kit
apps/admin/src/stores/theme.ts                      guarda também a capa (coverUrl) da aparência
apps/admin/src/layouts/MainLayout.vue               cartão do estado da loja e perfil no rodapé do menu
apps/admin/src/components/StoreStatusCard.vue       novo: o cartão do menu
apps/admin/src/__tests__/home-view.test.ts          novo
apps/admin/src/__tests__/active-unit.test.ts        + pausar e retomar
```

Se o `depcruise` reclamar do lugar de algum arquivo, ajuste e diga no relatório. Não crie regra nova.

## Passos

### 1. Pausar e retomar num lugar só

Hoje o `setPaused` está no `useHome`. Leve-o para o `useActiveUnitStore` (com `toggling` e `toggleError`), sem mudar o comportamento: chama `api.closeUnit` ou `api.openUnit` e troca a unidade na lista. O Início e o cartão do menu usam o mesmo store, então pausar num lugar atualiza o outro.

### 2. Cartão do estado no menu

`StoreStatusCard` no rodapé do menu, acima do perfil e do "Sair". Mostra o estado com o `unitStatusText` (o mesmo do Início hoje), um ponto colorido (aberta = sucesso; pausada = atenção; fechada = neutro) e o botão:
- aberta e com `units.toggle_open`: "Pausar a loja" (`FfButton` `secondary`, compacto);
- pausada e com `units.toggle_open`: "Retomar a loja" (`primary`, compacto);
- sem a permissão ou sem unidade: só o estado, ou nada se não houver unidade.

Erro ao pausar aparece no próprio cartão, com `role="alert"`. No celular o menu é a gaveta do Quasar: o cartão vai junto.

O perfil: a inicial do e-mail (ou do nome, se a sessão tiver) num círculo suave e o papel por baixo, se a sessão tiver. Não invente dado que a sessão não traz.

### 3. Início

Com o roteiro (mesma condição de hoje, `showRoadmap`):
- `FfCard` "Deixe a loja pronta" com a barra de progresso ("N de 6 passos concluídos") e os passos como linhas. Passo atual com o botão `primary`; feito com "Revisar" (`text`); pendente com "Configurar" (`secondary`); desconhecido com "Tentar de novo". Mantenha `data-step`, `data-state` e os textos e `aria-label` de hoje: o `e2e/tests/roteiro.spec.ts` usa.

Na operação (roteiro completo):
- **Destaque**: cartão largo com a saudação ("Bom dia", "Boa tarde" ou "Boa noite", e o nome da loja), uma frase sobre os pedidos esperando ("Nenhum pedido esperando você.", "Um pedido está esperando você aceitar.", "N pedidos estão esperando você aceitar.") e o botão "Abrir o painel de pedidos". À direita, a capa da Aparência (`coverUrl` do store do tema) com cantos de 18 px; sem capa, o espaço vira o quadrado suave com o ícone da loja. No celular a capa vai para cima e fica com altura menor.
- **Esperando aceite** (`orders.read`): `FfCard` com "Ver todos" (`text`, leva a `/pedidos`) no cabeçalho. Cada pedido é uma linha: número, nome do cliente, total e há quanto tempo chegou, com o botão "Abrir" que leva a `/pedidos`. **Não** aceite o pedido daqui: aceitar continua no painel. Erro e lista vazia como hoje.
- **Atalhos**: quatro cartões pequenos, cada um com ícone num quadrado suave da cor principal (não as cores variadas da maquete), título e uma linha: Cardápio ("N sabores · M produtos"), Promoções ("Cupons e faixa da loja"), Entrega ("N bairros" ou o modo), Aparência ("Logo, capa e cores"). Atalho sem permissão não aparece. Os números saem dos dados que o `useHome` já carrega; se não tiver o dado, mostre só o título e uma linha fixa.
- O h1 da tela continua "Início" (o `PageHeader`), e o `aria-label` "Estado da loja" sai do Início (o estado agora está no menu). A saudação é o título do destaque (h2).

As frases e a saudação são funções de `home-view.ts`, testadas. A hora vem por parâmetro.

## Testes

- `home-view.test.ts`: saudação às 05:00, 12:00, 18:00 e 23:59; frase com 0, 1 e 3 pedidos; texto do atalho do Cardápio com e sem dados.
- `active-unit.test.ts`: `setPaused(true)` chama `closeUnit` e troca a unidade; erro preenche `toggleError` e solta `toggling`.

## Testes que mudam

- `setup-steps.test.ts`: nenhum. A regra do roteiro não muda.
- Testes do `useHome` que usam o `setPaused`, se houver: só o lugar da chamada muda, nenhuma asserção.
- `e2e/tests/roteiro.spec.ts`, `smoke.spec.ts`, `aparencia.spec.ts` e `cupons.spec.ts` esperam o heading "Início" e os textos do roteiro: nada deles pode mudar.
- Qualquer teste que precise mudar de **asserção**: pare e relate.

## Capturas (obrigatório)

Como na `admin/kit-entrega`: confira as portas 3000 e 9000 (`ss -ltn`; ocupadas, **não mate o processo**, pule e diga no relatório), suba API e admin a partir do worktree, faça login com `dono@forno-alto.test` e capture com um script Playwright no scratchpad, a 1440 px e a 390 px:

1. Início com o roteiro (empresa com passos pendentes; se o seed não tiver, diga).
2. Início na operação, com um pedido esperando (crie pela loja, se precisar) e a loja aberta.
3. O mesmo com a loja pausada (pause pelo cartão do menu e confira que o Início muda junto). Retome no fim.
4. A 390 px, a gaveta do menu aberta com o cartão do estado.

Olhe as imagens, corrija o que estiver quebrado e liste os caminhos absolutos no relatório. Pare os servidores que você subiu.

## Antes do commit

- `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` na raiz.
- `npm run e2e` (Postgres do devcontainer): o Início está em todos os testes do admin.
- `git status --short --ignored`: nada que o teste precise pode ficar fora do commit.
- Não faça push.

## Critérios desta tarefa

Critérios 3, 5 e 6 da spec, para o Início e o menu. Pausar pelo menu e pelo Início dá o mesmo resultado, e cada um atualiza o outro.
