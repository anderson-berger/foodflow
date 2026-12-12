# 015 — Cadastro de produto · tarefas

Spec: [`015-cadastro-produto.md`](../015-cadastro-produto.md). Branch única: `feat/015-cadastro-produto`, com um PR só no fim (decisão 187).

| Ordem | Tarefa | Módulo | Depende de | Modelo | Revisão Opus |
|---|---|---|---|---|---|
| 1 | [`admin/produto-essencial`](admin-produto-essencial.md) | admin | — | Opus | Concluída |
| 2 | `admin/produto-foto-ao-criar` | admin | 1 | Opus | Concluída |
| 3 | `admin/produto-previa` | admin | 1 | Opus | Concluída |

As três foram feitas na mesma sessão, na mesma branch (decisão 187). Por isso as tarefas 2 e 3 não têm arquivo próprio: a spec e o resumo abaixo bastam.

## 1 · `admin/produto-essencial`

Essencial no topo (foto, nome, categoria e preço), seções recolhidas com resumo, "+ Nova categoria" no select, preço simples para produto sem grade, sem "Voltar aos produtos", barra de criar sempre visível e "Criar e cadastrar outro". Critérios 1 a 6 e 9 a 11 da spec.

## 2 · `admin/produto-foto-ao-criar`

O `ImageSlot` ganha o modo "antes de criar": prepara a imagem e mostra a prévia local, sem enviar. O `create()` envia e liga a foto depois de criar o produto; se a foto falhar, abre a edição com o aviso. Critério 7.

## 3 · `admin/produto-previa`

A página sai do `narrow`: duas colunas a partir de 1024 px. `ProductStorePreview.vue` à direita, fixa ao rolar, e `previewPrice` em `product-form.ts`. Critérios 8 e 9.
