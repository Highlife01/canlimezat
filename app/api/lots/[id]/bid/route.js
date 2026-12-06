import { placeBid } from '@/lib/auction.mjs';
import { body, fail, json, rate, sameOrigin, user } from '@/lib/http.mjs';
import { bidSchema } from '@/lib/validators.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req, context) {
  try {
    sameOrigin(req);
    const u = await user(req, true);
    await rate(u.uid, 'bid', 40, 60_000);
    const { id } = await context.params;
    const input = bidSchema.parse(await body(req));
    const result = await placeBid(id, u, input.amount, input.idempotencyKey);
    return json(result);
  } catch (err) {
    return fail(err);
  }
}
