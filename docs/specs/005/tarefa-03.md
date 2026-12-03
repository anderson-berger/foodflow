# T03 — Pacote `pix`

> Spec [005](../005-funcionamento-loja.md): seção 7.2, D11, decisão 97 · Depende de: nada · Modelo: Sonnet · **Revisão Opus: sim**
> Pode correr em paralelo com a T01 e a T02.

## Objetivo

Validar e normalizar a chave Pix e montar o "copia e cola" estático, no padrão EMV do Banco Central, com o valor. É uma **função pura**: o admin usa na prévia (T04 e T06) e o checkout, na spec 006.

## Arquivos

```
packages/pix/package.json         novo: @foodflow/pix, sem dependências
packages/pix/tsconfig.json        novo (cópia do product-pricing, sem a referência ao contracts)
packages/pix/src/index.ts         novo: reexporta tudo de pix.ts
packages/pix/src/pix.ts           novo: o código abaixo
packages/pix/test/pix.test.ts     novo
tsconfig.json                     + referência
vitest.config.ts                  + projeto pix
.dependency-cruiser.cjs           + regra pix-no-deps: nada de fora do próprio pacote
tools/depcruise/rules.test.ts e fixtures   + os casos da regra nova
package-lock.json                 pelo npm install
```

## Código

**Copie como está.** A condutora conferiu o X1 byte a byte contra o exemplo do manual do Banco Central, e os outros casos abaixo também passaram. Se o `lint` pedir ajuste de forma, ajuste sem mudar o comportamento e registre.

```ts
// Pix estático, o "copia e cola" (spec 005, seção 7.2; decisão 97). Função pura, sem I/O.
// Formato EMV do Banco Central (Manual de Padrões para Iniciação do Pix), com CRC16-CCITT.

export type PixKeyType = "cpf" | "cnpj" | "email" | "phone" | "random";

const onlyDigits = (text: string) => text.replace(/\D/g, "");
const allSame = (digits: string) => /^(\d)\1+$/.test(digits);

/** Dígitos verificadores de CPF (pesos 10→2 e 11→2) e de CNPJ (pesos do padrão). */
function checkDigit(digits: string, weights: number[]): number {
  const sum = weights.reduce(
    (total, weight, i) => total + Number(digits[i]) * weight,
    0,
  );
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

function validCpf(cpf: string): boolean {
  if (cpf.length !== 11 || allSame(cpf)) return false;
  const first = checkDigit(cpf, [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = checkDigit(cpf, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return Number(cpf[9]) === first && Number(cpf[10]) === second;
}

function validCnpj(cnpj: string): boolean {
  if (cnpj.length !== 14 || allSame(cnpj)) return false;
  const first = checkDigit(cnpj, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = checkDigit(cnpj, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return Number(cnpj[12]) === first && Number(cnpj[13]) === second;
}

/** A chave no formato do DICT, ou null se não for válida para o tipo. */
export function normalizePixKey(type: PixKeyType, key: string): string | null {
  const trimmed = key.trim();
  switch (type) {
    case "cpf": {
      const digits = onlyDigits(trimmed);
      return validCpf(digits) ? digits : null;
    }
    case "cnpj": {
      const digits = onlyDigits(trimmed);
      return validCnpj(digits) ? digits : null;
    }
    case "phone": {
      // DDD + número de 8 ou 9 dígitos, com ou sem o +55.
      const digits = onlyDigits(trimmed).replace(/^55(?=\d{10,11}$)/, "");
      return /^\d{10,11}$/.test(digits) ? `+55${digits}` : null;
    }
    case "email": {
      const email = trimmed.toLowerCase();
      return email.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ? email
        : null;
    }
    case "random": {
      const uuid = trimmed.toLowerCase();
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        uuid,
      )
        ? uuid
        : null;
    }
  }
}

/** Sem acento e sem caractere fora do ASCII imprimível; a caixa fica como veio. */
function plain(text: string, max: number): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\x20-\x7e]/g, "")
    .trim()
    .slice(0, max);
}

/** Um campo EMV: id, tamanho em 2 dígitos e o valor. */
const field = (id: string, value: string) =>
  `${id}${String(value.length).padStart(2, "0")}${value}`;

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), em 4 dígitos hexadecimais maiúsculos. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(payload)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export interface PixPayloadInput {
  /** Já normalizada pelo normalizePixKey. */
  key: string;
  merchantName: string;
  merchantCity: string;
  /** Sem valor, o campo 54 não sai, e o pagador digita o valor. */
  amountCents?: number;
  /** Identificador da cobrança, até 25 letras e números; padrão '***'. */
  txid?: string;
}

export function pixPayload({
  key,
  merchantName,
  merchantCity,
  amountCents,
  txid,
}: PixPayloadInput): string {
  const account = field("00", "br.gov.bcb.pix") + field("01", key);
  const amount =
    amountCents === undefined
      ? ""
      : field(
          "54",
          `${Math.trunc(amountCents / 100)}.${String(amountCents % 100).padStart(2, "0")}`,
        );
  const body =
    field("00", "01") +
    field("26", account) +
    field("52", "0000") +
    field("53", "986") +
    amount +
    field("58", "BR") +
    field("59", plain(merchantName, 25)) +
    field("60", plain(merchantCity, 15)) +
    field("62", field("05", txid ?? "***")) +
    "6304";
  return body + crc16(body);
}
```

## Critérios de aceite

Os critérios X1 a X4 estão na [seção 13.2 da spec](../005-funcionamento-loja.md).

| # | Caso | Esperado |
|---|---|---|
| X1 | `pixPayload({ key: '123e4567-e12b-12d1-a456-426655440000', merchantName: 'Fulano de Tal', merchantCity: 'BRASILIA' })` | `00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D` |
| X2 | `normalizePixKey`: CPF `123.456.789-00` · CPF `529.982.247-25` · CNPJ `11.222.333/0001-81` · CNPJ `…-80` · telefone `(11) 98765-4321` e `+55 11 98765-4321` · e-mail ` Dono@Forno.COM ` · UUID em maiúsculas | `null` · `52998224725` · `11222333000181` · `null` · `+5511987654321` nos dois · `dono@forno.com` · o UUID em minúsculas |
| X3 | Nome "Pizzaria São João da Esquina Feliz", cidade "São Paulo" | Campo 59 com `Pizzaria Sao Joao da Esqu` (25). Campo 60 com `Sao Paulo` |
| X4 | `amountCents` 4990 · 5 | `540549.90` · `54040.05` |
| X5 | Sem `txid` · com `txid` `PEDIDO123` | Campo 62 com `0503***` · com `0509PEDIDO123` |
| X6 | `crc16` de um payload pronto, conferido de novo | Os 4 últimos caracteres batem |

**Mais:**

- `npm run depcruise` passa, e o `rules.test.ts` cobre a regra nova.
- Nenhum app importa o pacote nesta tarefa.
- Todos os testes atuais passam sem mudança.

## Fora do escopo

A prévia no admin (T04 e T06) e o Pix no checkout (spec 006).

## Ao terminar

Relatório da etapa 5: X1 a X6, um a um, e qualquer desvio, com o motivo. Commit local, sem push.
