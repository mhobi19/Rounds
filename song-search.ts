const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = { ...cors, 'Content-Type': 'application/json' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = await req.json();
    const term = String(body && body.term ? body.term : '').trim().slice(0, 80);
    if (term.length < 2) {
      return new Response(JSON.stringify({ resultCount: 0, results: [] }), { headers: json });
    }
    const url = 'https://itunes.apple.com/search?media=music&entity=song&limit=12&country=DE&term=' + encodeURIComponent(term);
    const r = await fetch(url);
    const text = await r.text();
    return new Response(text, { status: r.ok ? 200 : 502, headers: json });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'Suche fehlgeschlagen' }), { status: 500, headers: json });
  }
});
