// Self-hosted CORS proxy for Market Pulse, deployed on YOUR OWN Cloudflare account.
// This is a more reliable (and rate-limit-free) alternative to the default
// public proxy (r.jina.ai), which is fine for casual use but can throttle
// under heavier traffic.
//
// Deploy (takes ~2 minutes, free tier is plenty):
//   1. Go to https://dash.cloudflare.com -> Workers & Pages -> Create -> Create Worker.
//   2. Delete the starter code and paste this whole file in, then Deploy.
//   3. Copy the worker URL it gives you, e.g. https://your-worker.your-subdomain.workers.dev
//   4. In Market Pulse, open Settings -> Custom CORS proxy, and enter:
//        https://your-worker.your-subdomain.workers.dev/?url={enc}
//   5. Save. All requests now go through your own worker instead of the public one.
//
// Only forwards requests to the specific hosts Market Pulse actually calls, so
// this can't be repurposed as an open relay for arbitrary traffic.
const ALLOWED_HOSTS = [
  'query1.finance.yahoo.com',
  'query2.finance.yahoo.com',
  'api.nasdaq.com',
  'www.bing.com',
];

export default {
  async fetch(request) {
    const reqUrl = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders() });
    }

    const target = reqUrl.searchParams.get('url');
    if (!target) {
      return new Response('Missing ?url= parameter', { status: 400, headers: corsHeaders() });
    }

    let targetUrl;
    try {
      targetUrl = new URL(target);
    } catch (e) {
      return new Response('Invalid url parameter', { status: 400, headers: corsHeaders() });
    }

    if (!ALLOWED_HOSTS.includes(targetUrl.hostname)) {
      return new Response(`Host not allowed: ${targetUrl.hostname}`, { status: 403, headers: corsHeaders() });
    }

    const upstream = await fetch(targetUrl.toString(), {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    const body = await upstream.text();

    return new Response(body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('Content-Type') || 'text/plain',
        'Cache-Control': 'no-store',
        ...corsHeaders(),
      },
    });
  },
};

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': '*',
  };
}
