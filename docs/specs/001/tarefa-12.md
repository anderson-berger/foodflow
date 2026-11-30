# T12 — Contratos do admin e permissões do catálogo

> Spec 001: seções 8 (último bloco), 6.2, 6.3, 6.4 e 4 (limites do DDL) · Spec 000: 10.2, seção 8 · Depende de: T02 · **Revisão Opus: sim** (primeira tarefa da 001b; a T13 só começa depois)

## Objetivo

Os schemas do admin existem em `pizza.ts`, e os papéis ganham `catalog.read` e `catalog.manage`. Nenhuma rota, nenhuma tela: só contrato, permissão e testes.

## Arquivos

```
packages/contracts/src/pizza.ts        + bloco "Admin (001b)" abaixo; o comentário do topo deixa de dizer "entram na 001b"
packages/contracts/src/authz.ts        + catalog.read e catalog.manage (6.4)
packages/contracts/test/pizza.test.ts  + casos abaixo
```

Testes que leem `ROLE_PERMISSIONS` (por exemplo, `platform/auth/__tests__/session.test.ts` e o de `require-permission`) só mudam se compararem a lista inteira; nesse caso, acrescente as permissões novas e mais nada.

## Contrato

Cole no fim de `pizza.ts`, depois do bloco "Erros do cálculo". `cents`, `SizePrice`, `PizzaCategory`, `PricingRule`, `FractionOptionPricing` e `FlavorColor` já existem no arquivo.

