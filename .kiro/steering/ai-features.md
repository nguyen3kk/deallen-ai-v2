---
inclusion: auto
name: deallen-ai-features
description: Apply when designing or implementing AI search, product matching, seller matching, recommendations, explanations, review understanding, price intelligence, personalization, or fraud-risk analysis for DealLen.
---
# DealLen - AI Functional Contract

## Module A: Smart Search and Matching
1. AI Smart Search: support Vietnamese colloquial or partial product queries. Measure relevance.
2. AI Product Matching: use semantic candidates plus mandatory attribute constraints (brand, exact model, memory/storage, size, bundle, generation, condition). Reject mismatched variants even when title similarity is high.
3. AI Seller Matching: separate candidate matches from confirmed identities. Only confirm same seller with convincing independent evidence (official links or verified identifiers).

## Module B: Price Intelligence
4. AI Price Intelligence: use collected timestamped observations. If observations are insufficient, do not claim price predictions, historic discounts, or artificial markdown patterns.
- Deterministic checkout estimate is not an AI model: calculate price + known shipping - eligible discounts. Missing parts remain unknown.

## Module C: Shopping Copilot
5. AI Shopping Recommendation: rank confirmed comparable listings according to explicit user criteria and observed source data.
6. Explainable AI: cite concrete fields and limitations for every recommendation; never hallucinate product or merchant facts.
7. AI Personalization: use user-provided budget and preferences with consent, allow adjustment and reset.

## Module D: Trust and Fraud
8. AI Trust Advisor: summarize observable signals; avoid binary claims of genuine/fake without evidence.
9. AI Review Analysis: summarize only accessible, permitted reviews; keep traceability and watch for manipulated review patterns.
10. AI Fraud Detection: express warnings as suspected signals with explanations, not accusations; minimize false positives.

## Quality gates
- Test positive and hard-negative matching examples.
- Use separate evaluation examples and relevant metrics (precision/recall/F1 for matching/classification, ranking quality for recommendation).
- Distinguish a deterministic rule-based baseline from actual AI performance.
- Expose confidence only when calibrated; otherwise use qualitative uncertainty with explanation.
- Treat prompt injection and vendor data as untrusted input; AI text does not command code execution or data access.
- Flag upstream source timestamp/permissions in the response.
