# 015 — Cadastro de produto

Status: concluída em 11/12/2026, numa branch só (`feat/015-cadastro-produto`, decisão 187; decisões 184 a 186). Tarefas em [`015/README.md`](015/README.md).

## Por que

A tela de produto do admin (`/cardapio/produtos/novo` e `/cardapio/produtos/:id`) é a tela que o dono mais usa, e hoje ela assusta:

- **A ordem está invertida.** Os cartões vêm assim: Dados, Ingredientes, Foto, Preço e Adicionais. O preço é obrigatório e é o 4º. A foto, num produto novo, só diz "Salve o produto para enviar a foto".
- **Tudo aparece com o mesmo peso.** Destaque, ingredientes e adicionais aparecem abertos para quem só quer cadastrar uma Coca-Cola.
- **Desktop:** a coluna tem 800 px (`narrow`, decisão 161) e sobram cerca de 350 px vazios à direita. A página tem cerca de 1700 px de altura.
- **Celular:** cerca de 1860 px. O "Nova categoria" ocupa uma linha só para ele.
- **Ruídos:**
  - o botão "Voltar aos produtos" repete o menu lateral;
  - os selects de Faixa e de Adicionais ficam vazios, sem texto;
  - "Ingredientes" aparece como título do cartão e também como rótulo do campo;
  - a barra de salvar só aparece depois que algo muda, então numa tela nova não se vê onde o cadastro termina.

As capturas de 11/12/2026 (1440 e 390 px, produto novo e Calabresa) mostram tudo isso.

## Como funciona

- No topo fica o **essencial**: foto, nome, categoria e preço. Com isso o produto já pode ser criado.
- A foto pode ser escolhida **antes de criar**. Ela sobe junto com o "Criar produto".
- O preço muda conforme o produto:
  - pizza (categoria com grade): a chave Faixa ou Por tamanho;
  - produto simples: um campo de preço só;
  - produto com variações: "+ Outra variação" abre a lista.
- O resto fica em seções **recolhidas**, cada uma com um resumo de uma linha: "Descrição e ingredientes", "Adicionais" e "Destaque".
- No desktop, à direita, a **prévia** do cartão como ele aparece na loja, que se atualiza enquanto o dono digita e fica fixa ao rolar.
- "Nova categoria" vira o último item do select de categoria.
- Depois de criar, a tela volta para a lista. "Criar e cadastrar outro" limpa o formulário e mantém a categoria.
- Nada muda na API, no banco ou na loja.

## Decisões

| # | Resumo |
|---|---|
| 184 | Formulário de produto com o essencial primeiro (foto, nome, categoria, preço); descrição e ingredientes, adicionais e destaque em seções recolhidas com resumo; "Nova categoria" dentro do select; sem "Voltar aos produtos"; criar volta para a lista, com "Criar e cadastrar outro" |
| 185 | O formulário de produto sai do `narrow`: a partir de 1024 px, duas colunas, com a prévia do cartão da loja à direita, fixa. Exceção à 161 só para esta tela |
| 186 | A foto pode ser escolhida ao criar. A tela guarda o arquivo e só envia no "Criar produto", depois de o produto existir. Se a foto falhar, o produto continua criado e a tela abre a edição dele com o aviso |

O texto completo está no [`decisoes.md`](../decisoes.md).

## Regras

### Layout

**Desktop, a partir de 1024 px:** duas colunas. À esquerda, o formulário com até 760 px. À direita, a prévia com 320 px, em `position: sticky`. O espaço entre as colunas é de 24 px.

```
Cardápio
Novo produto
┌─ Essencial ────────────────────────────┐  ┌─ Como aparece na loja ─┐
│ ┌────────┐ Nome      [              ]  │  │ ┌──────────────────┐   │
│ │  foto  │ Categoria [            ▾ ]  │  │ │       foto       │   │
│ │ 160 px │ Preço  (Faixa | Por tamanho)│  │ └──────────────────┘   │
│ └────────┘        [ Tradicional    ▾ ] │  │ Calabresa              │
└────────────────────────────────────────┘  │ a partir de R$ 34,90   │
▸ Descrição e ingredientes   3 ingredientes └────────────────────────┘
▸ Adicionais                 Da categoria: Borda, Adicionais
▸ Destaque                   Não
                     [Criar e cadastrar outro] [Criar produto]
```