```ts
// ── Admin (001b) ───────────────────────────────────────────────────
// Molde de units.ts (spec 000, 10.2). Listas por (sort, name), inclusive os inativos.

const version = z.number().int().positive();
const sort = z.number().int().min(0).max(10_000);
const text = (max: number) => z.string().trim().min(1).max(max);
const timestamps = { createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() };

const hasChanges = (input: object) => Object.keys(input).length > 1;
const NOTHING_TO_CHANGE = { message: 'Nada para alterar' };

/** Na entrada, o teto do check do banco (R$ 10.000,00): acima disso seria 500, não 400. */
const SizePriceInput = z.object({ sizeId: z.uuid(), priceCents: cents.max(1_000_000) });

/** Sem sizeId repetido. Cobrir todo tamanho ativo é regra do service (6.3), não do Zod. */
const SizePrices = z
  .array(SizePriceInput)
  .max(200)
  .refine((prices) => new Set(prices.map((p) => p.sizeId)).size === prices.length, {
    message: 'Tamanho repetido',
  });

// Entidades

export const PizzaSize = z.object({
  id: z.uuid(),
  name: z.string(),
  diameterCm: z.number().int().nullable(),
  slices: z.number().int(),
  maxFlavors: z.number().int(),
  sort: z.number().int(),
  active: z.boolean(),
  version,
  ...timestamps,
});
export type PizzaSize = z.infer<typeof PizzaSize>;

/** Sem active: uma faixa não é desativada (seção 8). prices traz todos os tamanhos, ativos ou não. */
export const PriceTier = z.object({
  id: z.uuid(),
  name: z.string(),
  prices: z.array(SizePrice),
  sort: z.number().int(),
  version,
  ...timestamps,
});
export type PriceTier = z.infer<typeof PriceTier>;

export const PizzaFlavor = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  category: PizzaCategory,
  tierId: z.uuid(),
  color: FlavorColor.nullable(),
  sort: z.number().int(),
  active: z.boolean(),
  version,
  ...timestamps,
});
export type PizzaFlavor = z.infer<typeof PizzaFlavor>;

export const OptionGroup = z.object({
  id: z.uuid(),
  name: z.string(),
  minSelect: z.number().int(),
  maxSelect: z.number().int(),
  allowPerFraction: z.boolean(),
  sort: z.number().int(),
  active: z.boolean(),
  version,
  ...timestamps,
});
export type OptionGroup = z.infer<typeof OptionGroup>;

export const OptionItem = z.object({
  id: z.uuid(),
  groupId: z.uuid(),
  name: z.string(),
  prices: z.array(SizePrice),
  sort: z.number().int(),
  active: z.boolean(),
  version,
  ...timestamps,
});
export type OptionItem = z.infer<typeof OptionItem>;

/** version 0 = sem linha no banco: valem os padrões, e as datas são null (seção 4). */
export const PizzaSettings = z.object({
  pricingRule: PricingRule,
  fractionOptionPricing: FractionOptionPricing,
  allowMixedCategories: z.boolean(),
  version: z.number().int().min(0),
  createdAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime().nullable(),
});
export type PizzaSettings = z.infer<typeof PizzaSettings>;

export const StaffOptionGroup = OptionGroup.extend({ items: z.array(OptionItem) });
export type StaffOptionGroup = z.infer<typeof StaffOptionGroup>;

/** As mesmas listas do PublicPizzaCatalog, com as entidades completas e os inativos. */
export const StaffPizzaCatalog = z.object({
  settings: PizzaSettings,
  sizes: z.array(PizzaSize),
  tiers: z.array(PriceTier),
  flavors: z.array(PizzaFlavor),
  optionGroups: z.array(StaffOptionGroup),
});
export type StaffPizzaCatalog = z.infer<typeof StaffPizzaCatalog>;

// Entradas

const SizeFields = z.object({
  name: text(40),
  diameterCm: z.number().int().min(10).max(80).nullable(),
  slices: z.number().int().min(1).max(24),
  maxFlavors: z.number().int().min(1).max(4),
  sort,
});

/** Nasce inativo; não há active na criação (6.2). */
export const CreatePizzaSizeInput = SizeFields.extend({
  diameterCm: SizeFields.shape.diameterCm.default(null),
  sort: sort.default(0),
});
export type CreatePizzaSizeInput = z.infer<typeof CreatePizzaSizeInput>;

export const UpdatePizzaSizeInput = SizeFields.partial()
  .extend({ version, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdatePizzaSizeInput = z.infer<typeof UpdatePizzaSizeInput>;

export const CreatePriceTierInput = z.object({
  name: text(40),
  sort: sort.default(0),
  prices: SizePrices,
});
export type CreatePriceTierInput = z.infer<typeof CreatePriceTierInput>;

/** prices, quando presente, substitui todos os preços da faixa. */
export const UpdatePriceTierInput = z
  .object({ version, name: text(40).optional(), sort: sort.optional(), prices: SizePrices.optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdatePriceTierInput = z.infer<typeof UpdatePriceTierInput>;

const FlavorFields = z.object({
  name: text(60),
  description: z.string().trim().max(300),
  category: PizzaCategory,
  tierId: z.uuid(),
  color: FlavorColor.nullable(),
  sort,
});

export const CreatePizzaFlavorInput = FlavorFields.extend({
  description: FlavorFields.shape.description.default(''),
  color: FlavorFields.shape.color.default(null),
  sort: sort.default(0),
});
export type CreatePizzaFlavorInput = z.infer<typeof CreatePizzaFlavorInput>;

export const UpdatePizzaFlavorInput = FlavorFields.partial()
  .extend({ version, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdatePizzaFlavorInput = z.infer<typeof UpdatePizzaFlavorInput>;

const GroupFields = z.object({
  name: text(40),
  minSelect: z.number().int().min(0).max(20),
  maxSelect: z.number().int().min(1).max(20),
  allowPerFraction: z.boolean(),
  sort,
});
const MIN_LE_MAX = { message: 'O mínimo passa do máximo', path: ['minSelect'] };

export const CreateOptionGroupInput = GroupFields.extend({
  allowPerFraction: GroupFields.shape.allowPerFraction.default(false),
  sort: sort.default(0),
}).refine((g) => g.minSelect <= g.maxSelect, MIN_LE_MAX);
export type CreateOptionGroupInput = z.infer<typeof CreateOptionGroupInput>;

/** minSelect e maxSelect vão juntos: assim o Zod confere o par, e o check do banco nunca dispara. */
export const UpdateOptionGroupInput = GroupFields.partial()
  .extend({ version, active: z.boolean().optional() })
  .refine(hasChanges, NOTHING_TO_CHANGE)
  .refine((g) => (g.minSelect === undefined) === (g.maxSelect === undefined), {
    message: 'Envie o mínimo e o máximo juntos',
    path: ['maxSelect'],
  })
  .refine(
    (g) => g.minSelect === undefined || g.maxSelect === undefined || g.minSelect <= g.maxSelect,
    MIN_LE_MAX,
  );
export type UpdateOptionGroupInput = z.infer<typeof UpdateOptionGroupInput>;

/** O groupId vem da URL. */
export const CreateOptionItemInput = z.object({
  name: text(60),
  sort: sort.default(0),
  prices: SizePrices,
});
export type CreateOptionItemInput = z.infer<typeof CreateOptionItemInput>;

/** prices, quando presente, substitui todos os preços da opção. */
export const UpdateOptionItemInput = z
  .object({
    version,
    name: text(60).optional(),
    sort: sort.optional(),
    active: z.boolean().optional(),
    prices: SizePrices.optional(),
  })
  .refine(hasChanges, NOTHING_TO_CHANGE);
export type UpdateOptionItemInput = z.infer<typeof UpdateOptionItemInput>;

/** version 0 cria a linha; senão, precisa bater com a atual (6.2). */
export const PutPizzaSettingsInput = z.object({
  version: z.number().int().min(0),
  pricingRule: PricingRule,
  fractionOptionPricing: FractionOptionPricing,
  allowMixedCategories: z.boolean(),
});
export type PutPizzaSettingsInput = z.infer<typeof PutPizzaSettingsInput>;

// Params

export const SizeIdParams = z.object({ sizeId: z.uuid() });
export const TierIdParams = z.object({ tierId: z.uuid() });
export const FlavorIdParams = z.object({ flavorId: z.uuid() });
export const GroupIdParams = z.object({ groupId: z.uuid() });
export const ItemIdParams = z.object({ itemId: z.uuid() });
```

