# `admin/chaves-quasar`: a chave em `q-item`, sem o `FfSwitchRow`

> Spec [018](../018-controles-quasar.md): "Chave". Decisão 193. Critérios 1, 2, 5 e 7 (fecha a spec).
> Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/018-controles-quasar` · Commit: `refactor(admin): chave em q-item no lugar do FfSwitchRow (admin/chaves-quasar)`
> Depende de `admin/campos-quasar`, na mesma branch.

## Objetivo

Trocar os 8 usos do `FfSwitchRow` (em `ProductForm`, `OptionsTab`, `PaymentTab`, `CouponDialog`, `SizesTab` e `DeliveryTab`) por `q-item` com `q-toggle`, e apagar o `FfSwitchRow.vue`. Fecha a 018: no fim, nenhuma das três capas existe.

## A troca

```vue
<!-- antes -->
<FfSwitchRow v-model="form.published" title="Divulgar na loja" help="Aparece na faixa do topo." :disable="!canManage" />

<!-- depois -->
<q-item tag="label" class="q-px-none" :disable="!canManage">
  <q-item-section>
    <q-item-label class="text-weight-bold">Divulgar na loja</q-item-label>
    <q-item-label caption>Aparece na faixa do topo.</q-item-label>
  </q-item-section>
  <q-item-section side>
    <q-toggle v-model="form.published" color="primary" :disable="!canManage" aria-label="Divulgar na loja" />
  </q-item-section>
</q-item>
```

- Sem `help`, sem o `caption`.
- O `aria-label` do `q-toggle` fica: o `e2e/tests/cupons.spec.ts:25` faz `getByLabel('Divulgar na loja').click()`.
- O `q-item` tem padding próprio; o `q-px-none` mantém o alinhamento com os campos. Confira na captura e ajuste por classe utilitária do Quasar, não por CSS novo.

## Testes

### Testes que mudam

`grep -rn "ff-switch\|FfSwitchRow" apps/admin/src/__tests__`: hoje, nenhum. Os testes que leem `q-toggle` pelo papel continuam valendo. Se algum precisar mudar de asserção, **pare e relate**.

### Testes novos

Em `coupon-form.test.ts` (ou o teste que monta o `CouponDialog`): clicar no texto "Divulgar na loja" liga a chave (critério 5).

### e2e

`npm run e2e` inteiro, com as portas livres, como nas outras duas.

### Verificação

```
npm run format:check && npm run lint && npm run typecheck && npm run depcruise && npm test
```

E `grep -rn "FfButton\|FfField\|FfSwitchRow" apps/admin/src` vazio (critério 1).

## Capturas

Todas as telas das outras duas, em `<scratchpad>/018-depois/`, mais o formulário de produto aberto em "Mais opções" e Loja › Pagamento. Compare com `<scratchpad>/018-antes/`. Confira o critério 6: troque a cor em Aparência e veja o botão principal mudar sem recarregar; depois volte a cor.

## Docs

- Mesma nota curta nos docs que descrevem o `FfSwitchRow` como vivo.
- `docs/specs/018-controles-quasar.md`: status "em revisão".
- `docs/ROADMAP.md`: a 018 em revisão (PR único; a spec passa a concluída depois do merge).

## Fora do escopo

O resto do kit. Chave nova onde hoje não há.

## Ao terminar

Relatório com cada critério da spec 018, um a um, com o teste ou a captura que o prova; os testes que mudaram; os pares de capturas; a saída da verificação e do e2e. Confira `git status --short --ignored`. Commit local, sem push.
