import { apiError, runBenchmark } from '../benchmark/astra.mjs';
import { runScaleBenchmark } from '../benchmark/scale.mjs';

const headers = { 'Cache-Control': 'no-store' };

export function GET() {
  if (process.env.VERCEL_ENV !== 'preview') return Response.json({ error: 'preview_only' }, { status: 404, headers });
  return Response.json({ configured: Boolean(process.env.OPENAI_API_KEY) }, { headers });
}

export async function POST(request) {
  if (process.env.VERCEL_ENV !== 'preview') return Response.json({ error: 'preview_only' }, { status: 404, headers });
  // Require a same-origin browser request. Deployment Protection authenticates preview users.
  if (request.headers.get('origin') !== new URL(request.url).origin || request.headers.get('x-coordination-action') !== 'astra-benchmark') {
    return Response.json({ error: 'invalid_origin' }, { status: 403, headers });
  }
  const key = process.env.OPENAI_API_KEY;
  if (!key) return Response.json({ error: 'openai_key_missing' }, { status: 503, headers });

  try {
    const run = new URL(request.url).searchParams.get('suite') === 'large' ? runScaleBenchmark : runBenchmark;
    return Response.json(await run(key), { headers });
  } catch (error) {
    return Response.json({ error: 'openai_request_failed', detail: apiError(error) }, { status: 502, headers });
  }
}
