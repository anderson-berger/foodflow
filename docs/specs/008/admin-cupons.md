# `admin/cupons` — Menu Cupons no admin

> Spec [008](../008-cupons.md): seção 8; C1 a C5, C9, C10; decisões 140 a 142 · Depende de: `cupons/api-admin` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/admin-cupons` · Commit: `feat(admin): menu de cupons (admin/cupons)`
> Escrita contra a branch `feat/cupons-api-admin` (`76f5d45`). Confira a `main` antes de começar: a `cupons/api-admin` precisa estar nela.
> Pode correr junto com a `pedidos/cupom`: esta só mexe em `apps/admin`, e a outra não mexe lá, a não ser numa fixture. Se as duas abrirem PR juntas, a segunda faz rebase sobre a primeira.

## Objetivo

Menu **Cupons** no admin, para quem tem `coupons.manage`. A tela tem:
- a lista dos cupons;
- um diálogo para criar e editar, com a frase ao vivo que o cliente vai ler;
- as ações de pausar, retomar e arquivar (esta com confirmação).

Divulgar é o "Divulgar na loja" do formulário. Toda regra de tela fica em `.ts` testável. Os `.vue` só ligam campos e botões.

## Arquivos

```
apps/admin/src/modules/coupons/coupon-form.ts              novo: valores da tela ↔ contrato, validação e mudanças
apps/admin/src/modules/coupons/coupon-text.ts              novo: frase, desconto, validade, usos e situação em texto
apps/admin/src/modules/coupons/useCoupons.ts               novo: estado da página
apps/admin/src/modules/coupons/components/CouponDialog.vue novo
apps/admin/src/modules/coupons/pages/CouponsPage.vue       novo
apps/admin/src/modules/coupons/routes.ts                   novo
apps/admin/src/router/routes.ts                            + couponsRoutes
apps/admin/src/layouts/MainLayout.vue                      + item Cupons
apps/admin/src/__tests__/api-mock.ts                       + as quatro funções
apps/admin/src/__tests__/fixtures.ts                       + staffCoupon(over)
apps/admin/src/__tests__/coupon-form.test.ts               novo (F1 a F8)
apps/admin/src/__tests__/coupon-text.test.ts               novo (T1 a T6)
apps/admin/src/__tests__/coupons.test.ts                   novo (U1 a U7)
apps/admin/src/__tests__/guards.test.ts                    + cupons no toMatchObject da tabela de rotas
```

**Módulos de referência:**
- [`appearance`](../../../apps/admin/src/modules/appearance/) para a página, o composable, o `CONFLICT_MESSAGE` e o teste do composable com o `api-mock`;
- [`product-form.ts`](../../../apps/admin/src/modules/product-catalog/product-form.ts) para o formulário (valores ↔ contrato e só o que mudou);
- o diálogo dos sabores (`FlavorsTab.vue`, `q-dialog`) para criar e editar.

O dinheiro usa `parseReais` e `formatCents` de `modules/pizza-catalog/money.ts`, como o `product-form.ts` já faz.

## Rota e menu

```ts
// modules/coupons/routes.ts
export const couponsRoutes: RouteRecordRaw[] = [
  { path: 'cupons', component: () => import('./pages/CouponsPage.vue'), meta: { permission: 'coupons.manage' } },
];
```

No `MainLayout.vue`, depois de "Aparência": `<q-item v-if="session.can('coupons.manage')" clickable to="/cupons">`, ícone `sell`, texto "Cupons".

## `coupon-form.ts`

```ts
export interface CouponFormValues {
  code: string;
  kind: 'percent' | 'fixed';
  /** "10" no percent; "15,00" no fixed. */
  value: string;
  /** Em reais; vazio é 0. */
  minOrder: string;
  /** 'YYYY-MM-DD' ou vazio (o input type="date" dá esse formato). */
  startsOn: string;
  endsOn: string;
  /** Vazio é sem limite. */
  maxUses: string;
  maxUsesPerPhone: string;
  firstOrderOnly: boolean;
  featured: boolean;
}

