export default async function handler(request) {
  const headers = { "Cache-Control": "no-store" };
  if (request.method !== "GET") {
    return Response.json({ connected: false }, { status: 405, headers: { ...headers, Allow: "GET" } });
  }

  const { CONTEXT, SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;
  if (CONTEXT !== "deploy-preview") {
    return new Response(null, { status: 404, headers });
  }
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return Response.json({ connected: false }, { status: 503, headers });
  }

  try {
    const url = new URL("/rest/v1/marketplace_catalog", SUPABASE_URL);
    url.search = new URLSearchParams({ select: "id", limit: "1" });
    const response = await fetch(url, {
      headers: { apikey: SUPABASE_ANON_KEY },
      signal: AbortSignal.timeout(5000),
    });
    const connected = response.ok && Array.isArray(await response.json());
    return Response.json({ connected }, { status: connected ? 200 : 503, headers });
  } catch {
    return Response.json({ connected: false }, { status: 503, headers });
  }
}
