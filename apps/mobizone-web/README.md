# Azra OS MobiZone Web (iPhone / Safari)

React SPA for MobiZone — same Railway users as the Android APK and desktop EXE.

## Design

- Navy + teal shell aligned with Azra OS MobiZone ERP mobile
- Light / dark theme toggle
- Bottom nav: **Home · Stock · Sell · More**
- Safe-area padding for iPhone Safari

## Features

- Email/password login (empty fields, no admin autofill)
- Branch select
- Home dashboard (today sales / buy / profit / receivable)
- New sale + purchase entry (cash / bank / remaining)
- Stock list (in-stock from purchases not yet sold by IMEI)
- Sales & purchase history
- Bill / receipt design (colors, paper, live preview)
- Sync ledger with live API

## API

Default:

```
https://backend-system-production-28a3.up.railway.app
```

Override with `VITE_API_BASE_URL` (see `.env.example`).

## Local

```bash
npm install
npm run dev
```

## Deploy on Vercel

1. Import this GitHub repo in [Vercel](https://vercel.com/new)
2. Framework preset: **Vite**
3. Root / app directory: `apps/mobizone-web` if monorepo
4. Build command: `npm run build`
5. Output directory: `dist`

`vercel.json` rewrites all routes to `index.html` for the SPA.
