# Azra OS / Universal Application System — Complete Architecture Guide

**This is the single master architecture document** for how the product works: universal control, separate business systems, branches, customer isolation, screens/flows, QR menu, offline sync, and deploy.

| | |
| --- | --- |
| **Product brand** | Azra OS (`SOFTWARE_VENDOR_NAME`) |
| **Frontend repo** | `Universal-application-system-` → Vercel |
| **Backend repo** | `backend-system` → Railway |
| **Live API** | `https://backend-system-production-28a3.up.railway.app` |

**One-line model**

> One universal launcher + shared ERP shell. Each paying customer = one **Organization** permanently locked to one **systemType**. Branches = locations inside that org. Staff only see their org’s data. Guests (restaurant) only see that org’s public menu via unique QR.

---

## Table of contents

1. [Big picture](#1-big-picture)
2. [Repos & packages](#2-repos--packages)
3. [Main user journey (screens & buttons)](#3-main-user-journey-screens--buttons)
4. [Universal control (shared)](#4-universal-control-shared)
5. [Separate systems / subsystems](#5-separate-systems--subsystems)
6. [Branches](#6-branches)
7. [How we create separate customers](#7-how-we-create-separate-customers)
8. [Auth, roles, JWT](#8-auth-roles-jwt)
9. [Two control planes](#9-two-control-planes)
10. [Restaurant public QR menu](#10-restaurant-public-qr-menu)
11. [Offline & sync](#11-offline--sync)
12. [Deploy & editions](#12-deploy--editions)
13. [Key source files](#13-key-source-files)
14. [Glossary](#14-glossary)

---

## 1. Big picture

```
┌─────────────────────────────────────────────────────────────┐
│                     AZRA OS LAUNCHER                           │
│         (one SPA / desktop app — universal UI)               │
├──────────────────────────┬──────────────────────────────────┤
│   SUPER ADMIN PLANE      │   TENANT ERP PLANE                 │
│   /super-admin           │   /pops/*  inside PopsShell        │
│   Create customers       │   Day-to-day POS / ERP             │
│   Licences, users        │   One org + one systemType         │
└──────────────────────────┴──────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              NestJS API  (Railway)  +  PostgreSQL            │
│   JWT → organizationId + systemType → every query scoped     │
└─────────────────────────────────────────────────────────────┘
```

### What is “universal”?

- Same app binary / web build can host **all** business verticals (suite edition).
- Same **login**, **branch pick**, **header**, **sidebar chrome**, **sync**, **settings**.
- Same backend host; tenant data never mixes because of `organizationId`.

### What is “separate”?

- Each customer org has a **permanent** `systemType` (restaurant, pharmacy, …).
- Different **route trees**, **nav menus**, **API modules**.
- Optional **locked EXE** or **device install** so a shop PC only sees one system.
- Restaurant guests get a **unique QR** that only opens that restaurant’s menu.

---

## 2. Repos & packages

### Frontend monorepo (`Universal-application-system-`)

```
apps/
  launcher/          # Main React app + Tauri desktop (.exe installers)
  universal-web/     # Vercel build wrapper around launcher
  waiter-mobile/     # Expo staff apps (waiter / rider / …)
  mobizone-web/      # Lighter MobiZone web client
  taqreeb-web/       # Taqreeb-focused web (if used)
packages/
  contracts/         # Shared Zod types / schemas (mirror of backend)
  database-pg/       # Schema types used by tooling
  sync-engine/       # Offline outbox
  connectivity/      # Online/offline helpers
  auth-client/       # Login / refresh / platformFetch
docs/
  ARCHITECTURE.md    # ← this file (master)
```

### Backend monorepo (`backend-system`)

```
api/                 # NestJS application
  src/auth/          # Login, JWT, seed demos
  src/platform/      # Super Admin APIs
  src/menu/          # Restaurant menu + public QR API
  src/pharmacy/      # Pharmacy + distribution stack
  src/store/         # General store
  src/education/ …
  src/embroidery/ …
  src/taqreeb/ …
  src/sync/          # Offline sync endpoints
  scripts/           # Railway boot, ensure-schema
packages/
  contracts/
  database-pg/       # Drizzle schema (organizations, branches, …)
```

### Client → API data flow

```mermaid
flowchart LR
  Web[launcher web]
  Desktop[launcher desktop]
  Mobile[waiter-mobile]
  API[backend-system Nest API]
  PG[(PostgreSQL)]
  SQL[(SQLite local)]

  Web -->|online| API
  Desktop -->|online| API
  Desktop -->|offline| SQL
  Mobile --> API
  API --> PG
  SQL -->|sync outbox| API
```

---

## 3. Main user journey (screens & buttons)

### 3.1 Suite / unlocked machine

| # | Route | Screen | What user does |
| --- | --- | --- | --- |
| 1 | `/` | **System Select** | Picks Restaurant, Pharmacy, Store, … (cards/buttons per system) |
| 2 | `/role?system=…` | **Role Select** | Picks Admin / Manager / Cashier / Waiter / … |
| 3 | `/login?role=…&system=…` | **Login** | Email + password (or PIN). Buttons: Sign in, switch Email/PIN |
| 4 | (after success) | Device install | App binds this PC to that system |
| 5 | `/pops/branches` | **Branch Select** | Choose location (Islamabad HQ, …) |
| 6 | `/pops/…` | **PopsShell** | Sidebar modules + header tools + page body |

### 3.2 Locked EXE or already-installed device

- System picker is skipped or forced.
- Sign-out returns to **that system’s** role/login, not the full suite picker.
- Super Admin login is hidden on single-system editions.

### 3.3 Super Admin journey

| # | Route | Action |
| --- | --- | --- |
| 1 | Header / System Select → **Super Admin Login** | Opens `/login?role=super_admin` |
| 2 | Login | Platform credentials |
| 3 | `/super-admin` | Overview, Businesses, Users, Licences, Payments, Tax, Health, Security, Broadcast, Settings |
| 4 | **Create business** | Chooses system type + admin email + licence → new customer org |

### 3.4 Important buttons / chrome (tenant header)

Inside `PopsShell` (every tenant page after branch select):

| Control | Purpose |
| --- | --- |
| Hamburger | Open sidebar (mobile) / reopen sidebar |
| Branch title + city · Role | Context of current location & role |
| Live API | Shows which API host (Live / Local) |
| Zoom out / % / Zoom in | UI zoom for all screens |
| Theme (sun / moon) | Light / dark (+ ice-cream color schemes when applicable) |
| Bell / Alerts | Live alerts panel |
| Switch branch | Go to `/pops/branches` |
| Switch system | Back to system picker `/` (if not locked) |
| Module runtime | `/platform` style module host |
| Sign out | Clear session → role select |
| More | Dropdown with those actions on smaller screens |

Sidebar: module navigation filtered by **system + permissions + navAllowlist**.

### 3.5 Gates (invisible “buttons” that redirect)

| Gate | File | Behavior |
| --- | --- | --- |
| `Protected` | `App.tsx` | Must have access token |
| `SystemGate` | `SystemGate.tsx` | System selected / compatible |
| `BranchGate` | `BranchGate.tsx` | Must pick a branch |
| `SystemRouteGuard` | `SystemRouteGuard.tsx` | Path must belong to active system |
| `SuperAdminOnly` | `App.tsx` | Platform role required; suite only |

---

## 4. Universal control (shared)

These stay the same no matter which business system is active:

| Layer | What is shared |
| --- | --- |
| Branding | Azra OS name/mark |
| Shell | `PopsShell` layout |
| Header tools | Live API, zoom, theme, alerts, switch/sign-out |
| Auth | Login, refresh, offline remembered identity |
| Branches | Branch select / switch / multi-branch tools |
| Shared modules | Settings, sync, tax (FBR/PRA), printers, closing, HR, accounting, notifications, content |
| API host | One Railway URL for all tenants |
| Contracts | Shared request/response schemas |

**Mental model:** Universal = “operating system chrome”. Systems = “apps” installed on that chrome for each customer type.

---

## 5. Separate systems / subsystems

All systems mount under `/pops` inside the same shell. Edition flags (`HAS_RESTAURANT`, `HAS_PHARMACY`, …) decide which route trees are included in the build.

### 5.1 System catalog

| Frontend ID | DB `systemType` | Home / entry | Subsystem focus |
| --- | --- | --- | --- |
| `restaurant` | `restaurant` | `/pops/pos` or dashboard | POS, menu, kitchen, tables, orders, QR menu |
| `ice-cream-bar` | `ice_cream` | `/pops/pos` | Same family as restaurant; scoop-oriented menu |
| `pharmacy` | `pharmacy` | `/pops/pharmacy/…` | Medicines, batches, sales, inventory |
| `distribution` | `distribution` | `/pops/distribution/ps` | Trade customers, PJP, delivery, collections |
| `general-store` | `general_store` | `/pops/store/…` | Retail products & sales |
| `education` | `education` | `/pops/education/…` | Students, fees, batches, staff roles |
| `mobizone` | `mobizone` | `/pops/mobizone/…` | Mobile shop sell/purchase/IMEI/ledger |
| `embroidery` | `embroidery` | `/pops/embroidery/dashboard` | Designs, jobs, machines, factory accounts |
| `taqreeb` | `taqreeb` | `/pops/taqreeb/dashboard` | Halls, bookings, event POS |

Legacy aliases: `grocery` / `retail` in older data map to **general-store** on the frontend.

### 5.2 How a system is “separate”

1. **Org lock** — `organizations.systemType` set at create time; not casually changed.
2. **JWT** — login embeds that `systemType`.
3. **SPA routes** — only that vertical’s pages are meaningful; `SystemRouteGuard` redirects leaks.
4. **Nav** — sidebar built from that system’s nav spec.
5. **API** — `@RequireSystemType("pharmacy")` (etc.) rejects other verticals with 403.
6. **Edition / device** — optional hardware lock so the PC never shows other systems.

### 5.3 Restaurant family exception

- Backend treats `restaurant` and `ice_cream` as a family for menu/POS APIs.
- Frontend `assignedSystemAllows()` allows restaurant ↔ ice-cream-bar either direction for staff login.
- Demo staff (`manager1@platform.local`, …) are bound to the **restaurant demo org**, not a random first org.

### 5.4 Example module areas (not exhaustive)

**Restaurant / Ice Cream:** dashboard, menu, POS, kitchen, tables, orders, waiters, delivery, reports, QR card on Menu.

**Pharmacy / Distribution:** masters, inventory, purchase/GRN, sale window, delivery/POD, collections, field force / PJP, finance.

**Store:** products, categories, POS-style sell, stock.

**Education:** students, batches, fees, staff role demos (principal, teacher, …).

**MobiZone:** sell, purchase, IMEI, customers, shopkeepers, ledgers, expenses, reports.

**Embroidery / Factory:** parties, inventory, CN, jobs, machines, production, QC, packing, payroll, piece-rate.

**Taqreeb:** dashboard, bookings, calendar, POS, kitchen, customers, finance, HR, reports.

---

## 6. Branches

### What a branch is

A **physical or logical location** of one customer:

| Field | Meaning |
| --- | --- |
| `id` | UUID |
| `organizationId` | Owning customer |
| `code` | Short code (e.g. `REST-HQ`, `SCOOP-HQ`) |
| `name` | Display name |
| `city` | City label shown in header |

Table: `pops_branches` in `packages/database-pg` (both repos).

### Branch UX flow

1. After login → `/pops/branches`.
2. List filtered by JWT `branchScope`:
   - `"all"` → every branch of the org (HQ / owner).
   - `"ISB-01"` → only that code.
3. User selects a branch → stored in `popsStore`.
4. Header shows `BranchName` + `city · Role: …`.
5. **Switch branch** in header returns to the picker.

### Why branches matter

- Menu items / categories are per branch.
- Stock and many sales documents are per branch.
- Multi-branch / HQ tools aggregate when `branchScope === "all"`.

---

## 7. How we create separate customers

### 7.1 Data model (isolation stack)

```
users
  email, passwordHash, platformRole?, status

organization_memberships
  organizationId + userId
  role, permissions[], branchScope, navAllowlist, staffPinHash, active

organizations          ← CUSTOMER BOUNDARY
  id, name
  systemType           ← permanent vertical
  status, licenceKey, licencePlan, licenceExpiresAt
  enabledModules       ← Super Admin module ceiling
  FBR / PRA flags
  publicMenuSlug       ← restaurant QR token

pops_branches
  organizationId, code, name, city

domain tables (menu, orders, pharmacy stock, …)
  ALWAYS organizationId
  OFTEN branchId
```

**Rule:** Every tenant API query filters by JWT `organizationId`. Customer A never reads Customer B’s rows.

### 7.2 Provisioning steps (business process)

1. **Super Admin** opens `/super-admin` → Businesses → Create.
2. Chooses **system type** (restaurant / pharmacy / …).
3. Sets business name, licence plan / expiry, first **System Admin** email/password.
4. API creates:
   - `organizations` row with locked `systemType`
   - admin `users` row + `organization_memberships` (owner/admin perms)
   - first `pops_branches` row
5. Admin logs in on shop PC → **device install** binds that PC to the system.
6. Admin invites/creates staff with roles and optional branch scope.
7. Day-to-day work stays inside that org’s `/pops` shell.

### 7.3 What “separate customer instance” means

| Approach | How we do it |
| --- | --- |
| **Logical SaaS tenant** (default) | New `organizations` row on shared DB/API |
| **Locked desktop** | `installer:restaurant` (etc.) + device install |
| **Guest surface** | Unique `publicMenuSlug` → `/m/{token}` only for that org |

We do **not** need a separate Vercel project per customer for normal tenancy. Isolation is JWT + org FK.

### 7.4 Licence & modules

- Super Admin controls licence expiry and optional `enabledModules`.
- Expired / suspended / deleted org → login rejected.
- Org module ceiling can hide ERP modules even if the vertical normally has them.

---

## 8. Auth, roles, JWT

### 8.1 Login types

| Type | Who | Notes |
| --- | --- | --- |
| Password | Everyone | Primary path |
| PIN | Staff (waiter, cashier, …) | Branch code + PIN; needs `staffPinHash` |
| Offline | Remembered device | Uses local verifier + last claims when API down |
| Super Admin | Platform | No tenant membership; sentinel org id |

### 8.2 JWT claims

| Claim | Meaning |
| --- | --- |
| `sub` | User id |
| `organizationId` | Tenant (or platform sentinel) |
| `role` | `admin`, `manager`, `cashier`, `waiter`, … or `super_admin` |
| `platformRole` | `super_admin` or null |
| `systemType` | Vertical lock |
| `permissions` | e.g. `pops.read`, `pops.menu.manage`, `*` |
| `branchScope` | `"all"` or branch code |
| `navAllowlist` | Optional path whitelist |

### 8.3 Role matching

Login page checks `membershipMatchesLoginRole`. If you open **Manager** but the account is **cashier**, sign-in fails with a clear error.

### 8.4 Demo credentials (suite autofill)

| Kind | Env / constant | Default |
| --- | --- | --- |
| Super Admin | `SEED_SUPER_ADMIN_PASSWORD` | `SuperAdmin@123` |
| Owners | `SEED_USER_PASSWORD` | `Owner@12345` |
| Staff | `SEED_STAFF_PASSWORD` | `Staff@12345` |

Seed scripts re-sync known demo accounts on API boot so autofill stays valid. Locked client EXEs leave login fields empty (customer types their own credentials).

---

## 9. Two control planes

| | Platform Super Admin | Tenant ERP |
| --- | --- | --- |
| UI | `/super-admin` + `SuperAdminShell` | `/pops/*` + `PopsShell` |
| API prefix | `/v1/platform/*` | `/v1/menu`, `/v1/pharmacy`, `/v1/store`, … |
| Can create customers | Yes | No |
| Sees all orgs | Yes | No — only own `organizationId` |
| Uses SystemTypeGuard tenant APIs | **Forbidden** | Required match |

---

## 10. Restaurant public QR menu

### Purpose

Walk-in customer scans a code and sees **that restaurant’s menu only** (view-only). No table order placement in this pass.

### Design choices

| Choice | Value |
| --- | --- |
| Uniqueness | **One QR per restaurant/business** (not per table) |
| After scan | **View menu only** |
| Token | `organizations.public_menu_slug` |

### Flows

**Staff**

1. Login → branch → **Menu** (`/pops/menu`).
2. **Customer menu QR** card loads `GET /v1/menu/public-qr`.
3. Backend ensures slug exists; returns path `/m/{slug}`.
4. Staff copies link / downloads PNG / prints QR (URL = `window.location.origin + path`).

**Guest**

1. Scan → browser opens `/m/{slug}`.
2. `PublicMenuPage` calls `GET /v1/public/menu/{slug}` (no JWT).
3. Enhanced digital menu UI (hero, sticky categories, prices).
4. Footer notes view-only.

### Security notes

- Public endpoint only returns **active** menu for restaurant-family orgs.
- Slug does not grant POS or admin access.
- Other customers’ menus are unreachable without their slug.

---

## 11. Offline & sync

| Component | Role |
| --- | --- |
| `@platform/connectivity` | Online detection |
| Runtime SQLite | Local durable store (desktop) |
| `@platform/sync-engine` | Outbox queue |
| `useOfflineSync` | Timer + reconnect flush |
| `/v1/sync/*` | push, pull, status, register-device |
| `/pops/sync` | Operator UI for connection & queue |

Typical pattern: take sale offline → queue locally → when API reachable, push → server applies under same `organizationId`.

---

## 12. Deploy & editions

### Hosting

| Side | Host | Notes |
| --- | --- | --- |
| Frontend | **Vercel** | Build `universal-web`; SPA rewrite all routes → `index.html` (needed for `/m/...` and `/pops/...`) |
| Backend | **Railway** | Docker; `start-railway.mjs` ensures critical org columns **before** listen; background `ensure-schema` |

### Editions (`__PLATFORM_EDITION__`)

| Edition | Behavior |
| --- | --- |
| `suite` | All systems available (subject to JWT) |
| `restaurant` / `pharmacy` / … | Single-system EXE; Super Admin hidden |

Commands (examples): `pnpm installer:suite`, `pnpm installer:restaurant`, …

### Env (high level)

| Var | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Frontend → API |
| `DATABASE_URL` | Backend Postgres |
| `JWT_ACCESS_SECRET` | Token signing |
| `CORS_ORIGINS` | Browser origins allowed |
| `SEED_*` | Demo / first-boot accounts |

---

## 13. Key source files

### Frontend

| Concern | Path |
| --- | --- |
| App routes | `apps/launcher/src/App.tsx` |
| System catalog | `apps/launcher/src/lib/businessSystems.ts` |
| Edition | `apps/launcher/src/lib/edition.ts` |
| Device install | `apps/launcher/src/lib/deviceInstall.ts` |
| Login roles / demo emails | `apps/launcher/src/lib/loginRoles.ts` |
| Assigned system resolve | `apps/launcher/src/lib/assignedSystem.ts` |
| Tenant shell | `apps/launcher/src/pops/layouts/PopsShell.tsx` |
| Route guard | `apps/launcher/src/components/SystemRouteGuard.tsx` |
| Branch gate | `apps/launcher/src/pops/components/BranchGate.tsx` |
| Super Admin shell | `apps/launcher/src/super-admin/SuperAdminShell.tsx` |
| Public menu page | `apps/launcher/src/pages/PublicMenuPage.tsx` |
| QR card | `apps/launcher/src/pops/components/RestaurantMenuQrCard.tsx` |
| API base | `apps/launcher/src/lib/apiBase.ts` |

### Backend

| Concern | Path |
| --- | --- |
| Login / seed | `api/src/auth/auth.service.ts` |
| SystemTypeGuard | `api/src/users/system-type.guard.ts` |
| Platform businesses | `api/src/platform/` |
| Public menu | `api/src/menu/public-menu.controller.ts` |
| Staff demo bind | `api/src/users/users.service.ts` (`seedStaffIfMissing`) |
| Orgs schema | `packages/database-pg/src/schema/organizations.ts` |
| Branches schema | `packages/database-pg/src/schema/operations.ts` |
| Railway start | `api/scripts/start-railway.mjs` |

---

## 14. Glossary

| Term | Meaning |
| --- | --- |
| **Organization** | Paying customer / tenant |
| **systemType** | Which vertical the org is locked to |
| **Branch** | Location under an org |
| **PopsShell** | Shared tenant UI chrome |
| **Suite** | Build that includes all systems |
| **Device install** | Local lock of PC to one system after first login |
| **branchScope** | Which branches a user may use |
| **publicMenuSlug** | Unique token for restaurant guest menu QR |
| **SystemTypeGuard** | Nest guard blocking wrong vertical APIs |
| **Platform sentinel org** | Placeholder org id for Super Admin tokens |

---

## Quick FAQ

**Q: Is each customer a separate server?**  
A: No. Shared API + DB; isolation by `organizationId`.

**Q: Can a pharmacy user open restaurant POS?**  
A: No. JWT `systemType` + guards block it.

**Q: Can restaurant staff open Ice Cream Bar?**  
A: Yes (family allow), if their org/membership is restaurant-family.

**Q: Where do I print the customer QR?**  
A: `/pops/menu` → Customer menu QR.

**Q: Where is guest menu after scan?**  
A: `/m/{token}`.

**Q: How do I move a PC to another customer?**  
A: Open with `/?reset-install=1`, then login as the new business.

---

*Master architecture doc for Azra OS / Universal Application System. Prefer updating this file instead of creating parallel architecture markdowns.*
