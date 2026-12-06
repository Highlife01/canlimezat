import { body, clientRateKey, fail, json, rate, sameOrigin, sessionCookie } from '@/lib/http.mjs';
import { login } from '@/lib/identity.mjs';
import { signupSchema } from '@/lib/validators.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    sameOrigin(req);
    await rate(clientRateKey(req), 'auth_signup', 6, 3_600_000);
    const input = signupSchema.parse(await body(req));
    const { token, profile } = await login(input, true);
    return json({ user: profile }, 201, { 'Set-Cookie': sessionCookie(token) });
  } catch (err) {
    return fail(err);
  }
}
