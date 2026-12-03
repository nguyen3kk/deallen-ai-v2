---
inclusion: auto
name: deallen-testing
description: Apply when implementing feature tests, regressions, integration test suites, AI evaluation, UI quality checks, or verification before deployment.
---
# DealLen - Definition of Done and Testing

## Feature checks
- Every visible button must have a real action or be clearly disabled.
- Search must support loading, empty, success and error states.
- Cross-platform comparison must verify exact model and variant first.
- Currency, missing shipping, coupon conditions and source freshness must be displayed honestly.
- Ensure responsive desktop and mobile; test keyboard navigation and accessible labels.

## AI evaluations
- Create human-labeled matching pairs and hard negatives (storage/size/model changes, bundles, refurbished vs new).
- Maintain separate training/dev/test examples if fitting models.
- Report measured precision/recall/F1 where appropriate; no invented metrics.
- Track incorrect pairings, hallucinated explanations, false accusations and missing-source cases.
- Recheck recommendations against actual listing facts, not generated text.

## Code verification
- Inspect available test/lint scripts in `package.json` before running them.
- Prefer `npm.cmd` in Windows PowerShell if needed.
- Run types, lint, tests and production build when scripts exist; report what actually ran and what did not.
- Mock unauthorized providers; never report a successful live marketplace API request from a mocked result.
- Document environment variables and manual reproduction steps.
