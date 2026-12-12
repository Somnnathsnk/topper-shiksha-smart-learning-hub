# Topper Shiksha · Smart Learning Hub

An independent EdTech portfolio demonstration inspired by Topper Shiksha’s activity-led learning programs in Bengaluru. It is unaffiliated with the company and uses fictional courses, learners, staff and testimonials.

Learning records are often split between class schedules, attendance registers and assessment tools. This project brings those jobs into one role-based workspace for students, guardians, trainers and administrators.

## Run locally

Use Node.js 22.19 or newer and npm. In Windows PowerShell, substitute `npm.cmd` for `npm` if script execution is restricted.

```sh
npm ci
node scripts/setup.mjs
node scripts/dev-local.mjs
```

- Web app at http://localhost:3200
- API health and payment mode at http://localhost:4200/api/health

Development automatically seeds its data store the first time it starts. To seed explicitly, run `npm run seed` before starting the server. Stop the server before seeding locally. The fallback data lives at `backend/.data/hub.json`. To use MongoDB, set `MONGO_URI=mongodb://127.0.0.1:27017/learning_hub` and make the database available before starting. For containerized development, use `docker compose up --build`.

## Demo accounts

| Role | Email |
|---|---|
| Administrator | admin@example.com |
| Trainer | trainer@example.com |
| Parent | parent@example.com |
| Student | student@example.com |

The development-only password for all four is `Demo@12345`. The login screen has one-click development sign-in. Enter fictional information throughout the demo.

## Features

- Public site with course catalog, pricing, search, category and age filters, sorting, pagination, demo bookings and inquiry forms.
- Guardian-led learner registration and consent, profile editing, password resets, cookie sessions and four role dashboards.
- Assignment submissions, timed quizzes, manual feedback, progress and PDF completion certificates.
- Trainer tools for assigned courses, lesson editing, class scheduling, attendance and notifications.
- Parent access to linked learners, reports, payment receipts and class activity.
- Batch attendance marking with role-scoped rosters, audited corrections, calendar views, a batch matrix and CSV reports.
- Admin course administration, trainer creation, booking and inquiry status management, enrollment and reports.
- Razorpay test checkout with server-side verification or clearly labeled simulated checkout.

## Configuration

| Variable | Purpose |
|---|---|
| PORT | API listening port. Defaults to 4000. |
| WEB_ORIGIN | Exact web origin for cookie requests. Defaults to http://localhost:3200. |
| PUBLIC_DEMO | Sets up a fictional read-only hosted snapshot when true. Defaults to false. |
| TRUST_PROXY_HOPS | Trusted proxy hop count. Defaults to zero outside a configured reverse proxy. |
| API_ORIGIN | Internal API origin passed to the Next.js process. Defaults to http://127.0.0.1:4000. |
| MONGO_URI | MongoDB connection string. Required for production API process. |
| JWT_SECRET | Cryptographically random signing secret, at least 32 characters in production. Development generates an ephemeral key if unset. |
| RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET | Razorpay test-mode keys. Use a test account with automatic capture. |
| SMTP_URL / SMTP_FROM | SMTP transport and sender. Development can display a reset-link preview without SMTP. |
| DATA_FILE | Optional separate local JSON file for development or CI. |

## Verification

```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

Use a dedicated local data file when running browser tests. Start both production processes with `npm run start -w frontend` and `npm run start -w backend`, setting `NODE_ENV=production` on the API process. Configure HTTPS, the exact external origin, Mongo, a persistent signing secret and SMTP before using production mode. Provision the first production admin through a separately reviewed deployment procedure. The Docker Compose file is for local demonstration.

## Hosted portfolio

[Open the live demo](https://topper-shiksha-smart-learning-hub.onrender.com/) or go straight to [demo login](https://topper-shiksha-smart-learning-hub.onrender.com/login) and choose a role.

The live frontend and API run together on Render with read-only fictional records loaded into memory. Registration, payments, and data changes are disabled. See the [deployment instructions](DEPLOYMENT.md) for configuration and the Atlas-backed setup.

```mermaid
flowchart LR
  Browser --> NextJS["Next.js frontend"]
  NextJS -->|API rewrite| Express["Express API"]
  Express --> MongoDB["MongoDB / Atlas"]
  Express --> PDF["PDF generation"]
```

## Architecture and API

Next.js App Router, React, TypeScript, Tailwind, Lucide, Framer Motion, React Hook Form, Zod and Recharts form the web layer. Express handles validation and authorization. The API uses a MongoDB/Mongoose store when configured and otherwise persists to a local development file. Razorpay, SMTP and PDFKit handle checkout, reset mail and PDF documents.

- [System architecture](docs/SYSTEM-ARCHITECTURE.md)
- [Database design and relationships](docs/DATABASE-DESIGN.md)
- [REST API and examples](docs/API-DOCUMENTATION.md)
- [UI and UX](docs/UI-UX-DESIGN.md)
- [Project workflows](docs/PROJECT-WORKFLOW.md)
- [Interview preparation](docs/INTERVIEW-PREPARATION.md)
- [Five-minute demonstration](docs/DEMO-PRESENTATION.md)

## Known limitations

This demo uses a single-writer aggregate store. The full per-entity MongoDB collection architecture, media uploads, a public leaderboard, website CMS, complete CRUD across every administration module, and multi-instance deployment are outside the implemented scope. Trainer resources are text-based, and course configuration is edited as JSON. Razorpay uses capture verification with the provider during confirmation. A production integration still needs webhook reconciliation, refund handling, payment recovery, and operational privacy and account-management controls.

## Attendance preview

This screenshot was captured with isolated fictional browser-test records.

![Attendance management dashboard example](docs/media/attendance-demo.webp)
