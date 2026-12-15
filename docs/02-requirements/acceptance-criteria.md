# Acceptance criteria baseline

Application submission: eligible tutor can apply to open offer; ineligible tutor cannot; duplicate submission creates no duplicate; unavailable offer rejects new application; UI result matches persisted state.

Agency review: only authorized organization users access applicants; stage values/current state validated; repeated identical update creates no duplicate audit/notification; registered and external applicants remain distinct; history identifies actor and target.

Placement: only eligible accepted application can be confirmed; tutor and agency confirmations stored independently; repeated confirmation safe; failed notification does not erase confirmation; unauthorized users cannot confirm another organization's placement.

Release: CI tests/lint/build pass; migrations have compatibility and rollback plans.


## Tutor notification answers
- Applying from an offer notification and marking that notification answered commit atomically.
- If application persistence fails, the notification remains available and can be retried.
- Marking an offer as too far and writing its response/exclusion records commit atomically.
- Refreshing the tutor page does not silently discard the currently unanswered notification.
- A failed request leaves the notification visible and allows retry.
- An unavailable application is not reported as a successful application.


## Applicant review consistency
- A registered applicant stage update and its audit event commit atomically.
- An external applicant stage update and its audit event commit atomically.
- Bulk registered/external stage updates and all corresponding audit events commit atomically.
- Telegram delivery failure does not roll back a committed applicant decision.

- Tutor withdrawal and its audit event commit atomically; a failed audit write must not leave an unaudited withdrawal.

- Tutor placement confirmation and its audit event commit atomically.
- Agency placement confirmation and its audit event commit atomically.
- A notification provider failure does not roll back a confirmed placement.

- Tutor and agency placement confirmations each create one corresponding audit event in the same transaction as the confirmation timestamp.