Se o `tsc` reclamar de `.extend` depois de `.partial()` ou de `.refine` em cadeia na versão do Zod do repositório, ajuste a forma, mas não as regras, e descreva o ajuste no PR.

## Permissões (6.4)

```ts
export const PERMISSIONS = [
  'units.read',
  'units.create',
  'units.update',
  'units.toggle_open',
  'catalog.read',
  'catalog.manage',
] as const;

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: ['units.read', 'units.create', 'units.update', 'units.toggle_open', 'catalog.read', 'catalog.manage'],
  manager: ['units.read', 'units.update', 'units.toggle_open', 'catalog.read', 'catalog.manage'],
  attendant: ['units.read', 'units.toggle_open', 'catalog.read'],
  kitchen: ['units.read', 'catalog.read'],
  courier: [],
};
```

## Critérios de aceite

Em `packages/contracts/test/pizza.test.ts`:

- `CreatePizzaSizeInput` com só `name`, `slices` e `maxFlavors` sai com `diameterCm: null` e `sort: 0`; `maxFlavors: 5`, `slices: 0`, `diameterCm: 9` e `name: '   '` são recusados.
- `UpdatePizzaSizeInput` só com `version` é recusado ("Nada para alterar"); `{ version: 1, active: true }` passa.
- `CreatePriceTierInput` com o mesmo `sizeId` duas vezes em `prices` é recusado; `prices: []` passa (a cobertura é do service).
- `priceCents: -1`, `1.5` e `1_000_001` são recusados; `1_000_000` passa (o teto do check do banco).
- `CreatePizzaFlavorInput` sem `description` nem `color` sai com `''` e `null`; `color: '#ABCDEF'` é recusado.
- `UpdatePizzaFlavorInput` com `color: null` passa (apaga a cor).
- `CreateOptionGroupInput` com `minSelect: 2, maxSelect: 1` é recusado.
- `UpdateOptionGroupInput` com só `minSelect` é recusado; com `minSelect: 0, maxSelect: 3` passa.
- `PutPizzaSettingsInput` com `version: 0` passa; sem um dos três campos é recusado.
- `PizzaSettings` com `version: 0` e datas `null` passa.
- `ROLE_PERMISSIONS`: `catalog.manage` só em `owner` e `manager`; `catalog.read` em todos menos `courier` (um teste só, percorrendo a tabela de 6.4).

`npm run typecheck` verde no monorepo inteiro: as permissões novas não podem quebrar nenhum `Record<Permission, …>` existente.

## Fora do escopo

Rotas e service (T13–T15), api-client e telas (T16–T20). Nenhum código de erro novo: os de 6.5 já estão em `errors.ts` desde a T02.
