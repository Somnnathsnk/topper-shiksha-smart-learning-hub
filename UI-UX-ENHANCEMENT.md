# Topper Shiksha UI and UX enhancement

The redesign extends the existing Next.js application. The localhost workspace uses port 3200, the API uses 4200, and the browser accesses API routes through the frontend rewrite.

## Run the application

```sh
npm ci
node scripts/setup.mjs
node scripts/dev-local.mjs
```

Open http://localhost:3200. Use the development role buttons on the login screen to explore the dashboards. Stop any existing instance on those ports before starting a second one.

## Page inventory

| Area | Existing screens covered |
| --- | --- |
| Public | Home, Courses, Course Details, Programs, Summer Camps, About, Schools, Contact, Privacy, Terms and demo booking |
| Account | Login, Registration, Forgot Password, Reset Password and dashboard access |
| Student | Overview, My Courses, course player, Live Classes, Assignments, Quizzes, Projects, Learning Progress, Certificates, Leaderboard, Notifications, Profile and Settings |
| Parent | Overview, Children, My Courses, Attendance, Assignments, Quizzes, Learning Progress, Certificates, Payments, Notifications, Profile and Settings |
| Trainer | Overview, Courses and embedded lesson/batch editing, Live Classes, Attendance, Assignments, Assessments, Notifications, Profile and Settings |
| Administrator | Overview, People, Courses, Enrollments, Bookings, Live Classes, Attendance, Assignments, Assessments, Payments, Certificates, Inquiries, Notifications, Reports, Profile and Settings |
| Feedback states | Loading, route error, missing route, empty records and form feedback |

## Design and workflows

- Added a standalone role workspace with a navy sidebar, expandable navigation groups, mobile drawer, page search, notification popover and account menu.
- Rebuilt overviews with role-specific actions, backend-derived metrics, course resume and progress, activity charts, upcoming schedules and next actions.
- Added a parent learner switcher that scopes displayed progress, attendance, course classes, assessments and payment history. The API continues to enforce ownership.
- Filtered attendance learners by the scheduled class and its batch before submission.
- Added searchable, sortable and paginated admin tables with filters, status badges, and status editing.
- Added labeled fields for common course edits. Existing lesson and batch data remains editable as structured JSON within the course editor.
- Added a sticky enrollment summary, trainer identity, course thumbnails, password visibility control, and a homepage that reads featured courses from the current catalog.
- Kept the development simulator and existing authentication and authorization. No backend source files or database schemas were edited.

## Reusable components

WorkspaceShell, MetricCard, ProgressRing, workspace widget and shortcut wrappers, DataTable, StatusBadge, FeaturedCourses, and shared persistent theme state. The workspace drawer uses the native dialog for keyboard focus and Escape behavior.

## Performance and accessibility

Plus Jakarta Sans and Inter are served locally. The homepage hero uses Next.js image optimization and eager loading, while catalog imagery loads on demand. Workspace navigation has visible focus styles and accessible labels, and reduced-motion settings apply to both themes. No automated WCAG conformance audit or production performance benchmark was completed.

## Verification and screenshots

Run the existing checks with `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. With the app already started on port 3200, run `node scripts/verify-ui.mjs` after installing Playwright Chromium. On Windows, set `PLAYWRIGHT_CHANNEL=msedge` in the environment to use an installed Edge browser instead. The visual script exercises public pages, role navigation, booking, mobile drawers, dashboard search, and horizontal overflow at 360, 390, 768, 1024, 1440 and 1920 pixels.

Before screenshots are in `.data/before-home.png` and `.data/before-dashboard.png`. The visual script saves after screenshots in `.data/ui-review/`. These local review artifacts are excluded from Git.

The Edge visual audit passed for 16 public routes, all four workspace navigation menus, and the demo booking form. It checked 360, 390, 768, 1024, 1440 and 1920 px for the homepage, catalog, course detail, sign-in and all four overview pages. Lint, TypeScript, 7 backend tests and the production build passed. The existing Playwright reporter recorded three successful scenarios against the running port-3200 app. The Windows runner stalled during teardown and was stopped after the scenarios completed.

## Changed files

- App routes and styles: `frontend/app/layout.tsx`, `frontend/app/page.tsx`, `frontend/app/[page]/page.tsx`, `frontend/app/enhancement.css`, `frontend/app/not-found.tsx`, `frontend/app/error.tsx`.
- UI components: `frontend/ui/chrome.tsx`, `frontend/ui/flows.tsx`, `frontend/ui/catalog.tsx`, `frontend/ui/dashboard.tsx`, `frontend/ui/workspace-shell.tsx`, `frontend/ui/workspace-overview.tsx`, `frontend/ui/data-table.tsx`.
- Configuration and scripts: `frontend/package.json`, `package-lock.json`, `frontend/eslint.config.mjs`, `frontend/next.config.ts`, `frontend/tsconfig.json`, `.gitignore`, `scripts/dev-local.mjs`, `scripts/verify-ui.mjs`, `playwright.config.ts`.

## Remaining limitations

Existing records determine the information available. Assignments without due dates display their course, and course trainer summaries use existing names. The calendar shows scheduled classes in the next seven days. Existing category illustrations are reused for courses without a photo. Production payment credentials, SMTP, database deployment and formal accessibility certification are separate from this visual review.
