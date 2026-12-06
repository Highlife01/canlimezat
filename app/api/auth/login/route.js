import { body, clientRateKey, fail, json, rate, sameOrigin, sessionCookie } from '@/lib/http.mjs';
import { login } from '@/lib/identity.mjs';
import { loginSchema } from '@/lib/validators.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    sameOrigin(req);
    await rate(clientRateKey(req), 'auth_login', 15, 900_000);
    const input = loginSchema.parse(await body(req));
    const { token, profile } = await login(input, false);
    return json({ user: profile }, 200, { 'Set-Cookie': sessionCookie(token) });
  } catch (err) {
    return fail(err);
  }
}
