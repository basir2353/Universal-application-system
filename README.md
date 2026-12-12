# Universal Application System

Single **backend**, one **frontend** (web + desktop), and **mobile apps** — all online and offline capable.

## Architecture

How systems, branches, and separate customers fit together: **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)**.

## Structure

```
backend-system/api/  → NestJS API (host this online)
apps/
  launcher/           → React frontend + Tauri desktop (.exe installers)
  waiter-mobile/      → Expo mobile app
packages/             → Shared contracts, DB, connectivity, sync
```

| Client | Online | Offline |
| --- | --- | --- |
| **Backend** | Hosted API + PostgreSQL | — |
| **Web** (`pnpm dev:web`) | Calls hosted API | POS queue, sync outbox |
| **Desktop** (`pnpm dev:launcher`) | Calls hosted API | SQLite, sync engine, POS queue |
| **Mobile** | Calls hosted API | Offline banner, retries when back |

All clients point at the same backend via `VITE_API_BASE_URL` / `EXPO_PUBLIC_API_BASE_URL`.

## Quick start

```bash
cp .env.example .env
pnpm install
docker compose up -d
pnpm db:push
pnpm dev:stack          # API + frontend
```

Default logins:

| Role | Email | Password |
| --- | --- | --- |
| **Super Admin** | `superadmin@platform.local` | `changeme-please-01` |
| Restaurant Admin (demo) | `admin@platform.local` | `changeme-please-01` |

## Installation flow

1. Super Admin signs in and creates a business, choosing its system (restaurant, pharmacy, general store, …) and the first System Admin account.
2. That admin signs in on their own machine. The first successful login **installs** the system on that device.
3. From then on the device belongs to that system: sign-out returns to the same system's login screen, the system picker and the Super Admin login are hidden, and the API rejects any other system's endpoints with `403`.

To re-provision a machine for a different client, open the app with `/?reset-install=1`.

## Commands

| Command | Description |
| --- | --- |
| `pnpm dev:stack` | API + frontend |
| `pnpm dev:api` | Backend only |
| `pnpm dev:web` | Frontend in browser |
| `pnpm dev:launcher` | Desktop app (Tauri) |
| `pnpm dev:waiter-mobile` | Mobile app |
| `pnpm installer:restaurant` | Restaurant `.exe` installer |
| `pnpm installer:pharmacy` | Pharmacy `.exe` installer |
| `pnpm installer:general-store` | Store `.exe` installer |
| `pnpm installer:suite` | All-systems `.exe` installer |

## Windows `.exe` installer (hosted API)

The desktop app is built with **Tauri** and ships as a standard Windows setup file (`.exe`). Each installer connects to your **hosted Railway API**.

### 1. Point the client at Railway

In repo-root `.env`:

```bash
VITE_API_BASE_URL=https://platformapi-production-39aa.up.railway.app
```

On Railway, add `tauri://localhost` to `CORS_ORIGINS` so the desktop app can call the API:

```bash
CORS_ORIGINS=http://127.0.0.1:1420,tauri://localhost
```

### 2. Build on Windows (local)

Requires Node 20+, pnpm, Rust, and WebView2 (pre-installed on Windows 10/11).

```bash
pnpm install
pnpm installer:suite          # all systems — system picker at startup
# or a single business system:
pnpm installer:restaurant
pnpm installer:pharmacy
pnpm installer:general-store
```

Output:

```
apps/launcher/src-tauri/target/release/bundle/nsis/
  Platform-Launcher_0.1.0_x64-setup.exe          # suite
  Restaurant-Management-System_0.1.0_x64-setup.exe
  ...
```

Give users the `*-setup.exe` file. They double-click → Next → Install → desktop shortcut is created.

### 3. Build on macOS/Linux (GitHub Actions)

Windows `.exe` files must be built on Windows. Use the included workflow:

1. Push this repo to GitHub
2. Go to **Actions** → **Build Windows Installer** → **Run workflow**
3. Choose edition (`suite`, `restaurant`, etc.)
4. Enter your Railway API URL as `vite_api_base_url`
5. Download the `.exe` from **Artifacts** when the job finishes (~10–15 min first run)

### Installers available

| Installer | Command | End-user product |
| --- | --- | --- |
| **Suite** (all systems) | `pnpm installer:suite` | Azra OS Universal Management System |
| **Restaurant** | `pnpm installer:restaurant` | Azra OS Restaurant Management System |
| **Ice Cream Bar** | `pnpm --filter @platform/launcher build:ice-cream-bar` | Scoops Ice Cream Bar |
| **Pharmacy** | `pnpm installer:pharmacy` | Azra OS Pharmacy Management System |
| **General Store** | `pnpm installer:general-store` | Azra OS General Store Management System |
| **Distribution** | `pnpm installer:distribution` | Azra OS Distribution System |

**Azra OS** is the product brand from **BARIQ ERP Solutions**. Auto-update feeds (separate public GitHub repos):

- Desktop (suite / restaurant / store / pharmacy): https://github.com/basir2353/zivra-desktop-updates
- Distribution: https://github.com/basir2353/zivra-distribution-updates
- Mobile APKs: https://github.com/basir2353/zivra-mobile-updates
- Ice Cream Bar (Scoops, separate): https://github.com/basir2353/ice-cream-bar-updates

Details: [apps/launcher/INSTALLER.md](./apps/launcher/INSTALLER.md)

1. Deploy on [railway.com](https://railway.com) from this GitHub repo
2. Add a **PostgreSQL** plugin
3. Set env vars (see [backend-system/RAILWAY.md](./backend-system/RAILWAY.md))

4. Generate a public domain
5. Point clients at it:

```bash
VITE_API_BASE_URL=https://platformapi-production-39aa.up.railway.app
EXPO_PUBLIC_API_BASE_URL=https://platformapi-production-39aa.up.railway.app
```

Full guide: **[backend-system/RAILWAY.md](./backend-system/RAILWAY.md)**


## Host backend (self-hosted Docker)

```bash
cp deployment/.env.production.example deployment/.env.production
docker compose -f deployment/docker-compose.prod.yml \
  --env-file deployment/.env.production up -d --build
```

See [deployment/README.md](./deployment/README.md).

## Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL |
| `JWT_ACCESS_SECRET` | JWT signing |
| `VITE_API_BASE_URL` | API URL for web + desktop |
| `EXPO_PUBLIC_API_BASE_URL` | API URL for mobile |
| `CORS_ORIGINS` | Allowed web origins (production) |
| `FBR_TOKEN_URL` | Optional OAuth token URL for FBR (otherwise Client Secret is used as Bearer token) |
| `PRA_TOKEN_URL` | Optional PRA auth URL (fallback for both environments) |
| `PRA_INVOICE_URL` | Optional PRA invoice submit URL (sandbox can work without it) |
| `PRA_SANDBOX_TOKEN_URL` / `PRA_SANDBOX_INVOICE_URL` | Sandbox-specific PRA endpoints |
| `PRA_PRODUCTION_TOKEN_URL` / `PRA_PRODUCTION_INVOICE_URL` | Production-specific PRA endpoints |
| `PRA_CREDENTIALS_SECRET` | Optional key for encrypting stored PRA passwords |

## License

[MIT](./LICENSE)







## Super Admin login:

Email: superadmin@platform.local
Password: changeme-please-01