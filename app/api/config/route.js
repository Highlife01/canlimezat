import { publicFirebaseConfig } from '@/lib/firebase.mjs';
import { json } from '@/lib/http.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return json(publicFirebaseConfig());
}
