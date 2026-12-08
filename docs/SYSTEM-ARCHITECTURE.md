# System architecture

```mermaid
flowchart LR
 B[Browser] --> N[Next.js App Router]
 B -->|Same-origin API requests| N
 N -->|API rewrite| E[Express REST API]
 E --> A[Validation and role policy]
 A --> D[(MongoDB aggregate or development JSON file)]
 A --> R[Razorpay test]
 A --> S[SMTP or development preview]
 A --> P[PDFKit downloads]
```

The browser sends cookie-backed requests through the same-origin rewrite. Express validates exact Origin on writes, applies rate limits and checks the current account version on each protected request. Business operations mutate a serialized copy of the store and publish it after persistence succeeds. File mode uses atomic rename and is intended for a single process. The API uses versioned session claims so password reset and logout revoke existing credentials.
