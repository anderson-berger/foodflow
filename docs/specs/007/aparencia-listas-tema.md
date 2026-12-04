# `aparencia/listas-tema` — Listas do tema e contratos da aparência

> Spec [007](../007-aparencia.md): seções 3.2 (decisão 123), 6.1, 7 e 11 (V7) · Decisões 66 e 77 · Depende de: nada · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/aparencia-listas-tema` · Commit: `feat(contracts): listas do tema e contratos da aparência (aparencia/listas-tema)`
> Escrita contra a `main` em `607cd74`, depois do merge da spec (PR #89).

## Objetivo

Criar em `packages/contracts` as quatro listas fechadas do tema (cor primária, fundo, fonte e raio), com ids estáveis, e os schemas da aparência e do envio de imagem. Um teste trava a regra de contraste: toda cor da lista é legível com texto branco por cima e como texto sobre qualquer fundo da lista. As outras tarefas da 007 (migration, API, admin) e a `deriveTheme` da 003b partem daqui.

## As listas

Os ids são gravados no banco pela `aparencia/migration`: **não mudam depois do merge**. Os nomes podem mudar.

**Cor primária** (`PRIMARY_COLORS`):

| id | Nome | Hex | Origem |
|---|---|---|---|
| `manjericao` | Manjericão | `#1E6B47` | PDF Balcão (padrão) |
| `anil` | Anil | `#2C3D8D` | PDF, tema "Brasa Burger" (medido na imagem) |
| `vinho` | Vinho | `#8D303B` | PDF, tema "Cantina Lume" (medido na imagem) |
| `paprica-escura` | Páprica escura | `#A63A17` | Spec 003, 5.2 |
| `grafite` | Grafite | `#3B3834` | Spec 003, 5.2 |
| `petroleo` | Petróleo | `#1D5E6B` | Nova |
| `berinjela` | Berinjela | `#5E2D5F` | Nova |
| `oliva` | Oliva | `#4F5A1E` | Nova |
| `mostarda-escura` | Mostarda escura | `#7A5A10` | Nova |

**Fundo** (`BACKGROUNDS`):

| id | Nome | Hex | Origem |
|---|---|---|---|
| `farinha` | Farinha | `#F6F3EE` | PDF Balcão (padrão) |
| `neutro` | Neutro | `#F4F4F2` | Nova (o PDF mostra o tema "Brasa Burger" num fundo quase igual à Farinha) |
| `creme` | Creme | `#FAF5EF` | PDF, tema "Cantina Lume" (medido na imagem) |

**Fonte** (`FONTS`), todas com licença aberta e versão variável (decisão 78; a carga é da 003b):

| id | Nome |
|---|---|
| `bricolage-grotesque` | Bricolage Grotesque (padrão) |
| `dm-sans` | DM Sans |
| `fraunces` | Fraunces |
| `nunito` | Nunito |
| `outfit` | Outfit |
| `lora` | Lora |
| `playfair-display` | Playfair Display |

**Raio** (`RADII`): `reto` (Reto), `suave` (Suave), `arredondado` (Arredondado, padrão).

O contraste de cada cor contra o branco e os três fundos foi conferido na escrita desta tarefa: o menor valor é 5,75:1 (Mostarda escura sobre Farinha). A conta bateu com o PDF: Manjericão com branco dá 6,46:1, e o PDF marca "6,5:1".

## Arquivos

```
packages/contracts/src/appearance.ts            novo
packages/contracts/src/index.ts                 export * from './appearance.js'
packages/contracts/test/appearance.test.ts      novo
```

## Contrato (`appearance.ts`)

