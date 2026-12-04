# Spec 007 — Aparência

> Épico: Loja · Versão: rascunho (04/12/2026) · Status: **em validação**: "Como funciona" validado pelo usuário (04/12/2026); faltam as decisões da seção 3.2
> Gabarito: Spec 000 (Unidades), 004 e 006. Tudo que esta spec não diz segue a 000.
> Roteiro: [`ROADMAP.md`](../ROADMAP.md), Marco 2, item 5. Escopo do produto: [`produto-v1.md`](../produto-v1.md), 5.1 ("Identidade do restaurante") e 5.2 ("Aparência"). Base visual: [spec 003](003-loja-standard.md), seção 5.2.
> As tarefas saem depois da validação, em `docs/specs/007/`.

## 1. Objetivo

O restaurante põe a identidade dele na loja sem pedir nada a nós: logo, capa, foto de cada produto e de cada sabor de pizza, e o tema (cor, fundo, fonte e raio). Fecha a linha "Identidade do restaurante" da v1 e prepara a loja do piloto para a reunião de venda.

## 2. Como funciona

1. No admin, o dono abre **Aparência**: envia o logo e a capa e escolhe a cor, o fundo, a fonte e o raio em listas prontas.
2. No cadastro de cada produto e de cada sabor, envia uma foto.
3. O navegador do admin corta e reduz a imagem antes de enviar: o restaurante pode mandar a foto do celular, sem editar.
4. O servidor confere se o arquivo é mesmo uma imagem do tamanho certo, guarda com um nome que ele mesmo gera e troca a imagem antiga.
5. A loja recebe os endereços das imagens e o tema junto com o cardápio. As imagens aparecem já na loja de hoje; o tema aparece quando a loja ganhar o visual Balcão (003b).
6. As cores vêm de uma lista testada: qualquer combinação escolhida fica legível.
7. Trocar uma imagem apaga a antiga em segundo plano. Remover volta ao padrão (sigla no lugar do logo, desenho da pizza no lugar da foto).

## 3. Decisões

### 3.1 Já travadas

| # | Decisão |
|---|---|
| 66 | Tema só por tokens validados; o tenant nunca envia CSS, JS ou HTML |
| 77 | 4 tokens de listas fechadas (cor primária, fundo, fonte, raio); o resto é derivado pela `deriveTheme` (003b) |
| 78 | Fontes auto-hospedadas (a carga das fontes é da 003b) |
| 81 | O piloto usa o Standard com a identidade dele |
| 46 | Mesma origem: cada front publica a API pelo próprio CloudFront |

### 3.2 Para aprovar com esta spec

| # | Proposta | Por quê | Alternativa e consequência |
|---|---|---|---|
| 117 | **Imagem passa pela API**, num `PUT` com o corpo binário (até 1 MB), e a API grava no armazenamento | Um caminho só, local e na AWS; a API confere os bytes antes de gravar; nada de URL assinada | URL assinada direto no S3: tira o tráfego da API, mas exige confirmar o upload depois e não confere o conteúdo |
| 118 | **O navegador redimensiona e recodifica** (canvas → WebP; JPEG onde o navegador não gera WebP) nas medidas fixas da seção 6.1 | Sem `sharp` no Lambda; arquivo pequeno; a recodificação apaga o EXIF (GPS da foto) | Processar no servidor: mais controle, mas binário nativo no Lambda e mais custo por upload |
| 119 | **Armazenamento atrás de uma interface** (`ImageStorage`): disco local em dev e e2e, S3 em stage e prod. A chave é `t/<tenantId>/<tipo>/<uuid>.<ext>`, gerada pelo servidor | Sem container novo no devcontainer; a chave nunca usa nome de arquivo do usuário | MinIO no devcontainer: mais fiel ao S3, mais um serviço para subir |
| 120 | **A imagem é servida em `/img/<chave>`** na mesma origem: em dev, pela API (rota só de desenvolvimento) com o proxy do Vite; na AWS, pelo CloudFront direto do S3. Chave nova a cada envio, então `Cache-Control: immutable` | Mesma origem (46), cache eterno sem invalidação | Domínio de imagens separado: mais um certificado e CORS |
| 121 | **Trocar ou remover apaga o objeto antigo pelo outbox** (`image.discarded`, handler idempotente) | O banco e o arquivo não ficam fora de sincronia se a transação falhar | Deixar órfãos: mais simples, o bucket só cresce |
| 122 | **Permissão:** aparência e fotos pedem `catalog.manage` (dono e gerente) | Quem cuida do cardápio cuida da vitrine; nada muda na matriz de papéis | Permissão nova `appearance.manage`: mais fina, mexe em todos os testes de matriz |
| 123 | **As listas de tokens nascem aqui**, em `packages/contracts` (id, nome e cor), com o teste de contraste AA de toda combinação. A `deriveTheme` (003b) parte delas | A 007 corre antes da 003b (ROADMAP) e precisa gravar o tema; o teste trava a lista cedo | Esperar a 003b: a tela de Aparência fica sem o tema até lá |

