---
inclusion: auto
name: deallen-data-contracts
description: Apply when adding or changing product schemas, marketplace listings, sellers, reviews, price history, vouchers, preferences, database records, JSON fixtures or data ingestion pipelines.
---
# DealLen - Data Models and Provenance

## Separate entities
- CanonicalProduct: normalized category, brand, base model, variant attributes, identifiers and matching verification state.
- MarketplaceListing: platform, listingId, title, sellerId, productUrl, images if permitted, condition, variant, listing price and source/fetchedAt.
- Seller: platform-specific identifiers, official verification evidence, policy metadata. Cross-platform identity is a distinct relation with evidence and confidence, not guessed from names alone.
- PriceObservation: listingId, currency, raw price, timestamp, source, promo terms and shipping if known.
- Review: source, reviewId if allowed, timestamp and content/summary with license/retention constraints.
- UserPreferences: voluntary budget, preferred brands, priorities and consent flags.

## Required fields and semantics
- Currency: display VND correctly and consistently.
- Use `null` / missing flags for unknown values; never silently use 0 for unknown shipping/discount.
- Keep price `fetchedAt` / `observedAt` and source URL whenever available.
- Distinguish listed price, observed price, computed estimated checkout cost, and final checkout price (which DealLen may not know).
- Store only permitted data; honor deletion and retention controls.
- Add input validation and migration plans before changing persisted schemas.
- Demo data must be tagged; do not mix it with verified live offers without separation.
