# Deployment

## Architecture

```mermaid
flowchart LR
  Visitor -->|HTTPS| Vercel[Next.js on Vercel]
  Vercel -->|Same-origin browser API rewrite to HTTPS| Render[Express on Render]
  Render -->|TLS| Atlas[(MongoDB Atlas)]
  GitHub[Private GitHub repository] --> CI[Lint, types, tests, build]
  CI --> Render
  GitHub --> Vercel
```

The public portfolio runs in read-only demo mode with fictional records. The Express app loads a dedicated MongoDB snapshot in the `topper_shiksha_demo` database under the record ID `public-demo-v1`. It refuses to serve a demo snapshot without the expected fixture marker. The application uses a serialized single-writer store. Use one backend replica for this architecture. No uploads are stored, and PDF downloads are generated in memory.

## GitHub

Use the approved private repository under `Somnnathsnk`. Run `gh auth login --hostname github.com --git-protocol https --web` through GitHub’s browser flow. Then verify `gh api user --jq .login` before creating the repository. An authorized publisher can use `gh repo create Somnnathsnk/topper-shiksha-smart-learning-hub --private --source . --remote origin --push` after committing and checking the destination. A different account may need explicit GitHub permissions.

## MongoDB Atlas

1. Sign in to Atlas and create a free cluster if capacity is available in your account. Choose a region close to the Render service.
2. Create a dedicated database user restricted to `readWrite` on `topper_shiksha_demo`. Use a generated password and store it privately.
3. Add the Render service’s documented outbound IP ranges to the Atlas IP access list. Keep the allowlist scoped to those ranges.
4. Copy the Atlas SRV string into Render’s `MONGO_URI` secret input. Never place it in Git or a public frontend variable.
5. The public API seeds the fictional snapshot on initial startup. The existing model is keyed by the MongoDB document identifier, so there is no additional migration or index to run for this storage model.

## Render API

1. Connect the private GitHub repository to Render and create a Blueprint using the root `render.yaml`. Review the displayed plan before creating it.
2. Enter `MONGO_URI` directly in the Render dashboard. The Blueprint generates `JWT_SECRET` privately.
3. Set `WEB_ORIGIN` to the exact HTTPS origin of the intended Vercel project, with no trailing slash. If the frontend name is not assigned yet, use an HTTPS placeholder under the reserved `example.com` domain for the initial database and API health check. Replace it before testing browser login.
4. Deploy and verify `GET /api/health` on the Render HTTPS service. Public demo should report `status: ok`, `publicDemo: true`, and `payments: unavailable`. Check Render logs for startup errors without printing configuration values.

## Vercel frontend

1. Import the private GitHub repository, select Next.js, and set **Root Directory** to `frontend`. Allow build access to files outside the root for the workspace lockfile.
2. Use the npm workspace install detected by Vercel. Use the default Next.js build, or gate the production build with `npm run lint && npm run typecheck && npm test && npm run build` from the repository root when customizing the project command. Keep the Next.js output directory on its default.
3. Set the server-side build variable `API_ORIGIN` to the exact Render HTTPS origin. Redeploy after changing it because the rewrite is compiled into the build.
4. Copy the canonical Vercel HTTPS origin to Render’s `WEB_ORIGIN`. Keep one canonical origin for sign-in. Preview deployment URLs do not automatically gain write access.

The browser calls same-origin `/api`. Express checks the exact browser origin before mutations and uses HTTP-only, Secure, SameSite=Lax cookies on hosted production. Keep Render’s `TRUST_PROXY_HOPS` at the configured trusted hop count. Never enable permissive credentialed CORS to fix login failures.

## Environment and commands

If you deployed this repository as a single Docker web service on Render, use
the root Dockerfile without a Docker Command override. The production stage
starts Next.js on Render's `PORT` and binds Express to loopback port 4000.
`RENDER_EXTERNAL_URL` supplies the public HTTPS origin unless you set
`WEB_ORIGIN` explicitly. Set `MONGO_URI` and `JWT_SECRET` at runtime, and use
`/api/health` as the health check. The local Docker Compose configuration
selects the development stage.

For a read-only public demo without Atlas, set `PUBLIC_DEMO_MEMORY=true`
alongside `PUBLIC_DEMO=true` and leave `MONGO_URI` unset. The API seeds only
fictional data at startup and blocks mutations. The datastore is recreated
on restart. To return to Atlas, remove `PUBLIC_DEMO_MEMORY` before setting
`MONGO_URI`.

| Setting | Location | Purpose |
| --- | --- | --- |
| `MONGO_URI` | Render secret | Atlas connection string |
| `JWT_SECRET` | Render secret | At least 32 characters for cookie signing |
| `WEB_ORIGIN` | Render | Exact public frontend HTTPS origin |
| `PUBLIC_DEMO=true` | Render | Enables fictional quick sign-in and blocks writes across the public demo |
| `TRUST_PROXY_HOPS=1` | Render | Trusted proxy hops for rate limiting |
| `API_ORIGIN` | Vercel | Bare HTTPS origin of the API |
| `NODE_ENV=production` | Render | Enables secure cookies and required production database settings |
| `PORT` | Render-provided | API listener port |

Leave SMTP and Razorpay secrets unset in the public deployment. For private non-demo test environments, the API accepts Razorpay test credentials. Keep the production JWT secret and Mongo URI out of Vercel. Use the Render-generated JWT secret, or generate a private replacement using a password manager and paste it directly into Render.

Local setup uses `npm ci`, `node scripts/setup.mjs` and `node scripts/dev-local.mjs`. CI runs `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.

## Verify before sharing

- Open the canonical HTTPS URL and test the homepage, catalog, course detail, login and a direct dashboard page refresh.
- Sign in using each role on the login screen. Check dashboard scope, attendance views, and mobile navigation.
- Confirm unauthorized API access is rejected and the hosted demonstration refuses mutations, payments, resets and inquiry submissions.
- Review browser errors and verify a healthy app after any cold start. For mutation testing, run the local or isolated browser suites with fictional data rather than the shared read-only site.
- Share the verified canonical frontend URL with HR, with instructions to select a role on the login screen. GitHub source access remains private unless explicitly shared.

## Operations

After the private remote is configured, update main with `git switch main` and `git pull --ff-only`. Stage the reviewed files with `git add -- <paths>`, commit with `git commit -m "<summary>"`, and push with `git push origin main` after local checks pass. Render uses Blueprint deployments after checks pass. Use Vercel’s deployment build and protect the main branch when available for the repository plan. A Render free service can sleep when idle, and Atlas or Vercel free tiers may cap resources. Review account quotas before selecting any plan. Nothing here requires buying a paid service.

For an unavailable service, check Render runtime logs, the Atlas user and allowlist, then the Vercel rewrite origin. A login 403 can indicate an exact-origin mismatch. A build-time origin error indicates a missing or malformed `API_ORIGIN`. Roll back using the hosting dashboard’s previous successful deployment. This does not roll back database data. Preserve the Atlas snapshot and use a newly reviewed recovery procedure if persistent data needs repair.

## References

- [GitHub CLI browser authentication](https://cli.github.com/manual/gh_auth_login)
- [Render Blueprint specification](https://render.com/docs/blueprint-spec)
- [Render free instance limits](https://render.com/docs/free)
- [Atlas IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
- [Vercel monorepo setup](https://vercel.com/docs/monorepos)
