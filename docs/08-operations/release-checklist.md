# Release checklist

## Before merge
- [ ] Scope and behavior change are documented.
- [ ] Regression tests cover critical behavior.
- [ ] npm test passes.
- [ ] npm run lint passes.
- [ ] npm run build passes.
- [ ] Authorization and tenant isolation reviewed.
- [ ] Database changes are backward-compatible and reviewed.
- [ ] Migration and recovery plan exists if schema changes.
- [ ] Documentation and changelog updated.

## After merge
- [ ] Main-branch CI passes.
- [ ] Hosting deployment status is verified; do not assume merge equals production release.
- [ ] Smoke-test login, tutor discovery/application, agency applicant review, parent requests and notifications.
- [ ] Monitor errors and provider failures.
- [ ] Record release commit and any follow-up.
