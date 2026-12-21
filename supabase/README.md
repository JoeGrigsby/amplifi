# Amplifi development database

Decision: use a dedicated Supabase Free project for development, with fictional data only. No paid plan or production project is authorized by this change.

1. Create a free Supabase project and apply migrations/001_initial.sql in its SQL editor.
2. Configure Netlify development/preview environment variables SUPABASE_URL and SUPABASE_ANON_KEY; never commit credentials. Keep SUPABASE_SERVICE_ROLE_KEY server-only if needed later.
3. Integrate Supabase Auth (including Google OAuth after provider setup) before migrating browser-local Studio data. Existing Netlify Identity accounts are not automatically migrated.
4. Test ownership isolation with two distinct authenticated users and verify anonymous catalog access exposes only public listing fields. Enterprise access is denied until organization membership and licensing policies are implemented.
5. Implement authenticated server-side deployment with validation, version allocation and safe listing metadata. Then implement licensed execution and REST/MCP adapters against the same service. Do not expose expertise snapshots or allow external execution before authorization is tested.

Current status: schema foundation only; not provisioned, applied, tested or connected to the Studio. The local prototype remains unchanged by this migration. Marketplace catalog currently includes historical public releases; before production, add active-release selection and withdrawal semantics. Enterprise membership, licensing, usage accounting, document storage and vector search are later migrations. No automatic production deployment.