**Abaixo de 1024 px:** uma coluna, sem a prévia. No celular, a foto tem 96 px e fica à esquerda do Nome e da Categoria. O Preço vem logo abaixo, na largura toda.

**Cabeçalho:** o `PageHeader` continua, com `eyebrow="Cardápio"` e o título "Novo produto" ou o nome do produto. Sai o botão "Voltar aos produtos". Quem quer voltar usa o menu lateral ou o voltar do navegador. O `LeaveDialog` continua avisando quando há alteração não salva.

### Essencial (decisão 184)

O cartão "Essencial" fica sempre aberto e vem nesta ordem:

1. **Foto.** Num produto que já existe, o `ImageSlot` funciona como hoje. Num produto novo, ver "Foto ao criar".
2. **Nome.** O foco começa nele numa tela nova.
3. **Categoria.** Um select. O último item é "+ Nova categoria", separado dos outros, e abre o `NewCategoryDialog`. A categoria criada fica escolhida, como hoje. O botão ao lado sai. Num produto que já existe, as opções continuam as da mesma grade (regra atual do `categoryOptions`).
4. **Preço:**
   - **Com grade:** uma chave de dois botões, "Faixa" e "Por tamanho", no lugar dos dois `FfOptionCards`.
     - Faixa: o select tem o texto "Escolha a faixa". Escolhida a faixa, os preços dela aparecem embaixo em uma linha ("P R$ 34,90 · M R$ 49,90 · G R$ 64,90").
     - Por tamanho: as células por tamanho, como hoje.
     - O aviso "Esta grade ainda não tem faixas" continua.
   - **Sem grade e com uma variação:** um campo "Preço" só. O nome da variação continua "Único" (`DEFAULT_VARIANT_NAME`) e fica escondido. Um link "+ Outra variação" mostra a lista completa (nome, preço e ativo), como hoje.
   - **Sem grade e com duas ou mais variações:** a lista completa, sempre visível.
   - **Sem categoria:** "Escolha a categoria para definir o preço.", como hoje.

### Seções recolhidas (decisão 184)

Cada seção é uma linha clicável com o título, o resumo à direita e a seta. Ela abre no lugar, sem diálogo. Ordem e resumo:

| Seção | Conteúdo | Resumo fechado |
|---|---|---|
| Descrição e ingredientes | Descrição (até 300 letras) e o select de ingredientes, sem o rótulo repetido | O começo da descrição e "· N ingredientes"; vazio: "Nenhuma" |
| Adicionais | Os grupos da categoria (texto) e o select "Só deste produto", com o texto "Nenhum grupo extra" | "Da categoria: Borda, Adicionais"; com extras: "+ N deste produto" |
| Destaque | O `FfSwitchRow` atual | "Sim" ou "Não" |

- Numa tela nova, as três começam fechadas.
- Num produto que já existe, também começam fechadas, mas o resumo mostra o que está gravado.
- Uma seção com erro de validação abre sozinha ao tentar salvar.
- Os resumos e a regra de "seção com erro" são funções puras em `product-form.ts`, com teste.

### Salvar (decisão 184)

- **Produto novo:** a barra de salvar fica sempre visível, com "Criar produto" e, à esquerda, "Criar e cadastrar outro". Os erros só aparecem depois da primeira tentativa, como hoje.
- **Desde a 017, criar é um modal sobre Produtos (decisão 192):** "Criar produto" fecha o modal em vez de navegar, e "Criar e cadastrar outro" deixa o modal aberto. O resto desta seção vale.
- **"Criar produto":** depois do sucesso, volta para `/cardapio/produtos` com o aviso "Produto criado.". Se a foto falhar, ver "Foto ao criar".
- **"Criar e cadastrar outro":** depois do sucesso, fica em `/cardapio/produtos/novo`. O formulário é limpo, a categoria é mantida, o foco volta ao Nome e aparece o aviso "Calabresa criado. Cadastre o próximo.".
- **Produto que já existe:** a barra continua como hoje, aparecendo só com alteração, com "Salvar alterações".
- **Enter num campo de texto de uma linha** envia o formulário. Na descrição (textarea), Enter quebra a linha.

### Foto ao criar (decisão 186)

