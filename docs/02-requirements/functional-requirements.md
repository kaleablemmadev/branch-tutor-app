# Functional requirements catalogue

| ID | Capability | Evidence | Status |
|---|---|---|---|
| FR-01 | Role-specific areas | src/app/tutor, business, parent, admin | Observed |
| FR-02 | Tutor offer discovery | src/app/tutor/search and offers | Observed |
| FR-03 | Registered offer applications | src/lib/apply.ts, OfferApplication | Observed |
| FR-04 | Offer management | src/app/business/offers | Observed |
| FR-05 | Registered applicant review | src/lib/applicants.ts and business actions | Observed |
| FR-06 | External applicant workflow | ExternalTutorInvite, ExternalTutorApplication | Observed |
| FR-07 | Organization teams | OrganizationMember and access module | Observed |
| FR-08 | Audit trail | AuditEvent and business audit module | Observed |
| FR-09 | Parent requests and children | Parent routes and tables | Observed |
| FR-10 | Placement confirmation | PlacementOutcome | Observed |
| FR-11 | Notifications | AppNotification, ParentNotification, Telegram, Web Push | Observed |
| FR-12 | Administration | src/app/admin | Observed |

Next: map each action, validation, permission, side effect, failure mode and test.
