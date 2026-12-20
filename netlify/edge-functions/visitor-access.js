export const config = { path: "/*" };

export default function visitorAccess(request) {
  const password = Netlify.env.get("AMPLIFI_VISITOR_PASSWORD");
  const headers = { "Cache-Control": "private, no-store" };
  if (!password) {
    return new Response("Access is unavailable.", { status: 503, headers });
  }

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
