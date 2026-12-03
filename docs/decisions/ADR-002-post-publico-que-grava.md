# ADR-002 — `POST` público que grava

Decisão 104 · Spec 006 · Aceita (03/12/2026)

## Contexto

O pedido é o primeiro `POST` público que grava. A regra do `originGuard` (lista fixa `ALLOWED_ORIGINS`) não serve: cada restaurante tem o próprio endereço de loja. A rota não usa cookie, então não há sessão a proteger de CSRF, mas há abuso a conter.

## Decisão

Três camadas (decisão 104):

1. **Origem.** O `storeOriginGuard` exige `Content-Type: application/json` e um `Origin` cujo `hostname` seja igual ao `:host` da rota. Porta e esquema não contam. Não consulta o banco: host inexistente vira `404` no service.
2. **Limite.** 20 pedidos por hora por IP e 10 por hora por telefone, na tabela `auth_throttle`, pelo `throttle.reserveCharges`.
3. **Idempotência e acompanhamento.** A chave de idempotência e o token de acompanhamento são gerados pela loja (decisão 114).

## Consequências

- O `Origin` só barra outros sites dentro de um navegador. Um robô forja o header; quem o segura é o limite.
- Um IP de operadora (CGNAT) compartilhado por muitos clientes pode bater nos 20 por hora. Os limites são revistos antes do stage (spec 006, seção 16).
- As janelas do pedido são de 1 h, a mesma maior janela que o `cleanupExpired` conhece. Uma janela maior exige ajustar esse cálculo.
