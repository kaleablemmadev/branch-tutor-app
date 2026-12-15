# Proposed domain modules

Status: proposed architecture; boundaries require validation against all current callers.

```mermaid
flowchart TB
  UI[Next.js routes and server actions]
  Identity[Identity and sessions]
  Org[Organizations and permissions]
  Tutor[Tutor profiles and documents]
  Offer[Offers and discovery]
  Apps[Registered and external applications]
  Parent[Parent requests and children]
  Intro[Introductions and responses]
  Placement[Assignments and placements]
  Notify[Notifications]
  Admin[Administration]
  DB[(Existing PostgreSQL)]
  UI --> Identity
  UI --> Org
  UI --> Tutor
  UI --> Offer
  UI --> Apps
  UI --> Parent
  UI --> Intro
  UI --> Placement
  UI --> Notify
  UI --> Admin
  Identity --> DB
  Org --> DB
  Tutor --> DB
  Offer --> DB
  Apps --> DB
  Parent --> DB
  Intro --> DB
  Placement --> DB
  Notify --> DB
  Admin --> DB
```

Do not implement these as microservices. The current target is one deployable modular monolith.
