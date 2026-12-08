# Product workflows

## Authentication

```mermaid
flowchart LR
 A[Guardian registers] --> B[Server validates and hashes password]
 B --> C[HTTP-only session cookie]
 C --> D[Guardian creates learner with consent]
 D --> E[Learner can sign in separately]
 C --> F[API checks a current role and record ownership]
 E --> F
```

## Enrollment and payment

```mermaid
flowchart LR
 A[Course detail] --> B[Choose learner and batch]
 B --> C[Create pending order]
 C --> D{Checkout mode}
 D --> E[Razorpay test checkout]
 D --> F[Local simulated checkout]
 E --> G[Verify HMAC and provider capture]
 F --> H[Confirm simulated payment]
 G --> I[Activate enrollment and record payment]
 H --> I
 I --> J[Open course player and receipt]
```

## Demo and learning

Pick a course, enter guardian details and choose an available slot. The booking returns a reference and appears in the admin booking queue. Once enrolled, the learner completes a lesson, uploads a text response to an assignment or submits a quiz. Trainers can grade and send feedback. A certificate is available once all course lessons are marked complete.
