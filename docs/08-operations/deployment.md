# Deployment and rollback

CI runs npm ci, npm test, npm run lint and npm run build on PRs targeting main and pushes to main.

Merge only after required CI passes. Inspect full diff and exact PR head. Do not manually trigger hosting deployments unless an approved release/incident plan requires it. Verify hosting deployment and health after merge. Treat migrations as separately reviewed steps.

Rollback: identify affected release, revert code when safe, follow migration-specific recovery if schema changed, smoke-test login, tutor discovery/application, agency review, parent requests and notifications, then record follow-up.
