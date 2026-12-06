import { buyNow } from '@/lib/auction.mjs';
import { body, fail, json, rate, sameOrigin, user } from '@/lib/http.mjs';
import { buySchema } from '@/lib/validators.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req, context) {
  try {
    sameOrigin(req);
    const u = await user(req, true);
    await rate(u.uid, 'buy', 15, 60_000);
    const { id } = await context.params;
    const input = buySchema.parse(await body(req));
    const order = await buyNow(id, u, input.idempotencyKey);
    return json({ order }, 201);
  } catch (err) {
    return fail(err);
  }
}
