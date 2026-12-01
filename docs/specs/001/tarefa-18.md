# T18 — Admin: aba Sabores (com a cor)

> Spec 001: seção 10 (linha "aba Sabores"), 6.2 (flavors), decisão 63 · Depende de: T16; T15 para o teste manual

## Objetivo

A aba lista os sabores e permite criar, editar, ativar e desativar. O formulário inclui a cor do sabor, opcional.

## Arquivos

```
apps/admin/src/modules/pizza-catalog/tabs/FlavorsTab.vue       substitui o provisório
apps/admin/src/modules/pizza-catalog/flavor-form.ts            valores do formulário ↔ contrato (abaixo)
apps/admin/src/__tests__/flavor-form.test.ts                   testes
```

## Lista

- Duas seções, **Salgadas** e **Doces**, cada uma só se tiver sabor, na ordem do catálogo.
- Cada linha: a bolinha com a cor do sabor (sem cor, a bolinha fica com borda e sem preenchimento: no admin não há paleta de reserva), o nome, o nome da faixa, a descrição cortada em uma linha e um `QToggle` **Ativo**, que chama `save(() => api.updatePizzaFlavor(id, { version, active }))`.
- A cor vem do dado e vai em `style`; ela não conta como cor literal (seção 10 da spec, tema da 001c). Nenhuma outra cor fixa.
- Botão **Novo sabor** e editar por linha abrem um `QDialog`. Sem `catalog.manage`: sem botão, sem editar, toggle desabilitado.
- Sem nenhuma faixa no catálogo, o botão fica desabilitado com o texto "Cadastre uma faixa de preço antes do primeiro sabor."

## Formulário

| Campo | Controle | Regra |
|---|---|---|
| Nome | `QInput` | 1 a 60 |
| Descrição | `QInput` `type="textarea"`, contador | até 300 |
| Categoria | `QBtnToggle`: Salgada / Doce | `savory` / `sweet` |
| Faixa | `QSelect` com as faixas, na ordem | obrigatória |
| Cor | `<input type="color">` com a amostra ao lado e o botão **Sem cor** | opcional |
| Ordem | `QInput` numérico | 0 a 10000 |

**Cor (decisão 63):** o `input type="color"` do navegador sempre devolve `#rrggbb` em minúsculas, o mesmo formato do `FlavorColor`. Como ele não tem estado "vazio", o formulário guarda `color: string | null` à parte: **Sem cor** põe `null` e esconde o seletor atrás de um botão **Escolher cor**. Ao abrir um sabor sem cor, o estado começa `null`. `null` vai como `null` no contrato.

```ts
// flavor-form.ts
export interface FlavorFormValues {
  name: string; description: string; category: PizzaCategory;
  tierId: string | null; color: string | null; sort: number;
}
export function toFlavorForm(flavor?: PizzaFlavor): FlavorFormValues;   // sem sabor: valores do novo
export function toCreateFlavor(values: FlavorFormValues): NewPizzaFlavor; // nome e descrição com trim
/** Só o que mudou, mais o version; null se nada mudou. color: null conta como mudança de '#b45309'. */
export function flavorChanges(original: PizzaFlavor, values: FlavorFormValues): UpdatePizzaFlavorInput | null;
/** Antes de enviar: nome vazio, descrição longa ou faixa ausente; cor fora do FlavorColor. */
export function flavorFormErrors(values: FlavorFormValues): Partial<Record<keyof FlavorFormValues, string>>;
```

O novo sabor começa com categoria `savory`, a primeira faixa, cor `null` e ordem = maior `sort` dos sabores + 10.

## Critérios de aceite

`flavor-form.test.ts`:

- `toFlavorForm()` sem argumento → os valores do novo; com um sabor sem cor → `color: null`.
- `toCreateFlavor` com descrição `"  "` → `description: ''`; com cor `null` → `color: null`.
- `flavorChanges`: só a cor trocada → `{ version, color }`; cor apagada → `{ version, color: null }`; nada mudou → `null`; troca de faixa → `{ version, tierId }`.
- `flavorFormErrors`: nome vazio, descrição com 301 caracteres, sem faixa e `color: '#ABCDEF'` dão erro, cada um no seu campo.

Teste manual: criar "Pepperoni" (Especial, cor `#b91c1c`), ver o sabor na loja com a bolinha vermelha; apagar a cor e ver a cor de reserva da loja; desativar e ver o sabor sumir da loja.

## Fora do escopo

Imagem do sabor (seção 12). Paleta de reserva no admin.
