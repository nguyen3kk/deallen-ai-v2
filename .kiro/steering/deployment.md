---
inclusion: manual
---
# DealLen - Deployment Checklist

## Preferred hosting
- Source code on GitHub; target Next.js runtime on Vercel.
- Do not assume the user has already deployed or owns a specific `.vercel.app` hostname.
- Configure secrets in Vercel project environment variables, never repository code.
- Verify live callback URL(s) in TikTok provider console before OAuth flows; do not use invented domain names.

## Procedure
1. Run local tests and production build successfully.
2. Audit `package.json`, runtime requirements, and dynamic server endpoints.
3. Ensure `.env.local` is ignored; scan staged commits for keys/tokens.
4. Push intended branch to GitHub without secrets.
5. Connect Vercel to that repository, set necessary environment variables.
6. Deploy and verify actual live URL, search, API error handling, mobile display and authorization callback.
7. Check production logs for secrets or sensitive data; apply timeouts/rate limits.
8. Record the deployment URL, date, revision and known limitations only after verified.

## Contest readiness
- End users/judges must be able to access the web UI without developer localhost.
- Use non-sensitive demo credentials only if login is necessary.
- Clearly distinguish live and fixture data.
- Include documentation, README, demo recording and deployment verification as required by the contest instructions; verify current exact deadline before submission.
