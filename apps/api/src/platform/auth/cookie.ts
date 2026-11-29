// Cookie de sessão, com nome e flags da config (spec 000, 7.1).
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { CookieOptions } from 'hono/utils/cookie';
import type { AppEnv } from '../http/context.js';

export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

// Sem Domain e com Path=/: o prefixo __Host- exige os dois.
const options = (c: Context<AppEnv>): CookieOptions => ({
  httpOnly: true,
  secure: c.get('config').sessionCookie.secure,
  sameSite: 'Lax',
  path: '/',
});

export const sessionCookie = {
  read(c: Context<AppEnv>): string | undefined {
    return getCookie(c, c.get('config').sessionCookie.name);
  },
  write(c: Context<AppEnv>, token: string): void {
    setCookie(c, c.get('config').sessionCookie.name, token, {
      ...options(c),
      maxAge: SESSION_TTL_SECONDS,
    });
  },
  clear(c: Context<AppEnv>): void {
    deleteCookie(c, c.get('config').sessionCookie.name, options(c));
  },
};
