# Application-related data models

| Model | Identity key | Main state | Purpose / status |
|---|---|---|---|
| TutorApplication | id; userId FK | DRAFT, SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED | Tutor onboarding/profile review |
| OfferApplication | subscriberId + offerId | status plus pipelineStage | Registered tutor applying to a specific offer |
| ExternalTutorApplication | id; unique inviteId | pipelineStage | Applicant using an external invitation |
| Application | id; unique subscriberId + offerId | PENDING, ACCEPTED, REJECTED | Similar legacy/other-consumer model; active web use not found in inspected code |

## Important distinctions
- OfferApplication.status and OfferApplication.pipelineStage are separate columns with overlapping meanings.
- ExternalTutorApplication has pipelineStage but no status column.
- TutorApplication belongs to the User identity model, while OfferApplication belongs to TelegramSubscriber.
- PlacementOutcome is not an application model; it records two-party confirmation after acceptance.

## Unresolved ownership
The Application table and phoneRevealedAt writer require confirmation from the Telegram bot/other database consumers. Do not drop, merge or rename these models until every consumer is identified.
