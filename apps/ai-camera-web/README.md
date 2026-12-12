# AI Camera Monitoring (`@platform/ai-camera-web`)

Frontend for AI Camera Monitoring — part of **Universal-application-system-**, not a separate repo.

## Backend

Uses the same **backend-system** API process, mounted at `/aicam`:

- Local: `http://127.0.0.1:3000/aicam`
- Production (Vercel embed): same-origin `/api/aicam` → Railway `/aicam`

ERP feature gating (Active / Allowed) stays on Nest routes `/v1/ai-camera/features`.

## Dev

```bash
# Terminal 1 — backend (from backend-system)
pnpm --filter @platform/api start

# Terminal 2 — this app
pnpm --filter @platform/ai-camera-web dev
```

Open http://127.0.0.1:5190 — **sign in only**.

Organizations are created by **Super Admin → Unlock AI Camera** on a business. Login uses that
business admin email/password (same as ERP).

Optional: `VITE_API_BASE_URL=http://127.0.0.1:3000/aicam`

## Desktop EXE (Windows)

Requires [Rust](https://rustup.rs/) + WebView2.

```bash
pnpm --filter @platform/ai-camera-web tauri:dev
pnpm --filter @platform/ai-camera-web tauri:build
```

## Production embed

`apps/universal-web` build embeds this SPA under `/ai-camera/` on the existing Vercel site. Suite picker opens that path.
