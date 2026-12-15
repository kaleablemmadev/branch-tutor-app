# Initial engineering risk register

| ID | Risk | Priority | Next action |
|---|---|---|---|
| R-01 | External message fails after DB commit | High | Map send paths, add failure tests, plan durable delivery |
| R-02 | Sequential notification fan-out in request path | High | Measure recipient volume; design retryable processing |
| R-03 | Multiple application tables have unclear ownership | High | Trace all references and consumers |
| R-04 | Shared DB with Telegram bot | High | Inventory bot schema usage and migration process |
| R-05 | Serverless connection multiplication | High | Measure concurrency and Neon limits |
| R-06 | Applicant query complexity | Medium | EXPLAIN ANALYZE and realistic fixtures |
| R-07 | Stage/status dual representation | High | Map transitions and add invariant tests |
| R-08 | Migration ledger visibility incomplete | Medium | Reconcile migration provenance |
| R-09 | No production performance baseline | Medium | Add route and database metrics |
