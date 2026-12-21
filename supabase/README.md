# Amplifi development database

Decision: use a dedicated Supabase Free project for development, with fictional data only. No paid plan or production project is authorized by this change.

1. Create a free Supabase project and apply migrations/001_initial.sql in its SQL editor.
2. Configure Netlify development/preview environment variables SUPABASE_URL and SUPABASE_ANON_KEY; never commit credentials. Keep SUPABASE_SERVICE_ROLE_KEY server-only if needed later.
3. Integrate Supabase Auth (including Google OAuth after provider setup) before migrating browser-local Studio data. Existing Netlify Identity accounts are not automatically migrated.
4. Test ownership isolation with two distinct authenticated users and verify anonymous catalog access exposes only public listing fields. Enterprise access is denied until organization membership and licensing policies are implemented.
5. Implement authenticated server-side deployment with validation, version allocation and safe listing metadata. Then implement licensed execution and REST/MCP adapters against the same service. Do not expose expertise snapshots or allow external execution before authorization is tested.

Current status: schema foundation only; not provisioned, applied, tested or connected to the Studio. The local prototype remains unchanged by this migration. Marketplace catalog currently includes historical public releases; before production, add active-release selection and withdrawal semantics. Enterprise membership, licensing, usage accounting, document storage and vector search are later migrations. No automatic production deployment.

## Production account storage

The production site uses the AmpliFi Supabase project for operator profiles and Studio workspaces. Existing Netlify Identity accounts remain the sign-in authority. Migration 004 creates a private account table keyed by the verified Netlify Identity ID. Netlify's account-data function is the sole writer and uses a production-only server secret.

A workspace stores its related operators, expertise assets, Mechs, releases, and test activity together. A revision check prevents a stale tab from overwriting a newer workspace. Existing browser workspaces can be imported into an empty signed-in workspace using the Studio import action. The earlier normalized tables support a separate Supabase Auth design.

## Private REST connections

Migration 005 adds account-owned credentials for saved private Mech releases. The signed-in owner creates and revokes credentials from Mech Studio. A credential grants access to an immutable snapshot of one version, expires after 30 days, and is displayed only at issuance. The database stores only its hash.

Send `GET /api/private-mech-release` with an `Authorization: Bearer …` header. The response includes `mechId`, `version`, and `release`. The endpoint provides the Mech configuration and linked release assets so the client can run its own agent. Missing, expired, or revoked credentials return HTTP 401.

## Claude remote MCP

Add `https://supportamplifi.com/mcp` as a custom web connector in Claude. Choose **API key** with **Authorization: Bearer**, and enter the credential issued for the desired private release in Studio. Claude adds the Bearer prefix. The connector exposes the read-only `get_mech_release` tool and uses the same version pin, expiration, and revocation as the private REST endpoint. Use a personal connector when the Mech is private to one operator.
