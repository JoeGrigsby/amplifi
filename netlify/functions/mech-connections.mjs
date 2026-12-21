import { createHash, randomBytes } from "node:crypto";
import { getUser } from "@netlify/identity";

export const config = { path: ["/api/mech-connections", "/api/private-mech-release", "/mcp"] };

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

async function authorizedRelease(request) {
  const token = /^Bearer (amfi_[A-Za-z0-9_-]{43})$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;
  const [row] = await query(table, {
    token_hash: `eq.${digest(token)}`,
    revoked_at: "is.null",
    expires_at: `gt.${new Date().toISOString()}`,
    select: "mech_id,release_version,snapshot",
    limit: "1",
  });
  return row ? { mechId: row.mech_id, version: row.release_version, release: row.snapshot } : null;
}

async function readRelease(request) {
  if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
  const release = await authorizedRelease(request);
  return release ? json(release) : unauthorized();
}

const protocolVersions = ["2025-11-25", "2025-06-18", "2025-03-26"];
const releaseTool = {
  name: "get_mech_release",
  description: "Read the private AmpliFi Mech release pinned to this connection. Use its expertise, workflow, and boundaries when advising the user.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
};

const rpcError = (id, code, message, status = 200) =>
  json({ jsonrpc: "2.0", id, error: { code, message } }, status);

async function handleMcp(request, url) {
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin && origin !== "https://claude.ai") {
    return json({ error: "Origin not allowed." }, 403);
  }
  const release = await authorizedRelease(request);
  if (!release) return unauthorized();
  if (request.method !== "POST") return json({ error: "Use Streamable HTTP POST." }, 405, { Allow: "POST" });
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return json({ error: "Expected application/json." }, 415);
  }

  const raw = await request.text();
  if (raw.length > 65536) return json({ error: "MCP request too large." }, 413);
  let message;
  try { message = JSON.parse(raw); } catch { return rpcError(null, -32700, "Parse error", 400); }
  if (message?.jsonrpc !== "2.0" || typeof message.method !== "string" ||
      (message.id !== undefined && typeof message.id !== "string" && !Number.isSafeInteger(message.id))) {
    return rpcError(null, -32600, "Invalid request", 400);
  }
  const { id, method, params } = message;
  const headerVersion = request.headers.get("mcp-protocol-version");
  if (headerVersion && !protocolVersions.includes(headerVersion)) {
    return rpcError(id ?? null, -32600, "Unsupported MCP protocol version", 400);
  }
  if (id === undefined) return new Response(null, { status: 202, headers: { "Cache-Control": "no-store" } });

  let result;
  switch (method) {
    case "initialize": {
      if (typeof params?.protocolVersion !== "string") return rpcError(id, -32602, "Protocol version is required");
      const protocolVersion = protocolVersions.includes(params.protocolVersion) ? params.protocolVersion : protocolVersions[0];
      result = {
        protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "AmpliFi", version: "1.0.0" },
        instructions: "Use get_mech_release to load the connected operator's expertise for the user's task.",
      };
      break;
    }
    case "ping":
      result = {};
      break;
    case "tools/list":
      result = { tools: [releaseTool] };
      break;
    case "tools/call": {
      const args = params?.arguments;
      if (params?.name !== releaseTool.name || (args !== undefined &&
          (args === null || typeof args !== "object" || Array.isArray(args) || Object.keys(args).length))) {
        return rpcError(id, -32602, "Expected get_mech_release with no arguments");
      }
      result = { content: [{ type: "text", text: JSON.stringify(release) }] };
      break;
    }
    default:
      return rpcError(id, -32601, "Method not found");
  }
  return json({ jsonrpc: "2.0", id, result });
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
    if (url.pathname === "/mcp") return await handleMcp(request, url);
    if (url.pathname === "/api/private-mech-release") return await readRelease(request);
    if (url.pathname === "/api/mech-connections") return await manageConnections(request, url);
    return json({ error: "Not found." }, 404);
  } catch {
    return json({ error: "Private connection storage is temporarily unavailable." }, 503);
  }
}
