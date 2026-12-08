# REST API

Routes are under `/api`. JSON mutations require the configured web Origin. Session login sets an HTTP-only cookie. Errors use an `error` string.

| Method | Path | Description |
|---|---|---|
| GET | /health | Service and payment modes |
| POST | /auth/register, /auth/login | Guardian signup or login |
| GET, PATCH | /auth/me | Current profile |
| POST | /auth/logout, /auth/forgot, /auth/reset | Session and password recovery |
| POST | /children | Guardian-linked learner registration |
| GET | /courses, /courses/:id | Catalog and public course detail |
| GET | /demo-slots | Upcoming allowed slots |
| POST | /demo-bookings, /inquiries | Booking and inquiry creation |
| GET | /dashboard | Account-scoped data |
| POST | /orders, /orders/:id/verify, /orders/:id/cancel | Enrollment checkout |
| POST | /progress/:id | Mark an enrolled lesson complete |
| POST | /quizzes/:id/start, /attempts/:id/submit | Timed assessments |
| POST | /assignments/:id/submit | Assignment response |
| GET | /certificates/:id, /receipts/:id, /reports/:id | PDF downloads |
| POST | /admin/trainers, /admin/courses | Trainer and course creation |
| PUT, DELETE | /admin/courses/:id | Course edit and archive |
| PATCH | /admin/users/:id, /admin/bookings/:id, /admin/inquiries/:id | Record statuses |
| POST | /teaching/:resource | Classes, assignments, quizzes, attendance and notices |
| PATCH | /teaching/:resource/:id/grade | Staff grading |

Catalog query parameters are `q`, `category`, `age`, `sort` (price or title), and `page`. Catalog pages contain up to six courses. A demo booking accepts courseId, name, email, phone, age and an ISO date from the slot endpoint. An order accepts studentId, courseId and batchId. Test checkout verification accepts paymentId and signature. The local simulator accepts an empty verification body.
