# Offer application lifecycle

Reviewed against Next.js routes/actions and the connected Neon schema on 2026-12-15. This is a current-state description, not a proposed redesign.

## 1. Registered tutor application

Primary records: TelegramSubscriber + OfferApplication + TutoringOffer + Organization.

### Submission
The web application inserts an OfferApplication for an eligible TelegramSubscriber and open offer. Eligibility includes an active subscriber profile with required location and phone details, offer visibility rules, offer status OPEN, organization status ACTIVE or TRIAL, and any offer gender preference. The composite key (subscriberId, offerId) prevents duplicate applications. A repeated submission is treated as already applied rather than creating another row.

Initial values:
- status = PENDING
- pipelineStage = NEW
- appliedAt = current time

### Agency review
The agency can set pipelineStage to NEW, REVIEWING, SHORTLISTED, ACCEPTED or REJECTED.

For registered applicants, the action also maps pipelineStage to status:
- NEW, REVIEWING, SHORTLISTED → status PENDING
- ACCEPTED → status ACCEPTED and decidedAt set
- REJECTED → status REJECTED and decidedAt set

The server permits a change while the current status is PENDING, or an idempotent update to the same final status. This prevents switching an accepted application directly to rejected or vice versa. The UI may impose additional sequencing, which should be verified separately.

Single and bulk stage changes now write their audit events in the same PostgreSQL transaction. Bulk audit events are inserted in one set-based statement. Telegram messages are sent after commit and do not roll back the decision.

### Withdrawal
A tutor may withdraw only while status is PENDING. The action sets status and pipelineStage to WITHDRAWN and records decidedAt. Audit-history consistency for this tutor-initiated action remains a separate review item.

## 2. External tutor application

Primary records: ExternalTutorInvite + ExternalTutorApplication + TutoringOffer + Organization.

An agency creates an invitation. The raw token is presented to the applicant while a hash is stored. The invitation has expiry, revocation and used timestamps. The current implementation uses a 14-day expiry.

Submission validates the invitation and offer, locks the invitation row during processing, inserts the external application and marks the invite used in the same transaction. A unique inviteId and normalized phone-per-offer constraint prevent duplicate submissions.

Initial external stage: NEW. External applications have pipelineStage but no separate status field.

## 3. Placement confirmation

A registered application must be ACCEPTED before either side can create/update its PlacementOutcome record. The record has separate tutorConfirmedAt and ownerConfirmedAt timestamps and a composite key (subscriberId, offerId). Either side can confirm first; the other side can confirm later. PlacementOutcome is separate from OfferApplication status.

## 4. Separate tutor onboarding

TutorApplication is a separate onboarding/review process and must not be conflated with an application to a specific TutoringOffer. See tutor-onboarding.md.

## 5. Unresolved data ownership
- Application is another table with similar offer/subscriber fields and simpler status values. No active use was found in the inspected Next.js application files; it may be legacy or owned by the Telegram bot.
- The web applicant query reads phoneRevealedAt to gate phone visibility after acceptance. No writer was found in the inspected Next.js application code or database triggers. Confirm whether the Telegram bot or another integration owns this update before changing it.
- External single-stage updates do not currently block changes away from ACCEPTED/REJECTED, while the bulk action does block final stages. This inconsistency needs a product decision before changing behavior.

## Related documents
- external-applications.md
- tutor-onboarding.md
- placement-confirmation.md
- ../05-data/application-models.md
- diagrams/offer-application-states.md
