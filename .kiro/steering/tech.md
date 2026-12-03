---
inclusion: always
---
# DealLen - Technology Stack and Constraints

## Verified historical context (recheck workspace)
- The developer used Windows + VS Code / PowerShell.
- The local project folder previously was `D:\dealLen\deallen-nextjs`.
- The application previously started on Next.js 16.4.6 (Turbopack), with TypeScript.
- Use `npm.cmd` rather than `npm` in PowerShell if local execution policy blocks `npm.ps1`.
- Local development command: `npm.cmd run dev` from the folder containing `package.json`.
- `http://localhost:3000` is a LOCAL development URL, not public hosting.

## Preferred stack
- Frontend: Next.js App Router + React + TypeScript; preserve packages and patterns actually present in `package.json`.
- Styling: keep the project's current CSS/Tailwind strategy as discovered; do not replace the styling system without a reason and approval.
- Font: Montserrat throughout the customer-facing interface.
- Backend: Next.js Route Handlers for server-only calls; add Python/FastAPI only if a measured AI use case requires it.
- Hosting target: Vercel; GitHub for source control. Neither deployment nor database is assumed to exist yet.
- Persistence: PostgreSQL/Supabase is a possible future option, not a proven installed dependency. Prefer incremental adoption.
- AI: embeddings, structured extraction, attribute verification, and grounded explanation; select providers based on available rights, cost, and tests.

## Engineering rules
- Inspect `package.json`, `next.config.*`, `tsconfig.json`, and `src/` before modifying code.
- Do not upgrade dependencies or create a parallel framework unless necessary.
- Use server-side environment variables for secrets; never prefix secrets with `NEXT_PUBLIC_`.
- Prefer strict TypeScript types and input validation at API boundaries.
- Treat API credentials/rights as prerequisites; never silently substitute unofficial scraping.
- Keep errors, loading, and empty states understandable to Vietnamese users.
