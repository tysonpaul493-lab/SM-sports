import type { FastifyReply, FastifyRequest } from 'fastify';

export interface CookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'lax' | 'strict' | 'none';
  path?: string;
  domain?: string;
  maxAge?: number;
  expires?: Date;
}

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function getRequestCookie(req: FastifyRequest, name: string): string | undefined {
  const cookiesObj = (req as FastifyRequest & { cookies?: Record<string, string> }).cookies;
  if (cookiesObj && cookiesObj[name] !== undefined) {
    return cookiesObj[name];
  }
  return parseCookieHeader(req.headers.cookie)[name];
}

export function serializeSetCookie(name: string, value: string, options: CookieOptions = {}): string {
  const segments = [`${name}=${encodeURIComponent(value)}`];
  segments.push(`Path=${options.path ?? '/'}`);
  if (options.domain) segments.push(`Domain=${options.domain}`);
  if (options.maxAge !== undefined) segments.push(`Max-Age=${Math.floor(options.maxAge)}`);
  if (options.expires) segments.push(`Expires=${options.expires.toUTCString()}`);
  if (options.httpOnly) segments.push('HttpOnly');
  if (options.secure) segments.push('Secure');
  if (options.sameSite) {
    const label =
      options.sameSite === 'none' ? 'None' : options.sameSite === 'strict' ? 'Strict' : 'Lax';
    segments.push(`SameSite=${label}`);
  }
  return segments.join('; ');
}

export function appendReplyCookie(
  reply: FastifyReply,
  name: string,
  value: string,
  options: CookieOptions = {},
): void {
  const serialized = serializeSetCookie(name, value, options);
  const existing = reply.getHeader('set-cookie');
  if (!existing) {
    reply.header('set-cookie', [serialized]);
  } else if (Array.isArray(existing)) {
    reply.header('set-cookie', [...existing, serialized]);
  } else {
    reply.header('set-cookie', [String(existing), serialized]);
  }
}

export function clearReplyCookie(
  reply: FastifyReply,
  name: string,
  options: CookieOptions = {},
): void {
  appendReplyCookie(reply, name, '', {
    ...options,
    maxAge: 0,
    expires: new Date(0),
  });
}
