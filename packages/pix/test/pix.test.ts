import { describe, expect, it } from 'vitest';
import { crc16, normalizePixKey, pixPayload } from '../src/index.js';

const KEY = '123e4567-e12b-12d1-a456-426655440000';
const base = { key: KEY, merchantName: 'Fulano de Tal', merchantCity: 'BRASILIA' };

describe('pixPayload', () => {
  it('X1: bate com o exemplo do Banco Central', () => {
    expect(pixPayload(base)).toBe(
      '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D',
    );
  });

  it('X3: tira acento e corta o nome em 25 e a cidade em 15', () => {
    const payload = pixPayload({
      ...base,
      merchantName: 'Pizzaria São João da Esquina Feliz',
      merchantCity: 'São Paulo',
    });
    expect(payload).toContain('5925Pizzaria Sao Joao da Esqu');
    expect(payload).toContain('6009Sao Paulo');
  });

  it('X4: escreve o valor com duas casas', () => {
    expect(pixPayload({ ...base, amountCents: 4990 })).toContain('540549.90');
    expect(pixPayload({ ...base, amountCents: 5 })).toContain('54040.05');
  });

  it('X5: usa *** sem txid e o txid quando vem', () => {
    expect(pixPayload(base)).toContain('62070503***');
    expect(pixPayload({ ...base, txid: 'PEDIDO123' })).toContain('62130509PEDIDO123');
  });
});

describe('crc16', () => {
  it('X6: os 4 últimos caracteres do payload são o CRC do resto', () => {
    const payload = pixPayload({ ...base, amountCents: 4990, txid: 'PEDIDO123' });
    expect(payload.slice(-4)).toBe(crc16(payload.slice(0, -4)));
    expect(crc16('123456789')).toBe('29B1');
  });
});

describe('normalizePixKey', () => {
  it('X2: CPF', () => {
    expect(normalizePixKey('cpf', '123.456.789-00')).toBeNull();
    expect(normalizePixKey('cpf', '529.982.247-25')).toBe('52998224725');
    expect(normalizePixKey('cpf', '111.111.111-11')).toBeNull();
  });

  it('X2: CNPJ', () => {
    expect(normalizePixKey('cnpj', '11.222.333/0001-81')).toBe('11222333000181');
    expect(normalizePixKey('cnpj', '11.222.333/0001-80')).toBeNull();
  });

  it('X2: telefone, com ou sem +55', () => {
    expect(normalizePixKey('phone', '(11) 98765-4321')).toBe('+5511987654321');
    expect(normalizePixKey('phone', '+55 11 98765-4321')).toBe('+5511987654321');
    expect(normalizePixKey('phone', '98765-4321')).toBeNull();
  });

  it('X2: e-mail e chave aleatória', () => {
    expect(normalizePixKey('email', ' Dono@Forno.COM ')).toBe('dono@forno.com');
    expect(normalizePixKey('email', 'sem-arroba')).toBeNull();
    expect(normalizePixKey('random', KEY.toUpperCase())).toBe(KEY);
    expect(normalizePixKey('random', 'abc')).toBeNull();
  });
});
