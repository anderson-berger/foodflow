# `admin/barra-salvar-visivel`: a barra de salvar sempre à vista

> Spec [019](../019-barra-salvar-visivel.md): todas as seções. Decisão 194. Critérios 1 a 6.
> Modelo: Sonnet · Revisão Opus: sim
> Branch: `feat/019-barra-salvar-visivel` · Commit: `feat(admin): barra de salvar sempre visível (admin/barra-salvar-visivel)`
> Escrita contra a `main` em `b8c3242`.

## Objetivo

O `FfSaveBar` deixa de sumir. Sem mudança, ele mostra "Tudo salvo" e os botões desabilitados. Só o admin muda. Se algo pedir mudança fora de `apps/admin`, `e2e` e `docs`, pare e relate.

## Arquivos

```
apps/admin/src/components/ui/FfSaveBar.vue     sempre renderiza; botões desabilitados sem mudança; "Tudo salvo"
apps/admin/src/__tests__/ff-kit.test.ts        o caso "some sem mudança" vira o novo
docs/specs/009b/admin-kit-entrega.md           nota: desde a 019, a barra não some (decisão 194)
docs/domains/                                  onde a barra é descrita (grep "barra de salvar", "FfSaveBar")
```

As telas que usam a barra já passam o `dirty` e, em princípio, não mudam: `units/components/UnitDataForm.vue`, `units/tabs/DeliveryTab.vue`, `units/tabs/PaymentTab.vue`, `units/tabs/ShiftsTab.vue` e `menu/components/ProductForm.vue`. Confira em cada uma que nada mais esconde a barra.

## `FfSaveBar.vue`

- Sai o `v-if="dirty || saving"`: a barra sempre renderiza.
- "Descartar": `:disable="saving || !dirty"`.
- "Salvar": desabilitado quando `!dirty && !saving`. Durante o `saving`, ele segue com `loading`, como hoje.
- Texto: com `dirty`, a prop `text` (padrão "Alterações não salvas"). Sem `dirty`, a prop nova `cleanText` (padrão "Tudo salvo"), com cor `var(--ff-text-secondary)` e peso normal. `text=""` continua escondendo o texto nos dois estados: é o caso do produto novo.
- O produto novo passa `:dirty="original === null || dirty"`, então ali os botões ficam sempre habilitados. Não mude isso.
- O `role="status"` fica no texto.
- Atualize o comentário do topo: "Barra presa no rodapé da tela, sempre visível (decisão 194)".

## Testes

### Testes que mudam

- `apps/admin/src/__tests__/ff-kit.test.ts` (o `describe('FfSaveBar')`): "some sem mudança" vira: sem mudança, a barra existe, os dois botões estão desabilitados e o texto é "Tudo salvo"; com mudança, habilitados e "Alterações não salvas"; `text=""` sem texto nos dois estados.

Antes de começar, `grep -rn` em `apps/admin/src/__tests__` e `e2e/tests` por `ff-savebar`, `Salvar alterações`, `Salvar semana`, `Descartar`, `Alterações não salvas` e `Salvar` dos testes de Entrega, Pagamento, Turnos e Dados (`delivery-form`, `shifts-form`, etc.). Pode mudar, e deve ser listado no relatório:
- teste que contava com a barra ausente;
- teste que acha um botão pelo nome e agora acha dois (ex.: "Descartar" e "Descartar rascunho"; "Salvar" do diálogo e o da barra);
- teste que clica num botão agora desabilitado.

Um teste que não cai nesses casos e precisar mudar de asserção: pare e relate.

### Testes novos

- Numa tela real (Entrega ou Dados): ao abrir, a barra está lá com "Tudo salvo" e o "Salvar" desabilitado; mudar um campo habilita; "Descartar" desabilita de novo.

### Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

e2e: só com as portas 3000/9000/9002/9100 livres (confira com `ss -ltnp` e `readlink /proc/<pid>/cwd`; não mate processo de ninguém). Se estiverem com o dev do usuário, não rode e diga.

## Capturas

Playwright, 1440 e 390 px, logado como `dono@forno-alto.test`. Cada tela sem mudança e com uma mudança (sem salvar): Loja › Dados, Entrega, Pagamento, Turnos e a edição de um produto. Mais o modal de produto novo, sem mudança. Olhe cada imagem. Siga a decisão 189: verde só no botão habilitado. Desfaça as mudanças no fim.

## Docs

- `docs/specs/009b/admin-kit-entrega.md`: a nota.
- `docs/domains/`: onde a barra for descrita.
- O ROADMAP e a decisão 194 já estão escritos; não mude.

## Ao terminar

Relatório com: cada critério da spec 019, um a um, com o teste ou a captura que o prova; os testes que mudaram e por quê; as capturas (caminho e o que se viu); a saída da verificação e do e2e. Confira `git status --short --ignored`. Commit local, sem push.
