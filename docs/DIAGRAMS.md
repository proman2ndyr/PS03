# Editable diagram sources

Open in a Mermaid-compatible Markdown viewer. Presentation images are in the diagrams folder. The SQL migrations are the definitive schema.

## Startup and request processing

```mermaid
flowchart TD
  A["Extract ZIP and open project"] --> B["Run node server.js"]
  B --> C["Apply SQL migrations"]
  C --> D{"Empty demo database?"}
  D -->|Yes| E["Import fictional data"]
  E --> F["Serve frontend and API"]
  D -->|No| F
  F --> G["Check session and role"]
  G --> H["Read authorized records"]
  G --> I["Validate transactional changes"]
  I --> J["Persist audit and email queue"]
```

## Identity and file access

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Auth API
  participant D as SQLite
  participant M as Mail adapter
  B->>A: Request code for registered email
  A->>D: Validate role and store expiring digest
  A->>M: Deliver or simulate
  B->>A: Submit challenge and code
  A->>D: Consume once and issue session
  A-->>B: HttpOnly cookie
  B->>A: Open slide or attachment
  A->>D: Check session and current assignment
  alt Authorized
    A-->>B: Private file stream
  else Unassigned
    A-->>B: Unavailable
  end
```

## Evaluation controls

```mermaid
stateDiagram-v2
  [*] --> Unstarted
  Unstarted --> Draft : Save partial marks
  Unstarted --> Submitted : Confirm valid marks
  Draft --> Draft : Resume
  Draft --> Submitted : Confirm complete marks
  Submitted --> Reopened : Admin records reason
  Reopened --> Draft : Revise
  Reopened --> Submitted : Confirm again
```

## Evaluation entities

```mermaid
erDiagram
  judges ||--o{ assignments : reviews
  teams ||--o{ assignments : receives
  assignments ||--o{ round_assignments : eligible
  rubrics ||--|{ criteria : defines
  rubrics ||--o{ evaluations : pins
  judges ||--o{ evaluations : owns
  teams ||--o{ evaluations : receives
  evaluations ||--o{ evaluation_marks : stores
  criteria ||--o{ evaluation_marks : constrains
  evaluations ||--|{ evaluation_audit : logs
```

One evaluation is permitted per assignment ID and round. Its numeric assignment reference remains available as history after the corresponding live assignment is removed.