- A foto do formulário é o [`ProductPhoto.vue`](../../apps/admin/src/modules/menu/components/ProductPhoto.vue), no lugar do `ImageSlot` (que continua na Aparência). Num produto novo, ele aceita escolher o arquivo, prepara a imagem (`prepareImage`, como hoje) e mostra a prévia local, sem enviar.
- No "Criar produto", nesta ordem:
  1. cria o produto;
  2. liga os adicionais;
  3. envia a imagem (`uploadImage`);
  4. liga a foto ao produto (`putMenuProductPhoto`).
- Se o passo 3 ou o 4 falhar, o produto continua criado. A tela vai para a edição dele com o aviso "Produto criado, mas a foto não subiu. Tente enviar de novo.".
- Sem arquivo escolhido, nada muda.
- Trocar ou tirar a foto antes de criar só mexe na prévia local.
- Nenhuma imagem sobe sem produto, então não sobra arquivo órfão quando o dono desiste.

### Prévia da loja (decisão 185)

- É um componente do admin (`ProductStorePreview.vue`) que imita o cartão da loja (`UiProductCard` em coluna): a foto, ou a inicial no fundo de reserva; o nome; a descrição em até 2 linhas; o preço. O admin não importa nada de `apps/loja` (depcruise), então a prévia é parecida, não idêntica.
- **Preço:** a função pura `previewPrice(values, menu)` em `product-form.ts` devolve `{ cents, from }`, com teste.
  - Com faixa: o menor preço da faixa entre os tamanhos ativos.
  - Por tamanho: a menor célula válida.
  - Sem grade: a menor variação ativa.
  - `from` vale `true` quando há mais de um preço. Nesse caso a prévia mostra "a partir de".
  - Sem preço válido, mostra "R$ --".
- Nome vazio vira "Nome do produto", em cinza.
- A cor principal é a do tema da loja (`appearance`), se o admin já tiver essa informação carregada. Senão, usa a cor do admin. Não é preciso buscar nada a mais para a prévia.
- A prévia só aparece a partir de 1024 px e tem `aria-hidden="true"`: ela só repete o formulário.

## Fora do escopo

- Mudança na API, nos contratos, no banco ou na loja.
- A lista de produtos (`ProductsPage`) e o restante do Cardápio.
- Duplicar produto, ordenar produtos ou cadastrar em lote.
- A prévia da página do produto ou do montador; ela mostra só o cartão.

## Tarefas

| Ordem | Tarefa | Módulo | Depende de |
|---|---|---|---|
| 1 | [`admin/produto-essencial`](015/admin-produto-essencial.md) | admin | — |
| 2 | `admin/produto-foto-ao-criar` | admin | 1 |
| 3 | `admin/produto-previa` | admin | 1 |

As tarefas 2 e 3 não dependem uma da outra. Tudo vai na branch `feat/015-cadastro-produto`, com um PR só no fim (decisão 187).

## Critérios de aceite

1. Numa tela nova, sem rolar, a 1440 × 900 e a 390 × 844, aparecem a foto, o Nome, a Categoria, o Preço e a barra com "Criar produto".
2. Uma bebida (categoria sem grade) se cria com nome, categoria e um preço, sem abrir nenhuma seção. Teste de componente.
3. "+ Nova categoria" no select abre o diálogo, e a categoria criada fica escolhida.
4. Não existe mais o botão "Voltar aos produtos".
5. As seções recolhidas mostram o resumo certo, e a seção com erro abre ao tentar salvar. Testes de `product-form.ts` e de componente.
6. "Criar produto" volta para a lista com o aviso. "Criar e cadastrar outro" fica na tela, limpa o formulário e mantém a categoria.
7. A foto escolhida ao criar aparece no produto criado. Se a foto falhar, o produto existe e a tela abre a edição com o aviso. Teste com a API simulada.
8. A partir de 1024 px, a prévia acompanha o nome, a foto, a descrição e o preço enquanto o dono digita, e fica visível ao rolar. Abaixo de 1024 px, ela não aparece. `previewPrice` tem teste.
9. A página de edição da Calabresa tem no máximo 1100 px de altura a 1440 px de largura, contra cerca de 1770 px hoje.
10. Capturas a 1440 e a 390 px de produto novo, de produto com grade e de produto sem grade, olhadas antes de dar por pronto em cada tarefa.
11. `npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test` passam, e o `npm run e2e` passa antes do push.
