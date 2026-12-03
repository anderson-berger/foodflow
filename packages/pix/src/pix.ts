// Pix estático, o "copia e cola" (spec 005, seção 7.2; decisão 97). Função pura, sem I/O.
// Formato EMV do Banco Central (Manual de Padrões para Iniciação do Pix), com CRC16-CCITT.

export type PixKeyType = 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';

const onlyDigits = (text: string) => text.replace(/\D/g, '');
const allSame = (digits: string) => /^(\d)\1+$/.test(digits);

/** Dígitos verificadores de CPF (pesos 10→2 e 11→2) e de CNPJ (pesos do padrão). */
function checkDigit(digits: string, weights: number[]): number {
  const sum = weights.reduce((total, weight, i) => total + Number(digits[i]) * weight, 0);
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
    case 'cpf': {
      const digits = onlyDigits(trimmed);
      return validCpf(digits) ? digits : null;
    }
    case 'cnpj': {
      const digits = onlyDigits(trimmed);
      return validCnpj(digits) ? digits : null;
    }
    case 'phone': {
      // DDD + número de 8 ou 9 dígitos, com ou sem o +55.
      const digits = onlyDigits(trimmed).replace(/^55(?=\d{10,11}$)/, '');
      return /^\d{10,11}$/.test(digits) ? `+55${digits}` : null;
    }
    case 'email': {
      const email = trimmed.toLowerCase();
      return email.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
    }
    case 'random': {
      const uuid = trimmed.toLowerCase();
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(uuid)
        ? uuid
        : null;
    }
  }
}

/** Sem acento e sem caractere fora do ASCII imprimível; a caixa fica como veio. */
function plain(text: string, max: number): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\x20-\x7e]/g, '')
    .trim()
    .slice(0, max);
}

/** Um campo EMV: id, tamanho em 2 dígitos e o valor. */
const field = (id: string, value: string) =>
  `${id}${String(value.length).padStart(2, '0')}${value}`;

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
  return crc.toString(16).toUpperCase().padStart(4, '0');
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
  const account = field('00', 'br.gov.bcb.pix') + field('01', key);
  const amount =
    amountCents === undefined
      ? ''
      : field(
          '54',
          `${Math.trunc(amountCents / 100)}.${String(amountCents % 100).padStart(2, '0')}`,
        );
  const body =
    field('00', '01') +
    field('26', account) +
    field('52', '0000') +
    field('53', '986') +
    amount +
    field('58', 'BR') +
    field('59', plain(merchantName, 25)) +
    field('60', plain(merchantCity, 15)) +
    field('62', field('05', txid ?? '***')) +
    '6304';
  return body + crc16(body);
}
