export async function GET(request) {
  const baseUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!baseUrl || !publishableKey) {
    return Response.json({ error: 'demo_source_not_configured' }, { status: 503 });
  }

  try {
    const portfolio = new URL(request.url).searchParams.get('dataset') === 'portfolio';
    const table = portfolio ? 'coordination_demo_portfolio' : 'coordination_demo_scenarios';
    const url = new URL(`/rest/v1/${table}`, baseUrl);
    url.searchParams.set('select', portfolio ? 'payload,report' : 'scenario_id,payload');
    if (portfolio) url.searchParams.set('id', 'eq.scale-v1');
    else url.searchParams.set('order', 'scenario_id.asc');
    const result = await fetch(url, {
      headers: { apikey: publishableKey },
      signal: AbortSignal.timeout(5000),
    });
    if (result.ok) return Response.json(await result.json(), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    // The browser can load the bundled fixtures while the demo source is unavailable.
  }
  return Response.json({ error: 'demo_source_unavailable' }, { status: 502 });
}
