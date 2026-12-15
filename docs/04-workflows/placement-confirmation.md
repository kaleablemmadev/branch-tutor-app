# Placement confirmation workflow

PlacementOutcome is a separate record for a registered tutor/offer pair.

- A tutor confirmation requires an accepted OfferApplication and sets tutorConfirmedAt if it is not already set.
- An agency owner confirmation requires the accepted application and sets ownerConfirmedAt if it is not already set.
- The composite key (subscriberId, offerId) ensures one outcome record per tutor/offer pair.
- Either party can confirm first.
- The second confirmation completes the two-sided confirmation state; the application status itself remains ACCEPTED.

The current actions notify the other party after a confirmation. Review transaction boundaries and audit requirements for these confirmation actions separately before refactoring.
