---
inclusion: always
---
# DealLen - Product Context

## Identity and purpose
- Product name: **DealLen** (evolved from the earlier concept **Gia Chuan**).
- Category: Vietnamese consumer-facing, AI-assisted cross-marketplace shopping decision tool.
- Problem: People waste time comparing listings, overpay for the same model/variant, and cannot easily evaluate seller-related risk.
- User goal: Find the *correct product and variant*, compare available purchase costs between Shopee and TikTok Shop, review evidence about listings and sellers, then choose independently.
- Target users: Vietnamese online shoppers; a student/research competition prototype is the immediate use case.
- Language for end-user UI: Vietnamese (vi-VN). Never silently switch customer-facing copy to English.

## Product values
1. Accurate product equivalence before price comparison.
2. Transparent provenance, timestamps, missing data, and uncertainty.
3. Human decision-making: DealLen advises; users decide.
4. Consumer safety without unsupported allegations or guarantees.
5. Usable, responsive, functional shopping UI instead of an AI-themed decorative landing page.

## Four functional modules (ten proposed AI capabilities)
1. Search and matching: AI Smart Search; AI Product Matching; AI Seller Matching.
2. Price intelligence: AI Price Intelligence (historical signals, when sufficient observations exist).
3. Shopping copilot: AI Shopping Recommendation; Explainable AI; AI Personalization.
4. Trust and fraud: AI Trust Advisor; AI Review Analysis; AI Fraud Detection.

Ordinary price arithmetic (price + shipping - applicable discounts) is a deterministic feature, NOT itself an AI capability. The above are target capabilities, NOT a claim that all ten are implemented today.

## What the system must not imply
- No claim of universal access to all Shopee/TikTok Shop listings.
- No unverified claims that two stores are the same legal seller, that an item is genuine, or that a store is fraudulent.
- No generated fake prices, reviews, historical series, discount eligibility, or seller trust scores presented as real.
- No payment execution or requests for buyers' passwords, payment credentials, or OTPs.

## Status and evidence
- A Next.js web UI was previously running locally; check the current workspace before stating what still exists.
- Shopee Affiliate Open API access was shown as unavailable in a prior screenshot, and an access request was submitted; re-check current status before claiming approval.
- TikTok Shop Partner registration was in progress; do not assume app creation, API scope approval, or OAuth authorization succeeded.
- Deployment to Vercel was being considered; verify the deployed URL exists before mentioning one.
- Demo or manually curated product data must be labeled accordingly.

## Current priorities
- Maintain a usable frontend.
- Integrate permitted marketplace data through backend-only credentials.
- Make product matching verifiable with evaluation examples.
- Prepare a stable, independently usable competition demo; do not imply features are complete without tests.
