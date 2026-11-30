# T11 — Smoke E2E do montador e roteiro da demonstração

> Spec 001: seção 10, 001c (aceite: E2, E3, zoom e largura), seção 7.1 · Spec 000: 14 e 15 (E1) · Depende de: T10, T05 · Revisão Opus: não

## Objetivo

O CI prova o montador de ponta a ponta nos dois tenants, e existe um roteiro curto para apresentar a demonstração sem improviso.

## Arquivos

```
e2e/tests/montador.spec.ts          E2 e E3 (o smoke.spec.ts do E1 não muda)
docs/guides/demo-montador.md        roteiro da demonstração
```

## Testes

Mesmo estilo do `smoke.spec.ts`: visitante sem sessão (`visitStore`), seletores por papel e texto, sem `waitForTimeout`. Os dados vêm do `dev:seed` que o `global-setup.ts` já roda; não crie catálogo pelo teste.

- **E2** (`forno-alto`): abre a loja → "Monte sua pizza" → a Média vem selecionada → "Adicionar Calabresa" e "Adicionar Margherita" → o rodapé mostra "Continuar R$ 49,90" → "Continuar" → "Adicionar R$ 49,90" → de volta à loja, a barra mostra "1" e "R$ 49,90".
- **E3** (os dois tenants): no `forno-alto`, Calabresa + Quatro queijos na Média → "Continuar R$ 57,90"; no `nonna-verde`, o mesmo pedido → "Continuar R$ 53,90" e o texto "você paga a média dos preços".
- **Celular:** um teste com `viewport` de 360 × 740 no montador do `forno-alto`: `document.documentElement.scrollWidth <= 360`, e a meta `viewport` da página não contém `user-scalable=no` nem `maximum-scale=1`.

## Roteiro (`docs/guides/demo-montador.md`)

Curto e prático, para quem apresenta:

1. **Preparar:** comandos para subir o banco, rodar as migrations e o `npm run dev:seed`, e subir a API e a loja; os endereços `forno-alto.loja.localhost:9002` e `nonna-verde.loja.localhost:9002` (com a nota do `/etc/hosts` da seção 13 da 000 para quem não usa Chrome ou Firefox).
2. **Mostrar, nesta ordem:** a página da loja (cardápio, "a partir de", selo Especial) → montar Calabresa + Quatro queijos na Média → repetir um sabor na Grande (2/3 + 1/3) → trocar para a Média e escolher qual sabor tirar → borda Catupiry e Bacon só numa metade → Adicionar e ver o carrinho → o mesmo pedido no `nonna-verde`, com a regra da média (R$ 71,90 contra R$ 67,90).
3. **O que ainda não existe** (para responder sem improvisar): cadastro do cardápio pelo admin (001b, a seguir), tema e marca de cada loja, checkout e pagamento, bebidas.

## Critérios de aceite

- `npm run e2e` verde com E1, E2, E3 e o teste de celular.
- O roteiro funciona do zero numa máquina limpa (registrar no PR quem conferiu).

## Fora do escopo

Tema por loja, deploy (decisão 62).
