# Architecture documentation

## Current design
- SDS.md — Software Design Specification.
- current-architecture.md — runtime and code organization.
- change-safety.md — rules for modifying critical flows.
- diagrams/ — system context, deployment view and domain modules.

## Proposed design
- target-architecture.md — modular monolith proposal.
- decisions/ — Architecture Decision Records (ADRs).

The accepted planning direction is a modular monolith with strict behavior preservation. It does not authorize a rewrite or immediate changes to user workflows.
