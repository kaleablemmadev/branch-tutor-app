# Offer application state vocabulary

These are database-constrained status values, not a complete authorization/transition specification. The diagram deliberately does not claim every arrow is currently permitted.

```mermaid
stateDiagram-v2
  state Registered {
    [*] --> NEW
    NEW --> REVIEWING
    REVIEWING --> SHORTLISTED
    SHORTLISTED --> ACCEPTED
    NEW --> REJECTED
    REVIEWING --> REJECTED
    SHORTLISTED --> REJECTED
    NEW --> WITHDRAWN
    REVIEWING --> WITHDRAWN
    SHORTLISTED --> WITHDRAWN
  }
```

Registered OfferApplication also has a separate status field: PENDING, ACCEPTED, REJECTED, WITHDRAWN. ExternalTutorApplication uses NEW, REVIEWING, SHORTLISTED, ACCEPTED and REJECTED. Confirm exact transitions and status synchronization before changing this lifecycle.
