---
inclusion: auto
name: deallen-marketplace-api
description: Apply whenever working with Shopee Affiliate Open API, TikTok Shop Partner or Affiliate APIs, marketplace OAuth, listing ingestion, marketplace authorization, API connectors, or rate-limited product search.
---
# DealLen - Marketplace API Integration

## Principle
The purpose is legitimate, authorized discovery of cross-platform product offers. An account on a platform does not automatically grant rights to all listings. Do not imply that either marketplace has been integrated without a successful end-to-end test.

## Shopee
- Prior user evidence: Affiliate Open API page showed no permission, with missing AppID/key; an access request was submitted. This is historical and must be rechecked.
- Use only capabilities enabled for the specific account, for example offer-search GraphQL operations if officially documented and authorized.
- Validate the current official schema, authorization header/signature, field names, response currency/units, and quotas before implementation. Do not hardcode speculative undocumented field mappings.
- Keep Shopee AppID/Secret server-side; never log signature secrets.

## TikTok Shop
- Prior user evidence: Partner Center app registration and category selection were in progress, not proven API approved.
- `Creator collaborations` category does not itself grant Affiliate product-discovery scopes.
- Verify available scopes and Creator authorization requirements through official docs/Partner Center.
- Implement exact redirect URI registration, CSRF-safe OAuth state, server-side code exchange, token expiry/rotation, and consent when actually needed.
- A seller management API and an affiliate open-collaboration search API are different products; do not assume one can search all public listings.

## Integration design
1. Each marketplace adapter reports status: configured, unauthorized, unavailable, rate-limited, or success.
2. Normalize source listings into a single internal schema with explicit source, productURL, currency, fetchedAt, and permissions-aware attributes.
3. Return partial results when one provider is down; show informative, honest UI states.
4. Introduce server-side caching and backoff within provider terms.
5. Never bypass login walls, CAPTCHA, official access control, or marketplace Terms of Service via unofficial scraping.
6. Never expose tokens to client components; do not put secrets in screenshots, documentation, or repository.