export function toCouponForm(coupon?: StaffCoupon): CouponFormValues;
/** A primeira mensagem de erro, ou null. */
export function couponFormError(values: CouponFormValues): string | null;
/** Só com o form válido. Cupom novo nasce ativo. */
export function toCreateCouponInput(values: CouponFormValues): NewCoupon;
/** Só o que mudou, sem o version; null se nada mudou. A regra vai inteira se qualquer parte dela mudou. */
export function couponChanges(before: StaffCoupon, values: CouponFormValues): Omit<CouponChanges, 'version'> | null;
/** A regra que o form descreve, ou null se o valor ainda não é válido (para a frase ao vivo). */
export function ruleOf(values: CouponFormValues): CouponRule | null;
```

`NewCoupon` e `CouponChanges` vêm do `@foodflow/api-client`. O `toCouponForm()` sem cupom: `kind: 'percent'`, o resto vazio ou `false`.

**Validação, nesta ordem** (as mensagens são estas):

| Regra | Mensagem |
|---|---|
| Código, depois de tirar espaços e pôr em maiúsculas, fora de `^[A-Z0-9]{3,20}$` | `Código: de 3 a 20 letras ou números, sem acento` |
| `percent`: inteiro de 1 a 99 | `Percentual: de 1 a 99` |
| `fixed`: `parseReais` maior que 0 e até 100 000 centavos | `Desconto: de R$ 0,01 a R$ 1.000,00` |
| Mínimo não vazio e `parseReais` nulo | `Pedido mínimo inválido` |
| `fixed` e mínimo ≤ desconto (decisão 135) | `O pedido mínimo precisa ser maior que o desconto` |
| Início e fim preenchidos, início depois do fim | `A data final não pode ser antes da inicial` |
| Limite total ou por telefone não vazio e fora de inteiro 1 a 100 000 | `Limite de usos: de 1 a 100.000` |

O `parseReais` aceita até R$ 10.000,00. É o teto do mínimo no formulário, abaixo do que o contrato aceita, e está bom para o piloto.

## `coupon-text.ts`

Puro, sem Vue. Datas em `dd/mm`. Dinheiro com `formatCents`, sem o `,00` quando o valor é inteiro: `R$ 50` e `R$ 15,50`.

```ts
export function discountText(rule: CouponRule): string;   // "10%" · "R$ 15" · "R$ 15,50"
export function couponPhrase(c: { rule: CouponRule; startsOn: string | null; endsOn: string | null; firstOrderOnly: boolean }): string;
export function validityText(startsOn: string | null, endsOn: string | null): string; // a coluna Validade
export function usesText(uses: number, maxUses: number | null): string;            // "3 de 50" · "3"
export const SITUATION_LABEL: Record<CouponSituation, string>;
```

Na lista, o desconto aparece com centavos (`R$ 15,00`), como pede a seção 8: use o `formatCents` direto na coluna.

**A frase** (`couponPhrase`) junta as partes nesta ordem, separadas por vírgula:
1. O desconto, com o mínimo: `10% em pedidos a partir de R$ 50`; com mínimo 0, `10% em qualquer pedido`.
2. A validade: `de 01/12 até 31/12`, `até 31/12` ou `a partir de 01/12`. Sem datas, nada.
3. `só no primeiro pedido`, se for o caso.

Exemplo da spec: `10% em pedidos a partir de R$ 50, até 31/12`.

**Validade** (`validityText`): `01/12 a 31/12`, `até 31/12`, `a partir de 01/12` ou `Sem prazo`.

**Situação** (`SITUATION_LABEL`): `active` Ativo, `paused` Pausado, `scheduled` Agendado, `expired` Expirado, `exhausted` Esgotado.

## `useCoupons.ts`

```ts
export const CONFLICT_MESSAGE = 'Outra pessoa alterou este cupom. Os dados foram recarregados.';

export function useCoupons() {
  // coupons, loading, error
  load(): Promise<void>;
  create(values: CouponFormValues): Promise<boolean>;   // true se gravou
  update(coupon: StaffCoupon, values: CouponFormValues): Promise<boolean>;
  setActive(coupon: StaffCoupon, active: boolean): Promise<void>;
  archive(coupon: StaffCoupon): Promise<void>;
}
```

- Depois de toda escrita certa, recarrega a lista. Divulgar um cupom muda a `version` do anterior, e a situação depende dos usos.
- `version_conflict` (409): recarrega e mostra o `CONFLICT_MESSAGE`.
- `coupon_code_taken` (409): não recarrega; a mensagem do erro (`Já existe um cupom com esse código`) aparece no diálogo, e o diálogo fica aberto.
- Outros erros: o `errorMessage` de `src/errors.ts`, como as outras páginas.
- `update` com `couponChanges` nulo não chama a API e devolve `true`.

## A tela

**Lista** (`q-table` ou `q-list`, como a `UnitsListPage.vue`):
- colunas: código, desconto, mínimo (`formatCents`, ou `—` com 0), validade, usos, situação;
- um selo "Divulgado" (`q-badge`) no cupom com `featured`;
- ações por linha: Editar, Pausar ou Retomar (pelo `active`) e Arquivar;
- botão "Novo cupom" no topo; lista vazia mostra "Nenhum cupom ainda".

**Arquivar** abre um `q-dialog` de confirmação: "Arquivar o cupom ABC10? Ele some da lista, e o código fica livre para um cupom novo. Pedidos antigos não mudam." Não há plugin `Dialog` no Quasar do admin: use o componente.

**Diálogo de criar e editar:**
- campos na ordem da seção 8: código, tipo (percentual ou valor), valor, pedido mínimo, início, fim, limite total, limite por telefone, "Só no primeiro pedido" e "Divulgar na loja";
- abaixo de "Divulgar na loja": "Só um cupom fica divulgado: este tira o anterior.";
- **a frase ao vivo**, com `couponPhrase` e `ruleOf` (com regra nula, nada aparece);
- o erro de `couponFormError` aparece ao tentar salvar, e o botão Salvar fica desabilitado enquanto grava.

## Testes

**`coupon-form.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| F1 | `toCouponForm()` · `toCouponForm(cupom fixed 1 500, mínimo 4 000, com datas e limites)` | Valores vazios e `percent` · `value: "15,00"`, `minOrder: "40,00"`, datas e limites em texto |
| F2 | Cada linha da tabela de validação, uma a uma | A mensagem da linha |
| F3 | Código `" abc10 "` válido | `couponFormError` nulo; `toCreateCouponInput` manda `"ABC10"`. O servidor também normaliza |
| F4 | `toCreateCouponInput` de um `percent` 10 sem mínimo e sem limites | `rule: { kind: 'percent', percent: 10, minOrderCents: 0 }`, datas e limites `null`, `active: true` |
| F5 | `couponChanges` sem mudança · só o `featured` · só o mínimo | `null` · `{ featured: true }` · `{ rule: <regra inteira com o mínimo novo> }` |
| F6 | `couponChanges` apagando o fim | `{ endsOn: null }` |
| F7 | `ruleOf` com valor inválido · válido | `null` · a regra |
| F8 | `fixed` com mínimo igual ao desconto | A mensagem da decisão 135 |

