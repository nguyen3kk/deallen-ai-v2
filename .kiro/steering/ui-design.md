---
inclusion: fileMatch
fileMatchPattern: ["src/**/*.tsx", "src/**/*.css"]
---
# DealLen - Brand and UX Rules

## Brand
- Name always displayed as **DealLen** (do not rename to Gia Chuan unless asked).
- Primary visual identity: pink, paired with readable dark text and restrained white/light neutrals.
- Typography: Montserrat. Keep clear weights (headings 700-800, body 400-500, buttons 600-700).
- Design direction: authentic Vietnamese ecommerce comparison experience; avoid generic AI dashboards, unnecessary glows/gradients, excessive floating shapes, or decorative corner text.

## Non-negotiable UI behavior
- NO meaningless text or labels around page edges; no placeholder slogans used only to fill space.
- NO buttons/links that look interactive without a real action. If a feature is unavailable, disable it clearly or omit the control.
- Every link must target an implemented route or a verified external product URL.
- Do not describe an AI service as live if it is stubbed; show an honest demo or unavailable state.
- Maintain consistency of spacing, header, search, category navigation, cards, typography, and button patterns.
- Ensure mobile responsive layout (not merely desktop shrink), keyboard usage, focus states, reasonable color contrast, and accessible labels.

## High-value screens
- Search/home: functional search with clear results and loading/empty/error states.
- Comparison: same exact product variant, verified listing origin, price source/timestamp, available shipping and discount terms.
- Product details: attributes, merchant identity evidence, cross-platform offers, and uncertainty notes.
- Recommendations: evidence-based reasons with user preference controls only if implemented.

## Mock vs real UI
- Demo content should be labeled `Du lieu minh hoa` or equivalent Vietnamese wording.
- For missing real data display `Chua co du lieu` instead of a fabricated score or discount.
- Avoid unsolicited popup dialogs and fake counters such as invented view counts, ratings, or deal urgency.
