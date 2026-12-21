export const config = { path: "/*" };

// Identity handles authentication for these account endpoints, including
// bearer tokens on profile reads and updates. Site content still uses Basic auth.
const identityRequests = new Set([
  "GET /.netlify/identity/settings",
  "POST /.netlify/identity/signup",
  "POST /.netlify/identity/token",
  "POST /.netlify/identity/verify",
  "POST /.netlify/identity/recover",
  "POST /.netlify/identity/logout",
  "GET /.netlify/identity/user",
  "PUT /.netlify/identity/user",
]);

export default function visitorAccess(request) {
  const path = new URL(request.url).pathname;
  // The private release function authenticates its own bearer credential.
  if (request.method === "GET" && path === "/api/private-mech-release") return;
  if (path === "/mcp" && ["GET", "POST", "DELETE"].includes(request.method)) return;
  const password = Netlify.env.get("AMPLIFI_VISITOR_PASSWORD");
  const headers = { "Cache-Control": "private, no-store" };
  if (!password) {
    return new Response("Access is unavailable.", { status: 503, headers });
  }

  if (identityRequests.has(`${request.method} ${path}`)) return;

  const authorization = request.headers.get("authorization") ?? "";
  const credentials = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(authorization);
  if (credentials?.[1] === btoa("amplifi:" + password)) {
    return;
  }

  return new Response("Enter the AmpliFi preview credentials to continue.", {
    status: 401,
    headers: {
      ...headers,
      "WWW-Authenticate": 'Basic realm="AmpliFi private preview", charset="UTF-8"',
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
