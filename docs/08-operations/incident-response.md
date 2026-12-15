# Incident response runbook

## Severity
- Critical: broad outage, data exposure, data corruption or inability to authenticate.
- High: core tutor application, agency review, parent request or placement workflow unavailable.
- Medium: degraded notification delivery, slow dashboard or isolated integration failure.
- Low: cosmetic issue or limited non-critical functionality.

## Response
1. Confirm impact and affected user roles/workflows.
2. Identify latest release, database state and external provider status.
3. Stop risky automated actions if they are worsening impact.
4. Preserve logs and audit evidence; do not copy secrets or unnecessary personal data.
5. Mitigate with a safe rollback or feature-level workaround.
6. Verify data consistency and key workflows.
7. Communicate impact and recovery status.
8. Record root cause, timeline and prevention work.

## Required incident record
Start/end time, detection source, user impact, affected release, timeline, root cause, mitigation, data integrity assessment and follow-up owner.
