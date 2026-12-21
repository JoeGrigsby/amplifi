import { admin, getUser } from "@netlify/identity";

export const config = { path: ["/admin", "/admin/"] };

const PAGE_SIZE = 25;
const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => escapes[character]);

function page(heading, body, status = 200) {
  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Admin | AmpliFi</title>
  <link rel="stylesheet" href="/operator/account.css">
  <style>
    main { max-width: 1050px; }
    nav { display: flex; flex-wrap: wrap; gap: 16px; }
    .accounts { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th, td { padding: 12px; border-bottom: 1px solid #ddd; overflow-wrap: anywhere; }
    th { background: #f5f5f5; }
  </style>
</head>
<body>
  <header>
    <a href="/"><img src="/media/af_logo.webp" width="83" alt="AmpliFi home"></a>
    <nav aria-label="Operator navigation">
      <a href="/amplifi_studio">View Dashboard</a>
      <a href="/operator/">Manage Profile</a>
      <a href="/admin" aria-current="page">Admin</a>
    </nav>
  </header>
  <main>
    <h1>${heading}</h1>
    ${body}
  </main>
</body>
</html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export default async function handler(request) {
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
  }

  try {
    const operator = await getUser();
    if (!operator) {
      return page("Sign in to AmpliFi", '<p><a href="/operator/?mode=signin">Sign in</a> with your administrator account.</p>', 401);
    }
    if (!operator.roles?.includes("platform_admin")) {
      return page("Admin access required", "<p>This view is available to AmpliFi platform administrators.</p>", 403);
    }

    const requestedPage = Number(new URL(request.url).searchParams.get("page") ?? 1);
    if (!Number.isSafeInteger(requestedPage) || requestedPage < 1) {
      return page("Invalid page", '<p><a href="/admin">Return to Admin</a></p>', 400);
    }

    const accounts = await admin.listUsers({ page: requestedPage, perPage: PAGE_SIZE });
    const rows = accounts.map((account) => `<tr>
      <td>${escapeHtml(account.userMetadata?.full_name || "—")}</td>
      <td>${escapeHtml(account.email || "—")}</td>
      <td>${escapeHtml(account.roles?.join(", ") || "—")}</td>
    </tr>`).join("");
    const previous = requestedPage > 1 ? `<a href="/admin?page=${requestedPage - 1}">Previous</a>` : "";
    const next = accounts.length === PAGE_SIZE ? `<a href="/admin?page=${requestedPage + 1}">Next</a>` : "";

    return page("Admin", `<h2>AmpliFi accounts</h2>
    <p>Review registered accounts and their assigned roles.</p>
    <div class="accounts">
      <table aria-label="AmpliFi accounts">
        <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Roles</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="3">No accounts on this page.</td></tr>'}</tbody>
      </table>
    </div>
    <nav class="actions" aria-label="Account pages">${previous}<span>Page ${requestedPage}</span>${next}</nav>`);
  } catch {
    return page("Admin temporarily unavailable", '<p>Try opening <a href="/admin">Admin</a> again.</p>', 503);
  }
}
