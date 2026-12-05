# `aparencia/aceite` — E2E V10, docs e o aceite da 007

> Spec [007](../007-aparencia.md): seções 2, 11 (V1 a V10) e 12 · Depende de: `admin/fotos-catalogo` e `loja/imagens` · Modelo: Sonnet · **Revisão Opus: sim**
> Branch: `feat/aparencia-aceite` · Commit: `test(e2e): aparência de ponta a ponta e aceite da 007 (aparencia/aceite)`
> Escrita contra a `feat/admin-fotos-catalogo` em `a6c53e1`, que vai para a `main` no mesmo PR deste arquivo.

## Objetivo

Fecha a 007:

- o e2e V10: o dono envia o logo e uma foto no admin, e a loja mostra os dois;
- a conferência dos critérios V1 a V9;
- os docs do que o código faz hoje;
- a seção de aparência no guia de demonstração;
- o roteiro manual que junta o das tarefas anteriores.

Nenhum código de produção muda. Se o e2e achar um defeito, pare e relate: a correção é outra tarefa.

## Arquivos

```
e2e/tests/aparencia.spec.ts                novo: V10
e2e/fixtures/logo-512.png                  cópia de apps/api/src/platform/images/__tests__/fixtures/
e2e/fixtures/photo-800.webp                idem
e2e/playwright.config.ts                   IMAGE_DISK_DIR da API do e2e
e2e/global-setup.ts                        limpa a pasta de imagens do e2e
.gitignore                                 a pasta de imagens do e2e
docs/domains/aparencia.md                  novo: aparência e imagens
docs/domains/platform.md                   outbox (image.discarded) e dados de desenvolvimento
docs/domains/produtos.md, catalogo.md      a foto, com link para aparencia.md
docs/guides/demo-montador.md               seção "Aparência" e a tabela "O que ainda não existe"
docs/specs/007-aparencia.md                só o status no cabeçalho
```

## 1. Pasta de imagens do e2e

Hoje a API do e2e não define `IMAGE_DISK_DIR` e grava em `apps/api/.uploads`, a mesma pasta do `npm run dev`. Então:

- No `env` do servidor `api` do `playwright.config.ts`, defina `IMAGE_DISK_DIR` com uma pasta absoluta em `e2e/.uploads`, a partir do `repoRoot`.
- No `global-setup.ts`, apague a pasta (`rmSync`, com `recursive` e `force`) antes do `dev:seed`. Confira se o `DiskImageStorage` cria as subpastas ao gravar. Se não criar, relate em vez de mudar o código de produção.
- Ponha `e2e/.uploads/` no `.gitignore`.

## 2. E2E V10 (`aparencia.spec.ts`)

Um teste, `V10: logo e foto enviados no admin aparecem na loja`, com `test.step`, no molde do `smoke.spec.ts`.

1. O dono entra no admin. Use a mesma senha e o mesmo login do smoke.
2. Em **Aparência**, envia o `logo-512.png` no logo. Use `setInputFiles` no `input[type=file]` da seção "Logo", que é escondido. Confere a prévia e clica em "Salvar". A imagem do logo aparece na tela.
3. Em **Produtos**, abre um produto, envia o `photo-800.webp` na seção "Foto" e salva. A foto aparece no diálogo.
4. Abre a loja como visitante (`visitStore` do smoke, copiado para o arquivo). Espera o `img` do logo no `header` e o `img` no cartão do produto. Os dois têm `src` começando por `/img/t/` e carregam de verdade: `naturalWidth` maior que 0, conferido com `expect.poll`.

**Qual loja.** Os outros e2e usam o forno-alto e o nonna-verde, e eles podem rodar em paralelo. Antes de escolher, rode um `grep` nos `e2e/tests/*.spec.ts` pela sigla, pelo `header` e pelo nome do produto que você vai usar. Prefira uma loja e um produto em que nenhum outro e2e confira o topo ou o cartão. Se não houver, relate a escolha e o motivo.

O PNG entra de propósito. O navegador recodifica para WebP, e o servidor recusaria um PNG (I3). Assim o e2e prova a decisão 118.

## 3. Critérios automáticos (V1 a V9)

Confira que existe um teste para cada um e que ele passa. Liste no relatório o arquivo e o nome do teste. As tarefas de origem são:

| Critério | Tarefa de origem |
|---|---|
| V1 e V3 | `imagens/armazenamento` |
| V2, V3b, V4, V6 e V9 | `aparencia/api` |
| V5 | `catalogo/fotos-api` |
| V7 | `aparencia/listas-tema` |
| V8 | `admin/aparencia` |

Se faltar algum, **não** o crie aqui: relate.

## 4. Docs

**`docs/domains/aparencia.md` (novo).** No formato do `produtos.md` (conceitos, onde está, regras e testes). Escreva só o que existe no código:

- `tenant_appearance` e o `photo_key`. O banco guarda a chave, nunca a URL.
- As listas do tema e o `DEFAULT_THEME`. O tema é gravado e não é aplicado na loja (003b).
- O envio em três passos: ticket, envio direto e confirmação, com I1 a I8. Inclua as medidas da seção 6.1.
- O `ImageStorage`: o disco em dev e e2e, com o `IMAGE_DISK_DIR`, e o S3 em stage e prod. As rotas só de dev e o `/img`.
- O `image.discarded` e o handler. O handler confere o tenant da chave.
- As rotas e a permissão (decisão 122).
- No admin: a pasta `images/`, a Aparência e a foto no produto e no sabor, com a trava da foto.
- Na loja: o logo, a capa e as fotos, e o que não tem foto.

**`platform.md`.** A seção "Outbox e worker" ganha o handler `image.discarded` e a assinatura nova do `createHandlers`. Confira a assinatura no código. A seção "Dados de desenvolvimento" diz o que o `dev:seed` faz com as temporárias no disco (I5): confira no código e escreva o que existe.

**`produtos.md` e `catalogo.md`.** Uma linha sobre a foto (`photoUrl`), com link para `aparencia.md`.

## 5. Guia de demonstração (`demo-montador.md`)

- Uma seção "Aparência (Forno Alto)" em "2. Mostrar", depois de "Funcionamento da loja". Ela mostra:
  - trocar o logo e a capa e ver a loja;
  - pôr a foto de um sabor e de um produto;
  - escolher a cor, o fundo, a fonte e o raio, dizendo que a loja só aplica o tema quando ganhar o visual novo.
- A tabela "O que ainda não existe":
  - "Tem foto do sabor?": agora tem;
  - "A loja terá as minhas cores e a minha marca?": o logo, a capa e as fotos já aparecem, e as cores e a fonte ficam gravadas e chegam com o visual novo;
  - "E as bebidas?": tire o "sem foto".
- Uma dica em "Antes de começar" ou "Preparar": tenha à mão um logo, uma foto larga para a capa e uma foto de pizza.

## 6. Roteiro manual

Escreva-o no relatório, para o usuário seguir. Se você conseguir abrir o `npm run dev` e um navegador, faça e relate cada passo. Se não conseguir, diga isso.

1. Logo com uma foto de celular em pé, e capa com uma foto larga. As prévias saem do centro, e a foto em pé não sai deitada.
2. Um PNG grande é aceito. Um arquivo de mais de 15 MB mostra a mensagem, sem chamar a API.
3. Trocar o logo e depois salvar o tema: sem conflito.
4. A foto do produto e a do sabor. Com o nome alterado e não salvo, a foto trava. Depois de salvar, ela libera.
5. Na loja, em 360 px e no computador: o logo, a capa e as fotos. Remover o logo traz a sigla de volta.
6. Como atendente: a Aparência e as fotos aparecem, sem deixar mudar.
7. No Safari do iPhone: o envio funciona (fica com o usuário).

## 7. Status

No cabeçalho da spec 007, o status passa a "aprovada; entregue (tarefas 1 a 9)". O ROADMAP **não** muda nesta tarefa: a 007 só fica Concluída depois do merge.

## Fora do escopo

- O CORS do bucket e o envio real no S3: são do deploy de stage.
- Aplicar o tema na loja (003b).
- Mudar código de produção, mesmo que o e2e ache um defeito: relate.

## Ao terminar

O relatório da etapa 5 traz:

- o V10, com a loja e o produto escolhidos e o motivo;
- a lista V1 a V9, com o arquivo e o teste de cada um;
- o resultado do `npm run e2e`, rodado duas vezes seguidas, para mostrar que a pasta de imagens limpa entre as execuções;
- o roteiro manual, passo a passo, ou o motivo de não ter rodado;
- os docs alterados;
- qualquer desvio, com o motivo.

Commit local, sem push.
