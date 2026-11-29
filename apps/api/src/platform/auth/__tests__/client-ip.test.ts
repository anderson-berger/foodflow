import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { testConfig } from '../../../../test/http.js';
import type { AppEnv } from '../../http/context.js';
import { clientIp, normalizeIp } from '../client-ip.js';

describe('normalizeIp', () => {
  it.each([
    ['203.0.113.7', '203.0.113.7'],
    ['::ffff:203.0.113.7', '203.0.113.7'],
    ['::ffff:cb00:7107', '203.0.113.7'],
    ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2::/64'],
    ['2001:0DB8:0001:0002::', '2001:db8:1:2::/64'],
    ['2001:db8::1', '2001:db8:0:0::/64'],
    ['::1', '0:0:0:0::/64'],
    ['64:ff9b::203.0.113.7', '64:ff9b:0:0::/64'],
    ['não é ip', 'unknown'],
    [null, 'unknown'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeIp(input)).toBe(expected);
  });
});

describe('clientIp com o originSecret ligado', () => {
  const app = new Hono<AppEnv>();
  app.get('/', (c) => {
    c.set('config', testConfig({ originSecret: 's' }));
    return c.json({ ip: clientIp(c) });
  });

  it.each<[string | undefined, string | null]>([
    ['198.51.100.10:46532', '198.51.100.10'],
    ['[2001:db8::1]:46532', '2001:db8::1'],
    ['2001:db8::1:46532', '2001:db8::1'],
    ['lixo', null],
    [undefined, null],
  ])('CloudFront-Viewer-Address %s → %s', async (header, ip) => {
    const headers: Record<string, string> =
      header === undefined ? {} : { 'cloudfront-viewer-address': header };
    const res = await app.request('/', { headers });
    expect(await res.json()).toEqual({ ip });
  });
});
