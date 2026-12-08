# Database design

```mermaid
erDiagram
 USER ||--o{ USER : "guardian links learner"
 USER ||--o{ COURSE : "trainer teaches"
 COURSE ||--|{ LESSON : contains
 COURSE ||--|{ BATCH : schedules
 USER ||--o{ ENROLLMENT : joins
 COURSE ||--o{ ENROLLMENT : includes
 ENROLLMENT ||--o{ ORDER : reconciles
 COURSE ||--o{ BOOKING : introduces
 COURSE ||--o{ ASSIGNMENT : publishes
 ASSIGNMENT ||--o{ SUBMISSION : receives
 COURSE ||--o{ QUIZ : evaluates
 QUIZ ||--o{ ATTEMPT : receives
 COURSE ||--o{ CLASS : schedules
 CLASS ||--o{ ATTENDANCE : records
```

The current Mongoose model stores one logical Hub document with nested state. The application projects the state as a set of typed records with stable IDs and relationship checks. Serialized writes enforce unique emails, pending checkout and one enrollment per learner and course. Course lessons and batches are embedded. Certificate and progress report PDFs are derived from existing enrollment data. File-backed development uses the same logical shape.

A next migration would introduce indexed per-entity collections, database uniqueness constraints and transactions for enrollment, attempt creation and payment reconciliation. The current deployment needs one API writer.
