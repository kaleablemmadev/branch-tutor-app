# Contribution guide

1. Read the relevant workflow, requirement and architecture documents.
2. Fetch latest main and create a focused branch.
3. Confirm the existing behavior before changing it.
4. Add regression tests for behavior and authorization.
5. Keep changes cohesive; avoid unrelated refactors.
6. Update documentation and changelog in the same PR.
7. Run npm test, npm run lint and npm run build.
8. Open a PR describing behavior, risk, data changes, verification and rollback.
9. Review the complete diff and verify the exact PR head before merge.

Database migrations need an explicit reason, compatibility analysis, backup/recovery plan and rollback or forward-fix strategy. Do not include secrets, real personal data or production exports in commits.
