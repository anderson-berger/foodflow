# 019 — A barra de salvar sempre visível

Status: **concluída no PR desta branch** (12/12/2026). Decisão 194. Branch única: `feat/019-barra-salvar-visivel` (decisão 187). Tarefa em [`019/README.md`](019/README.md).

## Por que

Em Loja › Dados, Entrega, Pagamento, Turnos e na edição de um produto, a barra "Alterações não salvas · Descartar · Salvar" só aparece depois que algo muda. Ela surge do nada no pé da tela, e antes disso a pessoa não vê onde salvar.

A causa está num lugar só: o `FfSaveBar.vue` só renderiza com `dirty || saving` (spec 009b, "some sem mudança").

## Como funciona

- **A barra está sempre lá**, presa ao pé da tela, em todas as telas que a usam.
- **Sem mudança:** "Descartar" e "Salvar" desabilitados, em cinza. O verde fica só na ação habilitada (decisão 189). O texto da esquerda diz "Tudo salvo", em cinza.
- **Com mudança:** o texto vira "Alterações não salvas", e os dois botões habilitam, como hoje.
- **Salvando:** como hoje: "Salvar" com o indicador de carga, "Descartar" desabilitado.
- **Produto novo** (modal da 017): não muda. "Criar produto" e "Criar e cadastrar outro" sempre habilitados, sem "Descartar" e sem texto.
- O "Sair sem salvar?" continua igual.
- Os diálogos (cupom, faixa, categoria etc.) já têm botões fixos e ficam como estão.

## Decisões

| # | Resumo |
|---|---|
| 194 | **Nova:** a barra de salvar fica sempre visível. Sem mudança, os botões ficam desabilitados e o texto diz "Tudo salvo". Muda o "some sem mudança" da 009b |

## Critérios de aceite

1. Ao abrir Loja › Dados, Entrega, Pagamento, Turnos e a edição de um produto, a barra já está no pé, com "Tudo salvo" e os dois botões desabilitados.
2. Mudar um campo habilita os botões e troca o texto para "Alterações não salvas".
3. "Descartar" volta ao estado limpo: "Tudo salvo" e os botões desabilitados de novo.
4. Salvar com sucesso deixa "Tudo salvo".
5. O modal de produto novo fica igual ao da 017.
6. Capturas em 1440 e 390 px de cada tela, sem e com mudança.

## Fora do escopo

- Os botões dos diálogos.
- A troca do `FfButton` por `q-btn` (spec 018, em outra branch). Quem entrar depois na `main` resolve o conflito no `FfSaveBar.vue`.
