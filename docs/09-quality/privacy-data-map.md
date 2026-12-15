# Privacy data map (initial)

This map identifies categories of personal or operational data from the schema and route structure. It does not establish legal basis, retention period or consent status; those require product/legal review.

| Data category | Examples | Current storage evidence | Access boundary to verify |
|---|---|---|---|
| Tutor identity | Telegram ID, name, username, phone | TelegramSubscriber, User | Account owner and authorized agency views |
| Tutor profile | Gender, education, grades, subjects, availability | TutorApplication, TutorAvailability, related tables | Tutor owner and permitted agency |
| Tutor documents | Transcript, matric documents, Blob path and MIME type | TutorDocument and Vercel Blob | Owner and authorized applicant reviewer |
| Parent/child data | Parent contact, child name, grade, weak subjects | Parent, ParentChild | Parent account and specifically authorized agency/tutor flows |
| Parent request | Grade, sub-city, location detail, budget, notes | ParentRequest | Parent and authorized assignment organization |
| Agency data | Organization contacts, team roles, offers, applicant notes | Organization, OrganizationMember, TutoringOffer and application tables | Organization members with permission |
| Placement data | Confirmations, commission-related values, assignment status | Assignment, PlacementOutcome | Authorized agency and involved tutor/parent |
| Audit and notifications | Actor references, action metadata, push subscription | AuditEvent, AppNotification, ParentNotification, PushDevice | Relevant user, organization or administrator |

## Data handling principles
- Collect only fields needed for the workflow.
- Restrict documents and contact details to authorized viewers.
- Avoid putting personal data or tokens in logs and URLs.
- Define retention/deletion rules for accounts, documents, invitations and audit records.
- Provide a process for access, correction, export and deletion requests where legally required.
- Review child data and location information with heightened care.

## Open questions
Retention periods, legal basis, consent wording, deletion propagation to Blob, backup retention, third-party processor terms and cross-border data processing remain to be confirmed.
