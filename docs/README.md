# BranchTutor documentation

Maintained documentation home for product behavior, requirements, architecture, workflows, data, interfaces, development, operations, quality, security and business planning.

## Status vocabulary
- Implemented: verified in current code or database.
- Proposed: future design, not implemented.
- Unverified: requires investigation or confirmation.

## Catalogue
- [01 — Project overview](01-project/README.md): executive summary, pitch, stakeholders and glossary.
- [02 — Requirements](02-requirements/README.md): SRS, functional/non-functional requirements, user stories and acceptance criteria.
- [03 — Architecture](03-architecture/README.md): SDS, current/target architecture, ADRs and change safety.
- [04 — Workflows](04-workflows/README.md): tutor, agency, parent, admin and offer application lifecycle.
- [05 — Data](05-data/README.md): database design, entity catalogue and migration history.
- [06 — Interfaces](06-interfaces/README.md): [API catalogue](06-interfaces/api-catalogue.md) and [integration contracts](06-interfaces/integration-contracts.md).
- [07 — Development](07-development/README.md): setup, coding conventions, testing and contribution guide.
- [08 — Operations](08-operations/README.md): environment, deployment, monitoring, incident response, backup and recovery.
- [09 — Quality and security](09-quality/README.md): performance, reliability, threat model, privacy map and risk register.
- [10 — Business](10-business/README.md): business model, market validation, revenue, go-to-market and pitch.
- [11 — Governance](11-governance/README.md): decisions, changelog, known issues and roadmap.

## Source-of-truth policy
Current code and live schema are evidence of implementation. Approved product decisions are intended-behavior evidence. Tests prove only covered behavior. If code, schema and documentation disagree, record the discrepancy rather than silently choosing a source.

Reviewed 2026-12-15. Baseline: 94bee9536c81ec92a3a6714817d598a40aeec405.
