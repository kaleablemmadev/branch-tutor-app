# Core entity relationship diagram

Status: partial, based on observed foreign keys. This is not a complete ERD of all tables.

```mermaid
erDiagram
  TELEGRAM_SUBSCRIBER ||--o{ OFFER_APPLICATION : submits
  TUTORING_OFFER ||--o{ OFFER_APPLICATION : receives
  TUTORING_OFFER ||--o{ EXTERNAL_TUTOR_APPLICATION : receives
  EXTERNAL_TUTOR_INVITE ||--o| EXTERNAL_TUTOR_APPLICATION : authorizes
  USER ||--o{ TUTOR_APPLICATION : has
  PARENT ||--o{ PARENT_CHILD : manages
  PARENT ||--o{ PARENT_REQUEST : creates
  PARENT_CHILD ||--o{ PARENT_REQUEST : concerns
  PARENT_REQUEST ||--o{ ASSIGNMENT : assigned
  ORGANIZATION ||--o{ ASSIGNMENT : handles
  TELEGRAM_SUBSCRIBER ||--o{ PLACEMENT_OUTCOME : confirms
  TUTORING_OFFER ||--o{ PLACEMENT_OUTCOME : outcome_for
```

This is not a complete ERD. The live schema has additional relationships, composite keys and entities not shown. The Application table is a separate model whose active usage remains under investigation. See database-design.md and entity-catalogue.md.
