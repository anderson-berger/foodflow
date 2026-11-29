// IP do cliente e a forma dele nas chaves do limite de tentativas (spec 000, 7.4).
import { isIP, isIPv4 } from 'node:net';
import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context } from 'hono';
import type { AppEnv } from '../http/context.js';

/** Valor das chaves quando não há IP; todos esses casos dividem a mesma cota. */
export const UNKNOWN_IP = 'unknown';

const validIp = (value: string | undefined): string | null => {
  const address = value?.split('%')[0] ?? '';
  return isIP(address) === 0 ? null : address;
};

/** Formato `ip:porta`; o IPv6 pode vir entre colchetes. */
function fromViewerAddress(header: string | undefined): string | null {
  if (header === undefined) return null;
  const separator = header.lastIndexOf(':');
  return validIp(header.slice(0, separator).replace(/^\[(.*)\]$/, '$1'));
}

function fromSocket(c: Context<AppEnv>): string | null {
  try {
    return validIp(getConnInfo(c).remote.address);
  } catch {
    // Sem socket do Node (app.request nos testes).
    return null;
  }
}

/**
 * Com o originSecret ligado, vale o CloudFront-Viewer-Address: o middleware originSecret,
 * que roda antes, já recusou quem não passou pelo CloudFront. Sem ele, o header é forjável
 * e só vale o endereço do socket.
 */
export function clientIp(c: Context<AppEnv>): string | null {
  return c.get('config').originSecret === undefined
    ? fromSocket(c)
    : fromViewerAddress(c.req.header('cloudfront-viewer-address'));
}

/** Os 8 grupos de um IPv6 válido, como números. */
function expandIpv6(address: string): number[] {
  // Um IPv4 no fim (::ffff:a.b.c.d) ocupa os dois últimos grupos.
  const hex = address.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) =>
    [(Number(a) << 8) | Number(b), (Number(c) << 8) | Number(d)]
      .map((group) => group.toString(16))
      .join(':'),
  );
  const [head = '', tail] = hex.split('::');
  const split = (part: string) => (part === '' ? [] : part.split(':'));
  const left = split(head);
  const right = tail === undefined ? [] : split(tail);
  const zeros = Array<string>(8 - left.length - right.length).fill('0');
  return [...left, ...zeros, ...right].map((group) => parseInt(group, 16));
}

/** IPv4 inteiro; IPv6 só o prefixo /64; IPv4 mapeado em IPv6 conta como IPv4. */
export function normalizeIp(address: string | null): string {
  if (address === null || isIP(address) === 0) return UNKNOWN_IP;
  if (isIPv4(address)) return address;
  const groups = expandIpv6(address);
  const isMapped = groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
  if (isMapped) {
    return groups
      .slice(6)
      .flatMap((g) => [g >> 8, g & 0xff])
      .join('.');
  }
  const prefix = groups.slice(0, 4).map((g) => g.toString(16));
  return `${prefix.join(':')}::/64`;
}
