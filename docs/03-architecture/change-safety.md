# Change safety policy

Before changing a critical workflow: describe current behavior and affected users/actions; identify DB writes, audit events, notifications and external effects; identify all callers including bot/scheduled consumers; add characterization tests; document compatibility and migration needs; provide rollback.

During implementation: focused branch/PR, preserve contracts, avoid unrelated refactors, never log secrets or personal data.

Before merge: inspect diff, pass tests/lint/build, review migrations, confirm exact PR head and verify post-merge CI.

Prefer code revert when safe. Database recovery needs a separately reviewed plan.
