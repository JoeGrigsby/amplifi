import { getUser } from "@netlify/identity";

export const config = { path: ["/api/operator-profile", "/api/studio-workspace"] };

const headers = { "Cache-Control": "private, no-store" };
const json = (data, status = 200) => Response.json(data, { headers, status });
const fields = { full_name: 100, headline: 120, expertise: 240, background: 1200, website: 400 };
const collections = ["operators", "assets", "mechs", "licenses", "workspaces"];

function validProfile(profile) {
  return profile && typeof profile === "object" &&
    Object.entries(fields).every(([key, limit]) =>
      typeof profile[key] === "string" && profile[key].length <= limit);
}

function validWorkspace(workspace) {
  return workspace && collections.every(key => Array.isArray(workspace[key])) &&
    (workspace.active === null || typeof workspace.active === "string") &&
    ["operators", "assets", "mechs", "licenses"].every(key => workspace[key].every(
      value => value && typeof value === "object" && !Array.isArray(value))) &&
    workspace.workspaces.every(value => typeof value === "string") &&
    (workspace.deployments === undefined || Array.isArray(workspace.deployments));
}

export default async function accountData(request) {
  const url = new URL(request.url);
  if (!["GET", "PUT"].includes(request.method)) return json({ error: "Method not allowed." }, 405);
  if (request.method === "PUT" && (request.headers.get("origin") !== url.origin ||
      !request.headers.get("content-type")?.startsWith("application/json"))) {
    return json({ error: "Invalid request origin or format." }, 403);
  }

  try {
    const user = await getUser();
    if (!user?.id) return json({ error: "Sign in to save your AmpliFi data." }, 401);
    const key = process.env.AMPLIFI_SUPABASE_SECRET_KEY;
    if (!key) return json({ error: "Supabase storage is unavailable." }, 503);

    const table = "https://nbyrielaeviobdatqkwq.supabase.co/rest/v1/amplifi_account_data";
    const workspaceRequest = url.pathname === "/api/studio-workspace";
    const select = workspaceRequest ? "workspace,workspace_revision" : "profile";
    const account = new URL(table);
    account.search = new URLSearchParams({ account_id: `eq.${user.id}`, select });
    const databaseHeaders = { apikey: key, "Content-Type": "application/json" };
    const query = (target, options = {}) => fetch(target, {
      ...options, headers: { ...databaseHeaders, ...options.headers }, signal: AbortSignal.timeout(8000),
    });

    if (request.method === "GET") {
      const response = await query(account);
      if (!response.ok) throw Error("Read failed");
      const [row] = await response.json();
      return json(workspaceRequest
        ? { workspace: row?.workspace ?? null, revision: row?.workspace_revision ?? 0 }
        : { profile: row?.profile ?? null });
    }

    const text = await request.text();
    if (new TextEncoder().encode(text).length > 2_000_000) return json({ error: "This workspace is too large to save." }, 413);
    let data;
    try { data = JSON.parse(text); } catch { return json({ error: "Invalid JSON." }, 400); }
    if (!data || typeof data !== "object") return json({ error: "Invalid data." }, 400);

    let update;
    if (workspaceRequest) {
      if (!validWorkspace(data.workspace) || !Number.isInteger(data.revision) ||
          data.revision < 0 || data.revision >= 2147483647) return json({ error: "Invalid workspace." }, 400);
      account.searchParams.set("workspace_revision", `eq.${data.revision}`);
      update = { workspace: data.workspace, workspace_revision: data.revision + 1 };
    } else {
      const profile = data.profile;
      if (!profile || typeof profile.complete !== "boolean" || !validProfile(profile.values) ||
          (profile.draft != null && !validProfile(profile.draft)) ||
          (profile.complete && (!["full_name", "headline", "expertise"].every(key => profile.values[key].trim()) ||
            (profile.values.website && !/^https?:\/\//i.test(profile.values.website))))) {
        return json({ error: "Invalid operator profile." }, 400);
      }
      update = { profile: { complete: profile.complete, values: Object.fromEntries(
        Object.keys(fields).map(key => [key, profile.values[key]])), draft: profile.draft ?? null } };
    }

    const create = await query(table + "?on_conflict=account_id", {
      method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ account_id: user.id }),
    });
    if (!create.ok) throw Error("Initialization failed");
    const write = await query(account, {
      method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(update),
    });
    if (!write.ok) throw Error("Write failed");
    const [row] = await write.json();
    if (!row) return json({ error: "This workspace changed in another tab. Reload before making more edits." }, 409);
    return json(workspaceRequest ? { revision: row.workspace_revision } : { profile: row.profile });
  } catch {
    return json({ error: "Supabase storage is temporarily unavailable." }, 503);
  }
}
