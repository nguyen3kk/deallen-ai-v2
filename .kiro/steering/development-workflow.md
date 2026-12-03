---
inclusion: always
---
# DealLen - Kiro Collaboration and Delivery Workflow

## Work sequence
1. Before coding, inspect the relevant existing repository files and current feature status.
2. Summarize user goal, files to modify, dependencies, risks and a minimal approach.
3. For large features, use Kiro Specs: `requirements.md`, `design.md`, `tasks.md` with acceptance criteria; implement tracked tasks one at a time.
4. Keep changes incremental and reversible. No full UI rewrite or framework migration unless requested.
5. Implement real behavior; do not insert non-functional buttons or fabricated product information.
6. Verify with available tests/build; include exact commands and results.
7. State clearly which functionality is real, demo-only, pending external permission, or not verified.
8. Update steering and docs when confirmed architectural decisions change.

## Communication with developer
- Explain in clear Vietnamese, using technical names for code accurately.
- When a single external credential or authorization is required, identify the blocker and provide an offline/mock path without pretending the API is live.
- Do not repeatedly request known project choices: brand DealLen, pink palette, Montserrat, functional UI, Next.js stack.
- Ask for confirmation before destructive changes, vendor authorization scopes or deploying publicly with user data.
- Never claim to have visited, signed in, deployed, tested, or verified a third-party system without doing so.

## No silent scope inflation
- When implementing a named feature, focus on its acceptance criteria.
- Do not add decorative labels around page boundaries, fake success counters, testimonial cards, irrelevant AI chat panes, or extra features without user intent.
- Maintain the user's established pink ecommerce branding.
