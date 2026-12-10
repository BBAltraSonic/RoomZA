---
name: worktree-dev-server
description: How to run a dev server from a .claude/worktrees checkout to verify unmerged changes (Turbopack rejects linked node_modules)
metadata:
  type: reference
---

The `roomza-dev` server on :3000 runs from the main checkout, so it never shows a worktree's changes. Worktrees have no `node_modules`; vitest, tsc and eslint still work because Node resolves `../../../node_modules`.

To verify a worktree in the browser (worked 2026-11-23): `cmd /c mklink /J node_modules ..\..\..\node_modules`, copy the main `.env.local` (it points at local Supabase 127.0.0.1:54321), then add a temporary launch.json entry running `npm run dev -- --port 3001 --webpack`. Turbopack fails ("Could not find the Next.js package") because the junction resolves outside `turbopack.root`. In dev, `/post/listings` takes 5–10s to render, so poll for results instead of using a fixed wait. Clean up afterwards with `cmd /c rmdir node_modules` (removes only the junction; `Remove-Item -Recurse` can delete the target's contents), delete the `.env.local` copy and revert launch.json.

A renter's showing request can be sent without a second browser session: sign in as `renter02@roomza.test` with supabase-js and call the `request_showing` RPC. See [[local-db-test-plans]].
