# T13 — Loja

> Spec: seções 10.7, 12, 13 (hosts locais) · Depende de: T11 · Revisão Opus: não
> Decisão 47 confirmada em 29/11/2026: Composition API (`<script setup lang="ts">`).

## Arquivos

```
apps/loja/package.json, quasar.config.ts    porta 9002; proxy /api → http://localhost:3000; aceitar os hosts *.loja.localhost (abaixo)
apps/loja/src/css/tokens.css                todas as cores em variáveis CSS; nenhuma cor fixa fora deste arquivo
apps/loja/src/pages/StorePage.vue           "/": getStoreByHost(location.hostname)
apps/loja/src/pages/StoreNotFoundPage.vue
apps/loja/src/__tests__/*.test.ts
```

## Detalhes

- **Host:** sempre `location.hostname`, nunca `location.host` (10.7). A API devolve `400` para host com porta (T10), o que denuncia o erro.
- **Vite bloqueia hosts desconhecidos** no servidor de dev. Configure `server.allowedHosts: ['.loja.localhost']` (e o mesmo para o `preview`), senão `forno-alto.loja.localhost:9002` responde "Blocked request".
- Cada unidade: nome, endereço, telefone (se houver) e o selo **Aberta agora** ou **Fechada**.
- `404` → página "Loja não encontrada". Outro erro → mensagem genérica com botão "Tentar de novo".
- Sem login, sem cookie, sem Pinia (a página não tem estado compartilhado).
- Lint com uma regra (stylelint ou grep no CI) que falha se aparecer cor literal (`#`, `rgb(`, `hsl(`) fora de `tokens.css`.

## Critérios de aceite

- Teste de componente: renderiza as unidades com o selo certo; 404 mostra a página de não encontrada; chama o api-client com `hostname`, sem porta.
- Manual (registrar no PR): `forno-alto.loja.localhost:9002` e `nonna-verde.loja.localhost:9002` mostram lojas diferentes; `xyz.loja.localhost:9002` mostra "Loja não encontrada".

## Fora do escopo

Tema por tenant e Open Graph (ADR-001), cardápio, carrinho.