**`coupon-text.test.ts`:**

| # | Caso | Esperado |
|---|---|---|
| T1 | `couponPhrase`: `percent` 10, mínimo 5 000, até `2026-12-31` | `10% em pedidos a partir de R$ 50, até 31/12` |
| T2 | `fixed` 1 550, mínimo 4 000, de `2026-12-01` a `2026-12-31`, primeiro pedido | `R$ 15,50 em pedidos a partir de R$ 40, de 01/12 até 31/12, só no primeiro pedido` |
| T3 | `percent` 5, mínimo 0, só início `2027-01-10` | `5% em qualquer pedido, a partir de 10/01` |
| T4 | `validityText` nos quatro casos | `01/12 a 31/12` · `até 31/12` · `a partir de 01/12` · `Sem prazo` |
| T5 | `usesText(3, 50)` · `usesText(3, null)` | `3 de 50` · `3` |
| T6 | `SITUATION_LABEL` cobre as cinco situações do `COUPON_SITUATIONS` | Nenhuma falta |

**`coupons.test.ts`** (composable, no molde do `appearance.test.ts`):

| # | Caso | Esperado |
|---|---|---|
| U1 | `load` | Chama `listCoupons` e guarda a lista |
| U2 | `create` certo | Chama `createCoupon` com o `toCreateCouponInput` e recarrega; devolve `true` |
| U3 | `create` com `coupon_code_taken` | Devolve `false`, o erro é a mensagem do código, e a lista não recarrega |
| U4 | `update` sem mudança · com mudança | Não chama a API · chama `updateCoupon(id, { ...mudanças, version })` e recarrega |
| U5 | `setActive(cupom, false)` | `updateCoupon(id, { active: false, version })` e recarrega |
| U6 | `archive` | `archiveCoupon(id, { version })` e recarrega |
| U7 | `version_conflict` no `update` | Recarrega; o erro é o `CONFLICT_MESSAGE` |

**`guards.test.ts`:** o `toMatchObject` da tabela de rotas ganha `cupons: 'coupons.manage'`.

### Testes que mudam

- `apps/admin/src/__tests__/api-mock.ts`: a lista `names` ganha `listCoupons`, `createCoupon`, `updateCoupon` e `archiveCoupon`.
- `apps/admin/src/__tests__/guards.test.ts`: uma chave nova no `toMatchObject` (nenhuma das que existem muda).
- `apps/admin/src/__tests__/fixtures.ts`: a fábrica `staffCoupon(over)`.

Qualquer outra asserção que precise mudar: pare e relate. Sem e2e nesta tarefa. O V15 é da `cupons/aceite`.

## Fora do escopo

- A linha do cupom no detalhe do pedido (`admin/desconto-pedido`).
- Ver cupons arquivados, desarquivar e filtrar a lista.
- A faixa na loja (`loja/faixa-cupom`). Se ela precisar da mesma frase, a tarefa dela decide se o `couponPhrase` vai para um pacote comum.

## Ao terminar

Relatório da etapa 5: F1 a F8, T1 a T6, U1 a U7 e a chave nova do `guards.test.ts`, um a um. Descreva a tela em três linhas (lista, diálogo, confirmação), porque sem e2e ninguém a vê rodando. Confira `git status --short --ignored`. Commit local, sem push.
