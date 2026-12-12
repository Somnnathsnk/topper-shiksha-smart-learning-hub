# Topper Shiksha production setup

Tenant mode uses a persistent MongoDB database. Bootstrap creates the first workspace with slug `topper-shiksha`, active status, Asia/Kolkata timezone, INR, and English. The project is independently developed.

## Database and cutover

1. In Atlas, verify the target cluster and create a database user restricted to the intended application database. Allow the bootstrap machine and the Render service to connect from their approved networks. Put the database name explicitly in the MongoDB connection string. Store the connection string in a private environment variable or ignored local `.env`.
2. If the chosen cluster contains existing records, take a database backup before importing, updating, or cleaning up. This release creates a new `tenant_workspaces` collection on the selected database. The legacy `hubs` collection is preserved. The `seedVersion` value `fictional-public-v1` identifies the existing public demo fixture. Review unmarked legacy records and map them to an organization before migrating them. Obtain approval before deleting any records.
3. Run `npm run bootstrap:tenants -w backend` in a private interactive terminal and enter the two administrator identities. The command prints the organization ID and each newly generated temporary password once. Save them to a password manager. The same email can be used for two distinct accounts because sign-in is scoped by organization slug. Rerunning with the same identities preserves the existing credentials.
4. Set `TENANT_MODE=true`, `PUBLIC_DEMO=false`, `PUBLIC_DEMO_MEMORY=false`, and `MONGO_URI` in the existing Render service. Set a private `JWT_SECRET` of at least 32 characters, `WEB_ORIGIN` to the exact public HTTPS URL, and the trusted proxy count to match the hosting topology. Configure `SMTP_URL` and `SMTP_FROM` if email password resets will be offered. Store secrets in Render environment settings.
5. Confirm the service build command installs dependencies and builds the frontend with the internal API origin. Keep the existing hosted launcher and `/api/health` health check. Deploy and verify that health reports `tenantMode: true`. Sign in as both administrators, verify that demo login is unavailable, and verify that a test record survives restarting the API. Confirm that organization users have access only to their own workspace.

## Sign-in and onboarding

- Platform Super Admin uses `/login?organization=platform`.
- Topper Shiksha Tenant Admin uses `/login?organization=topper-shiksha`.
- Change the temporary password immediately when prompted. The platform view manages organizations and provisions tenant administrators.
- Tenant administrators configure their organization in Settings, add trainers and learners under People, create courses and batches under Courses, and enroll learners under Enrollments. Assigning a trainer to a course grants that trainer access to its batches. A linked parent sees their child's records.
- Payments supports creating fee invoices and recording payments and refunds received outside the app. Online checkout is disabled in tenant mode.

## Verification and current limits

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. To include the real MongoDB integration test, set `TENANT_TEST_MONGO` to a loopback MongoDB port. The test creates a randomly named database, uses synthetic identities, and drops that database at the end. It does not use `MONGO_URI`.

The initial storage design keeps each organization in one MongoDB document and uses revision checks for concurrent updates. Plan a per-collection storage migration before organizations approach MongoDB's document size limit. MFA, automated backup scheduling, production email delivery verification, and migration of non-demo legacy records require additional work before using the platform for sensitive learner data.
