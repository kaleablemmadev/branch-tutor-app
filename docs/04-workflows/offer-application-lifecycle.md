# Offer application lifecycle

## Registered applicants
Identity: TelegramSubscriber. Application: OfferApplication. Composite primary key: subscriber + offer. Schema stages: NEW, REVIEWING, SHORTLISTED, ACCEPTED, REJECTED, WITHDRAWN. Separate status values: PENDING, ACCEPTED, REJECTED, WITHDRAWN. Placement confirmation: PlacementOutcome.

## External applicants
Invitation: ExternalTutorInvite. Application: ExternalTutorApplication. Schema stages: NEW, REVIEWING, SHORTLISTED, ACCEPTED, REJECTED. External applicants remain distinct from registered tutor identities.

## Important observations
Registered pipelineStage and status are separate fields and may overlap conceptually. Their consistency must be verified before normalization. Application is another table whose active usage is unresolved.

## Questions
Which model is authoritative for each channel? What synchronizes stage/status? Which states are reversible? What happens to placement data after later decisions? How are bot and web actions reconciled?
