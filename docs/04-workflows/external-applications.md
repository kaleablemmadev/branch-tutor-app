# External applicant workflow

## Invitation creation
An authorized agency user creates an invitation for an offer. The invitation stores a token hash rather than the raw token, together with expiry, creator, used and revoked metadata. Current expiry is 14 days.

## Submission
The public application flow:
1. Hashes the supplied token and looks up the invitation.
2. Locks the invitation row for the transaction.
3. Verifies it is unused, unrevoked and unexpired.
4. Verifies the associated offer and organization are eligible.
5. Validates the applicant details and consent timestamp.
6. Inserts ExternalTutorApplication.
7. Marks the invitation as used.
8. Commits both writes together.

Duplicate invitation use is prevented by unique inviteId. A normalized phone number is unique per offer.

## Review
ExternalTutorApplication.pipelineStage values are NEW, REVIEWING, SHORTLISTED, ACCEPTED and REJECTED. Unlike registered OfferApplication, there is no separate status field.

## Consistency issue to discuss
The single-applicant stage action currently updates pipelineStage without a terminal-state guard. The bulk stage action excludes ACCEPTED and REJECTED. This means the single and bulk workflows do not enforce the same terminal-state rule. Do not silently change it; agree on whether final external decisions are reversible first.