## 4. O que a loja mostra nesta spec

A 007 vem antes do visual Balcão (003b/c). Por isso:

- **Imagens:** a loja de hoje passa a mostrar o logo e a capa no topo, e a foto no cartão do produto e do sabor. O desenho é o mínimo, porque a 003b refaz as telas.
- **Tema:** é gravado e sai no `PublicStore`, mas a loja de hoje **não** aplica. Quem aplica é a `deriveTheme` da 003b. O admin mostra uma prévia simples (amostras de cor, nome da fonte, cantos).

Isso cumpre a seção 5.2 da 003 ("o campo no `PublicStore` e a tela no admin vêm com a spec de aparência, sem mudar a `deriveTheme`"), com a ordem trocada.

## 5. Banco

| Tabela ou coluna | O que guarda |
|---|---|
| `tenant_appearance` (nova) | `tenant_id` (PK, FK), `primary_color`, `background`, `font`, `radius` (ids das listas, com check), `logo_key`, `cover_key` (nulas), `version`, `created_at`, `updated_at`. Sem linha: o padrão da 003 (Manjericão, Farinha, Bricolage Grotesque, Arredondado), sem logo e sem capa. RLS por tenant |
| `products.photo_key`, `pizza_flavors.photo_key` | Nulas. Chave do objeto, nunca URL |

## 6. Imagens

### 6.1 Medidas

| Tipo | Corte | Medida final | Uso |
|---|---|---|---|
| Logo | Quadrado, centro | 512 × 512 | Topo da loja, aba do navegador (depois) |
| Capa | 8:3, centro | 1600 × 600 | Topo da loja |
| Foto de produto ou sabor | Quadrado, centro | 800 × 800 | Cartão e detalhe |

O admin mostra a prévia do corte antes de salvar. Recorte manual fica fora (seção 12).

### 6.2 Regras do servidor

| # | Regra |
|---|---|
| I1 | Aceita só WebP ou JPEG, conferidos pelos **bytes iniciais**, não pelo `Content-Type` do pedido. Outro formato: `415` |
| I2 | Até 1 MB: acima, `413` antes de ler o corpo inteiro |
| I3 | Largura e altura lidas do cabeçalho do arquivo, iguais à medida da seção 6.1 (tolerância zero: o admin já entrega no tamanho). Diferente: `422 image_dimensions_invalid` |
| I4 | A chave é gerada pelo servidor (decisão 119). O objeto é gravado com `Content-Type` fixo pelo formato detectado e `Cache-Control: public, max-age=31536000, immutable` |
| I5 | Grava o objeto, depois a chave no banco e o `image.discarded` da chave antiga, na mesma transação. Se a transação falha, o objeto novo vira órfão (aceito: raro e barato) |
| I6 | Produto ou sabor de outro tenant: `404`, como nas outras rotas |

## 7. Contratos

```ts
// packages/contracts/src/appearance.ts
export const PRIMARY_COLORS = [ /* 8 a 12: { id, label, hex } */ ] as const;
export const BACKGROUNDS = [ /* farinha, neutro, creme */ ] as const;
export const FONTS = [ /* 6 a 8: { id, label } */ ] as const;
export const RADII = ['reto', 'suave', 'arredondado'] as const;

export const ThemeTokens = z.object({ primaryColor, background, font, radius }); // enums dos ids
export const Appearance = z.object({
  theme: ThemeTokens,
  logoUrl: z.string().nullable(),     // "/img/t/<tenant>/logo/<uuid>.webp"
  coverUrl: z.string().nullable(),
  version: z.number().int().min(0),
});
export const PutThemeInput = ThemeTokens.extend({ version: inputVersionOrNew });
```

- `PublicStore` ganha `appearance: Appearance` (sem o `version`).
- O produto e o sabor, no catálogo público e no do admin, ganham `photoUrl: string | null`.

