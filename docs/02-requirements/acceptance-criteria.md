# Acceptance criteria baseline

Application submission: eligible tutor can apply to open offer; ineligible tutor cannot; duplicate submission creates no duplicate; unavailable offer rejects new application; UI result matches persisted state.

Agency review: only authorized organization users access applicants; stage values/current state validated; repeated identical update creates no duplicate audit/notification; registered and external applicants remain distinct; history identifies actor and target.

Placement: only eligible accepted application can be confirmed; tutor and agency confirmations stored independently; repeated confirmation safe; failed notification does not erase confirmation; unauthorized users cannot confirm another organization's placement.

Release: CI tests/lint/build pass; migrations have compatibility and rollback plans.
