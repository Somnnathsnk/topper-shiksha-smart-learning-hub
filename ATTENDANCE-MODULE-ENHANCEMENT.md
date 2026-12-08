# Attendance module enhancement

Open the existing [Smart Learning Hub dashboard](http://localhost:3200/dashboard), sign in with the appropriate development role, and select **Attendance**. Trainers and administrators can also open a roster directly from **Live Classes**.

## Views and permissions

| View | Purpose |
| --- | --- |
| Overview | Today’s counts, recorded attendance rate, weekly and monthly trends, batch and course comparisons, upcoming marking actions and threshold-based attention |
| Mark attendance | Date, course, batch and session selection, one-click statuses, remarks, individual and bulk changes, live completion and confirmed submission |
| Daily and Calendar | Daily schedules and records, month/week/day navigation, status legend and a date drawer |
| Learners | Identity, enrollments, batch membership, rate, monthly trend, course comparison and history |
| Batches | Batch comparison and a scrollable matrix with a sticky learner column and session pagination |
| History | Search, sorting, status filters, record details, authorized correction and staff audit trail |
| Reports | Date, learner, course, batch and trainer filters, group comparisons, CSV and browser print/PDF |
| Settings | Administrator-configured attention threshold, initially unset |

Trainers can view and mark assigned courses. Administrators can mark and correct across courses. Learners and guardians have read-only access to their own or linked attendance. Access checks run on the server. In-app notices for absent or late records are linked to the learner and do not send external messages.

## Marking a batch

1. Open **Mark attendance**, then choose the course, batch and scheduled class.
2. Select **Mark all present** and change only the exceptions. Individual options are Present, Absent, Late and Excused leave.
3. Select **Submit attendance** and review the confirmation. Any unmarked learners remain unmarked. Corrections to saved records require a reason.
4. Select **Confirm and save**. A failed request retains the draft. A concurrent edit requires reloading the session before submitting again.

The browser keeps edits while switching attendance subtabs. Changing the selected class asks before discarding edits. Drafts are not persisted across browser reloads.

## Attendance calculations

Attendance rate is **(present + late) ÷ (present + late + absent)**, rounded to the nearest whole percent. Excused leave and unmarked sessions are excluded from the rate. Coverage appears separately as marked learners out of the eligible roster. When no eligible outcome has been recorded, the UI displays a dash. The calendar distinguishes unscheduled dates and does not infer an absence from a weekend.

The scheduled class defines the date and batch. Dates and times use Asia/Kolkata. Learners who enrolled after a session started are excluded from its eligible roster. Saved historical marks are retained even when a learner is no longer present in the current roster. The store has no dated batch-transfer history to reconstruct unmarked rosters retroactively.

## Backend and compatibility

- `GET /api/attendance` returns authorized courses, sessions, rosters, records, and staff-only recent audit entries.
- `PUT /api/attendance/sessions/:id` validates the roster and commits the batch through one serialized store operation. A session revision prevents stale writes. Identical retries make no new records or audit events.
- `PATCH /api/attendance/settings` sets or clears the administrator’s low-attendance threshold.
- `POST /api/teaching/attendance` remains available to existing clients.
- Existing records are read without a migration. New writes add the session date, batch, marker and timestamps. Corrections append to the existing audit stream. The existing single-writer store remains the transactional boundary.

## Files and reusable UI

- Backend: `backend/attendance.mjs`, `backend/app.mjs`, `backend/app.test.mjs`.
- Frontend: `frontend/app/attendance.css`, `frontend/app/layout.tsx`, `frontend/ui/dashboard.tsx`, `frontend/ui/attendance.tsx`, `frontend/ui/attendance-data.ts`, `frontend/ui/attendance-marking.tsx`, `frontend/ui/attendance-views.tsx`, `frontend/ui/data-table.tsx`.
- Verification: `scripts/verify-attendance.mjs`, `scripts/verify-ui.mjs`.

Shared attendance components include the marking roster, labeled status badge, filters, distributions, trend chart, session list, calendar, record drawer, batch matrix, and sortable data table. Controls have visible focus styles, text as well as color cues, and accessible labels. Native dialogs provide keyboard focus and Escape handling. Narrow screens use stacked learner cards and internal scrolling for matrices and tables.

## Run and verify

```sh
npm ci
node scripts/setup.mjs
node scripts/dev-local.mjs
```

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Run `node scripts/verify-attendance.mjs` against the running port-3200 frontend. The browser test uses an isolated in-memory API and 30 synthetic learners so test writes never change development records. Set `PLAYWRIGHT_CHANNEL=msedge` to use a locally installed Edge browser.

Lint, TypeScript, all eight backend tests and the production build passed. The Edge attendance audit passed at 360, 390, 768, 1024, 1440 and 1920 px. In the isolated 390 px run, the 30-learner marking flow took 1.7 seconds from bulk marking through a confirmed retry, including two exceptions and a simulated failed request. The audit also verified a correction with a reason, scoped history, calendar details, the contents of a filtered CSV, and administrator settings. Separate calculation checks covered the rate denominator and an IST date boundary.

Before screenshot: `.data/before-attendance.png`. Redesigned views and the sample filtered CSV are saved in `.data/attendance-review/`.

## Remaining limitations

The app does not yet offer formal leave approvals, a holiday registry editor, attendance check-in capture, dated transfers, a persisted draft, or a separate correction-request approval process. The module recognizes holiday and cancellation flags if present on session records. It supports CSV and browser print/PDF. There is no native XLSX download. History and matrix pagination operate on the scoped records loaded in the browser. Formal WCAG certification was not part of this verification.