## 8. API

| Rota | Permissão | O que faz |
|---|---|---|
| `GET /staff/appearance` | `catalog.read` | `Appearance` |
| `PUT /staff/appearance/theme` | `catalog.manage` | `PutThemeInput`; `409` com `version` velho |
| `PUT /staff/appearance/logo` · `/cover` | `catalog.manage` | Corpo binário; I1 a I5; devolve `Appearance` |
| `DELETE /staff/appearance/logo` · `/cover` | `catalog.manage` | Volta a nulo; `image.discarded` |
| `PUT` e `DELETE /staff/products/products/:productId/photo` | `catalog.manage` | Idem, no produto |
| `PUT` e `DELETE /staff/pizza/flavors/:flavorId/photo` | `catalog.manage` | Idem, no sabor |
| `GET /img/*` | pública, **só em dev** | Lê do disco local. Não existe no Lambda |

O `PUT` de imagem não leva `version`: a última vence. Duas pessoas trocando o mesmo logo ao mesmo tempo não é caso da v1.

## 9. Admin

- Menu **Aparência** (com `catalog.read`; edição com `catalog.manage`): logo, capa e as quatro listas, com a prévia da seção 4.
- No formulário do produto e do sabor: a foto, com "Trocar" e "Remover".
- O corte e a redução ficam em `.ts` testável: a conta do corte (`cropRect(largura, altura, proporção)`) é pura; a chamada ao canvas entra no roteiro manual.
- Arquivo de entrada: até 15 MB, qualquer formato que o navegador abra. HEIC fora do Safari: "Este formato não abre neste navegador. Envie JPG ou PNG.".

## 10. Segurança

- O servidor nunca confia no nome, na extensão nem no `Content-Type` do arquivo (I1, I4).
- A chave leva o `tenantId`, mas o acesso ao banco continua pela RLS. As imagens são públicas por natureza: nada sensível vai nelas.
- O bucket não é público: só o CloudFront lê (OAC). A API grava com permissão só de `PutObject` e `DeleteObject` no prefixo `t/`.
- O tema só aceita ids das listas (66). Nenhum texto do tema vai para CSS.

## 11. Critérios de aceite (rascunho)

| # | Caso | Esperado |
|---|---|---|
| V1 | `PUT` de logo com um PNG renomeado para `.webp` | `415` |
| V2 | WebP de 513 × 512 no logo | `422 image_dimensions_invalid` |
| V3 | Corpo de 1,1 MB | `413` |
| V4 | Trocar o logo duas vezes | Uma chave nova a cada vez; dois `image.discarded` com as chaves antigas; o handler apaga, e rodar de novo não falha |
| V5 | Foto em produto de outro tenant | `404`; nada gravado no armazenamento |
| V6 | `PublicStore` sem linha de aparência | O tema padrão, `logoUrl` e `coverUrl` nulos |
| V7 | Cada cor × cada fundo das listas | Texto branco sobre a cor ≥ 4,5:1; a cor sobre o fundo ≥ 3:1 |
| V8 | `cropRect` de 4000 × 3000 para quadrado · para 8:3 | Centro, 3000 × 3000 · 4000 × 1500 |
| V9 | Matriz papel × rota | Atendente, cozinha e courier: `403` no `PUT` e no `DELETE` |
| V10 | Ponta a ponta (e2e) | Enviar logo e foto no admin; a loja mostra os dois |

## 12. Fora do escopo

- Aplicar o tema na loja e carregar as fontes (003b).
- Recorte manual, filtros, várias fotos por produto, galeria.
- Favicon e imagem de compartilhamento do link (Fase 3 da 003).
- Hex livre na cor primária (pergunta 1 da 003): continua lista fechada.
- CDN de imagens com redimensionamento sob demanda.

## 13. Em aberto

1. **Telas do Claude Design** (seção 9 da 003): a tela "Aparência da loja" foi pedida e ainda não chegou. Esta spec não espera por ela: a tela do admin segue o padrão Quasar do resto do admin. Se a tela chegar antes da tarefa, ela manda.
2. **As listas de cor e fonte:** os nomes e os hex saem do PDF Balcão. Quem fecha a lista final? Proposta: o Opus monta a partir do PDF, roda o teste V7 e traz para você aprovar na tarefa das listas.
3. **Fotos do piloto:** o MenuDino dele tem foto por sabor? Se tiver, vale uma importação? Proposta: não na v1; o dono envia pelo admin na implantação.
