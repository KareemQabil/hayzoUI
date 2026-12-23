# Workbench deployment (Vercel)

The workbench app (labs, docs, legacy reference) is deployed by Vercel's Git integration for `KareemQabil/hayzoUI`. Nothing in this repository triggers a deploy; Vercel builds on every push.

- Address: https://hayzoui.vercel.app
- Build: `pnpm install --frozen-lockfile`, then `pnpm run build`; output `dist` (see `vercel.json`). Node 22.
- Every push to a branch gets its own preview deployment; the production address follows the production branch set in the Vercel project (Settings → Git).
- The site is served with `X-Robots-Tag: noindex, nofollow` (`vercel.json`) and a matching meta tag (`index.html`) while the project is in its founding stage. Remove both when the showcase is meant to be found.

## Observed on 2026-12-23

Vercel reported "Deployment has completed" on the pull request branch for the commits that restructured the repository into a workspace (`2199dfb`), removed the Figma Make scaffold (`23a0149`) and added the decision records (`52480c8`). That confirms the build works from the workspace layout. The deployed pages were not opened or checked in a browser as part of that observation.

## Not controlled from this repository

- Which branch is "production", and whether preview deployments require a Vercel login (Deployment Protection), are settings in the Vercel project.
- Environment variables: none are needed.
