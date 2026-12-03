---
inclusion: always
---
# DealLen - Project Structure and Naming

## Source of truth
Read the actual workspace tree before generating any new paths. This steering file describes intended organization, NOT a guarantee that every folder already exists. Never delete or overwrite existing user work merely to impose this template.

## Recommended structure if missing
- `src/app/`: App Router pages, layouts and server route handlers.
- `src/app/api/`: backend endpoints that may access API secrets, with validation and error handling.
- `src/components/`: reusable shopping UI components.
- `src/lib/`: pure utilities, matching rules, typed API adapters, pricing logic.
- `src/data/`: demo datasets only when necessary; clearly tagged as mock/sample.
- `src/types/`: shared TypeScript contracts once project complexity warrants it.
- `src/styles/` or existing global CSS: actual theme definitions; preserve current design.
- `.kiro/steering/`: persistent project rules.
- `.kiro/specs/`: per-feature requirements/design/tasks produced through Kiro Specs.

## Conventions
- Component files: PascalCase (`ProductCard.tsx`).
- Functions/variables: camelCase; exported types: PascalCase.
- API route handlers follow Next.js route conventions.
- Keep API clients, AI matching logic, price arithmetic, and rendering separated.
- Do not import server-only API secrets or providers into client components.
- Prefer extending current components over duplicating similar UIs.
- Use existing alias/import conventions from tsconfig; do not assume any particular alias.

## Working with an existing app
1. Inventory the tree and report observed paths.
2. Identify demo/production sources and live buttons.
3. Propose minimal changes and impacted files.
4. Preserve old user-visible workflows unless explicitly superseded.
5. Add new directories only as their responsibility emerges.
