import { createHash, randomBytes } from "node:crypto";
import { getUser } from "@netlify/identity";

export const config = { path: ["/api/mech-connections", "/api/private-mech-release"] };

const base = "https://nbyrielaeviobdatqkwq.supabase.co/rest/v1/";
const table = "amplifi_private_mech_connections";
const metadata = "id,release_version,created_at,expires_at,revoked_at";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const digest = (token) => createHash("sha256").update(token).digest("hex");

function json(value, status = 200, extraHeaders = {}) {
  return Response.json(value, {
    status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", ...extraHeaders },
  });
}

async function query(path, filters, options = {}) {
  const response = await fetch(base + path + "?" + new URLSearchParams(filters), {
    ...options,
    headers: {
      apikey: process.env.AMPLIFI_SUPABASE_SECRET_KEY,
      "Content-Type": "application/json",
      ...options.headers,
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error("Storage request failed");
  return response.json();
}

const unauthorized = () => json({ error: "A valid private Mech credential is required." }, 401,
  { "WWW-Authenticate": 'Bearer realm="AmpliFi private Mech"' });

async function readRelease(request) {
  if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
  const token = /^Bearer (amfi_[A-Za-z0-9_-]{43})$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return unauthorized();
  const [row] = await query(table, {
    token_hash: `eq.${digest(token)}`,
    revoked_at: "is.null",
    expires_at: `gt.${new Date().toISOString()}`,
    select: "mech_id,release_version,snapshot",
    limit: "1",
  });
  if (!row) return unauthorized();
  return json({ mechId: row.mech_id, version: row.release_version, release: row.snapshot });
}

function releasePayload(release) {
  const fields = ["schema", "name", "purpose", "capabilities", "criteria", "data", "boundaries",
    "tests", "published", "visibility"];
  return {
    ...Object.fromEntries(fields.map(key => [key, release[key]])),
    operator: release.operator?.name,
    assets: (release.assets ?? []).map(asset => ({
      title: asset.title, type: asset.type, domain: asset.domain,
      content: asset.content, version: asset.version,
    })),
  };
}

async function manageConnections(request, url) {
  if (!["GET", "POST", "DELETE"].includes(request.method)) {
    return json({ error: "Method not allowed." }, 405, { Allow: "GET, POST, DELETE" });
  }
  if (request.method !== "GET" && (request.headers.get("origin") !== url.origin ||
      !request.headers.get("content-type")?.startsWith("application/json"))) {
    return json({ error: "Invalid request origin or format." }, 403);
  }
  const user = await getUser();
  if (!user?.id) return json({ error: "Sign in to manage connections." }, 401);
  const owner = `eq.${user.id}`;

  if (request.method === "DELETE") {
    const body = await request.json().catch(() => null);
    if (typeof body?.id !== "string" || !uuid.test(body.id)) return json({ error: "Invalid connection." }, 400);
    const [row] = await query(table, { account_id: owner, id: `eq.${body.id}`, select: metadata }, {
      method: "PATCH", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ revoked_at: new Date().toISOString() }),
    });
    return row ? json({ connection: row }) : json({ error: "Connection not found." }, 404);
  }

  const data = request.method === "GET"
    ? { mechId: url.searchParams.get("mechId"), version: Number(url.searchParams.get("version")) }
    : await request.json().catch(() => null);
  if (typeof data?.mechId !== "string" || !uuid.test(data.mechId) ||
      !Number.isSafeInteger(data.version) || data.version < 1 || data.version > 2147483647) {
    return json({ error: "Invalid Mech release." }, 400);
  }

  if (request.method === "GET") {
    const connections = await query(table, {
      account_id: owner, mech_id: `eq.${data.mechId}`, release_version: `eq.${data.version}`,
      select: metadata, order: "created_at.desc", limit: "100",
    });
    return json({ connections });
  }

  const [row] = await query("amplifi_account_data", { account_id: owner, select: "workspace" });
  const mech = row?.workspace?.mechs?.find(item => item.id === data.mechId);
  const release = mech?.release?.version === data.version
    ? mech.release : mech?.history?.find(item => item.version === data.version);
  if (!release || release.visibility !== "Private") {
    return json({ error: "A saved private Mech release is required." }, 404);
  }

  const token = "amfi_" + randomBytes(32).toString("base64url");
  const [connection] = await query(table, { select: metadata }, {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      account_id: user.id, mech_id: data.mechId, release_version: data.version,
      token_hash: digest(token), snapshot: releasePayload(release),
    }),
  });
  return json({ connection, token }, 201);
}

export default async function handler(request) {
  try {
    const url = new URL(request.url);
    if (url.pathname === "/api/private-mech-release") return await readRelease(request);
    if (url.pathname === "/api/mech-connections") return await manageConnections(request, url);
    return json({ error: "Not found." }, 404);
  } catch {
    return json({ error: "Private connection storage is temporarily unavailable." }, 503);
  }
}
