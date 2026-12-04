# ADR-003 — Armazenamento de imagens

Decisões 117 a 121 · Spec 007 · Aceita (04/12/2026)

## Contexto

A spec 007 traz as primeiras imagens enviadas pelo restaurante: logo, capa e fotos de produtos e sabores. Até aqui, o sistema só guardava dados no Postgres. A API roda em Lambda na AWS (decisões 19 e 43) e em Node no devcontainer, que só tem o Postgres. Cada front publica a API na própria origem pelo CloudFront (decisão 46).

## Decisão

- **Envio por URL assinada** (117). A API assina um `POST` para uma chave temporária (`t/<tenantId>/incoming/<uuid>.<ext>`), com tipo, tamanho máximo de 1 MB e validade de 5 min. O navegador envia direto ao armazenamento. Depois, a API confirma: lê o começo do objeto, confere o formato e as medidas, copia para a chave final e apaga a temporária.
- **O navegador prepara a imagem** (118). Ele corta, redimensiona e recodifica nas medidas fixas da spec. O servidor não processa imagem, só confere.
- **Interface `ImageStorage`** (119), com assinar, ler o começo, copiar e apagar. Há dois adaptadores: S3 em stage e prod, e disco local em dev e e2e. No disco, a URL assinada aponta para uma rota da API que só existe em dev, com assinatura HMAC e as mesmas condições.
- **Mesma origem e cache eterno** (120). As imagens saem em `/img/<chave>`: pelo CloudFront direto do S3 (OAC) na AWS, pela API em dev. Cada envio gera uma chave nova, então o cache é `immutable`.
- **Limpeza** (121). Trocar ou remover gera `image.discarded` no outbox, cujo handler idempotente apaga o objeto antigo. Temporária não confirmada expira em 1 dia (ciclo de vida do bucket).

## Consequências

- O arquivo não passa pelo Lambda, e a conferência do conteúdo continua no servidor.
- O envio tem três passos (assinar, enviar, confirmar) no lugar de um. Uma temporária abandonada fica até a expiração.
- O bucket precisa de CORS para a origem do admin, e a API precisa das permissões `PutObject`, `GetObject`, `CopyObject` e `DeleteObject` no prefixo `t/`. As duas coisas entram no runbook do deploy de stage (Marco 2).
- Em dev, o fluxo é o mesmo do S3, mas o adaptador de disco é código nosso: o S3 de verdade só é exercitado no stage.