```ts
export const PRIMARY_COLORS = [
  { id: 'manjericao', label: 'Manjericão', hex: '#1E6B47' },
  // … na ordem da tabela
] as const;
export const BACKGROUNDS = [/* { id, label, hex } */] as const;
export const FONTS = [/* { id, label } */] as const;
export const RADII = [/* { id, label } */] as const;

type Ids<T extends readonly { id: string }[]> = T[number]['id'];
export type PrimaryColorId = Ids<typeof PRIMARY_COLORS>;   // idem para os outros três

export const ThemeTokens = z.object({
  primaryColor: z.enum(ids(PRIMARY_COLORS)),
  background: z.enum(ids(BACKGROUNDS)),
  font: z.enum(ids(FONTS)),
  radius: z.enum(ids(RADII)),
});
export type ThemeTokens = z.infer<typeof ThemeTokens>;

/** O tema de quem nunca gravou aparência (spec 007, seção 5). */
export const DEFAULT_THEME: ThemeTokens = {
  primaryColor: 'manjericao', background: 'farinha', font: 'bricolage-grotesque', radius: 'arredondado',
};

export const Appearance = z.object({
  theme: ThemeTokens,
  logoUrl: z.string().nullable(),
  coverUrl: z.string().nullable(),
  version: z.number().int().min(0),
});
export type Appearance = z.infer<typeof Appearance>;

export const PutThemeInput = ThemeTokens.extend({ version: inputVersionOrNew });
export type PutThemeInput = z.infer<typeof PutThemeInput>;

// Envio por URL assinada (decisão 117)
export const IMAGE_CONTENT_TYPES = ['image/webp', 'image/jpeg'] as const;
export const IMAGE_MAX_BYTES = 1_048_576;
export const IMAGE_SIZES = {
  logo: { width: 512, height: 512 },
  cover: { width: 1600, height: 600 },
  photo: { width: 800, height: 800 },
} as const;
export type ImageKind = keyof typeof IMAGE_SIZES;

export const ImageUploadRequest = z.object({ contentType: z.enum(IMAGE_CONTENT_TYPES) });
export const ImageUploadTicket = z.object({
  key: z.string(),
  url: z.string(),
  fields: z.record(z.string(), z.string()),
});
export const ConfirmImageInput = z.object({ key: z.string().min(1).max(200) });
```

Cada schema com o `type` do mesmo nome, como no resto do pacote. `ids()` é um helper local que devolve a tupla de ids para o `z.enum`. Se o `z.enum` não aceitar a tupla derivada sem `as`, escreva os ids à mão numa constante `as const` ao lado de cada lista, e um teste confere que as duas batem.

O `inputVersionOrNew` vem de `./version.js`. O `PublicStore` **não** muda nesta tarefa (é da `aparencia/api`).

## Critérios

| # | Caso | Esperado |
|---|---|---|
| V7 | Cada cor primária × branco · cada cor primária × cada fundo | Contraste ≥ 4,5:1 nos dois |
| T1 | Ids das quatro listas | Únicos, em kebab-case (`^[a-z0-9]+(-[a-z0-9]+)*$`), e os hex em `#RRGGBB` maiúsculo |
| T2 | `DEFAULT_THEME` | Passa no `ThemeTokens.parse` e é Manjericão, Farinha, Bricolage Grotesque, Arredondado |
| T3 | `ThemeTokens` com uma cor fora da lista · com `#1E6B47` no lugar do id | Falha nos dois (decisão 66: só ids) |
| T4 | `PutThemeInput` sem `version` · com `version` −1 | Falha nos dois |
| T5 | `ImageUploadRequest` com `image/png` · `image/webp` | Falha · passa |
| T6 | Tamanhos das listas | Primárias entre 8 e 12, fontes entre 6 e 8, 3 fundos, 3 raios (decisão 77 e spec 003, 5.2) |

O contraste segue a WCAG 2.x: luminância relativa de cada canal sRGB (`c ≤ 0,04045 ? c / 12,92 : ((c + 0,055) / 1,055) ^ 2,4`) e razão `(L1 + 0,05) / (L2 + 0,05)`. A função fica **no arquivo de teste**: ela ainda não tem uso fora dele (a `deriveTheme` da 003b decide onde ela mora). Um caso de controle confere a função: Manjericão contra branco dá entre 6,4 e 6,5.

O V7 pede 4,5:1 também para a cor sobre o fundo (a spec dizia 3:1 e foi corrigida junto com esta tarefa): a primária também é cor de link (PDF: "Primária: ações, links"), e texto pede 4,5.

### Testes que mudam

Nenhum. `index.test.ts` só confere que o pacote importa. Se outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- Gravar o tema, o `PublicStore` e as rotas (`aparencia/migration`, `aparencia/api`).
- Os códigos de erro de imagem (`image_format_invalid`, `image_dimensions_invalid`): entram com quem os usa (`imagens/armazenamento`).
- Aplicar o tema na loja, a `deriveTheme` e os arquivos de fonte (003b).

## Ao terminar

Relatório da etapa 5: V7 e T1 a T6, um a um. Commit local, sem push.
