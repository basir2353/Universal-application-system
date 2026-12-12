# Azra OS — Complete System Overview

**Product brand:** Azra OS (BARIQ ERP Solutions)  
**Date:** 11 December 2026  
**Scope:** How the whole platform works across all business systems, clients, and hosting.

| | |
| --- | --- |
| Frontend repo | `Universal-application-system-` → Vercel / Tauri EXE |
| Backend repo | `backend-system` → Railway |
| Live API | `https://backend-system-production-28a3.up.railway.app` |

**One-line model**

> One shared NestJS API + PostgreSQL. One launcher UI (web + desktop). Each paying customer = one **Organization** permanently locked to one **systemType**. Staff only see that org’s data. Guests (restaurant) only see that org’s public menu via unique QR.

For deep technical detail (gates, JWT claims, source file map), see **[ARCHITECTURE.md](./ARCHITECTURE.md)**.  
For restaurant flows and feature lists, see **[AZRA_OS_MY_POS_BUSINESS_FLOWS_AND_FEATURES.md](./AZRA_OS_MY_POS_BUSINESS_FLOWS_AND_FEATURES.md)**.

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

## 2. Repos, apps & packages

### Frontend (`Universal-application-system-`)

| App / package | Role |
| --- | --- |
| `apps/launcher` | Main React UI + Tauri desktop (`.exe` installers) |
| `apps/universal-web` | Vercel build wrapper around launcher |
| `apps/waiter-mobile` | Expo staff apps (waiter / rider / …) |
| `apps/mobizone-web` | Lighter MobiZone web client |
| `apps/taqreeb-web` | Taqreeb-focused web client |
| `apps/ai-camera-web` | AI camera client |
| `packages/contracts` | Shared Zod types / schemas |
| `packages/sync-engine` | Offline outbox |
| `packages/connectivity` | Online/offline helpers |
| `packages/auth-client` | Login / refresh / platformFetch |
| `packages/database-pg` | Schema types used by tooling |

### Backend (`backend-system`)

| Area | Location |
| --- | --- |
| NestJS API | `api/` |
| Auth / JWT | `api/src/auth/` |
| Super Admin | `api/src/platform/` |
| System isolation | `api/src/users/system-type.guard.ts` |
| Menu + public QR | `api/src/menu/` |
| Pharmacy / distribution | `api/src/pharmacy/` |
| General store | `api/src/store/` |
| Education / embroidery / Taqreeb | matching `api/src/*` modules |
| Offline sync | `api/src/sync/` |
| Drizzle schema | `packages/database-pg/` |

### Client → API data flow

```
Web (launcher)  ──online──► Nest API ──► PostgreSQL
Desktop (Tauri) ──online──► Nest API ──► PostgreSQL
Desktop (Tauri) ──offline─► SQLite ──sync outbox──► Nest API
Mobile (Expo)   ──────────► Nest API ──► PostgreSQL
```

All clients point at the same backend via `VITE_API_BASE_URL` / `EXPO_PUBLIC_API_BASE_URL`.

---

## 3. Product catalog (all systems)

| System ID | Product name | What it does |
| --- | --- | --- |
| `restaurant` | **Restaurant ERP / Restaurant Management System** | Full-service restaurant: POS, kitchen, tables, menu, inventory, HR, accounting, QR guest menu |
| `ice-cream-bar` | **Scoops Ice Cream Bar** | Same restaurant family; scoop / parlour oriented |
| `pharmacy` | **Pharmacy ERP** | Counter POS, medicines, batches, purchases, finance |
| `distribution` | **Medical Distribution (Azra OS Dist)** | Wholesale booking, trade customers, PJP, delivery, collections |
| `general-store` | **General Store ERP** | Retail checkout, products, stock, purchases |
| `education` | **EducationFlow** | School / academy / college ERP |
| `mobizone` | **MobiZone ERP** | Mobile buy/sell, IMEI, ledgers |
| `embroidery` | **Embroidery Factory** | Factory jobs, machines, piece-rate payroll |
| `taqreeb` | **Taqreeb Hall Management** | Marriage halls, bookings, banquets |

Legacy aliases: `grocery` / `retail` map to **general-store**.  
Restaurant family: backend treats `restaurant` and `ice_cream` as one family for menu/POS APIs.

---

## 4. Main user journeys

### 4.1 Suite / unlocked machine

| Step | Route | What user does |
| --- | --- | --- |
| 1 | `/` | **System Select** — Restaurant, Pharmacy, Store, … |
| 2 | `/role?system=…` | **Role Select** — Admin / Manager / Cashier / Waiter / … |
| 3 | `/login?role=…&system=…` | **Login** — email + password or PIN |
| 4 | (after success) | **Device install** — PC binds to that system |
| 5 | `/pops/branches` | **Branch Select** — choose location |
| 6 | `/pops/…` | **PopsShell** — sidebar modules + day-to-day work |

### 4.2 Locked EXE or already-installed device

- System picker is skipped or forced.
- Sign-out returns to **that system’s** role/login.
- Super Admin login is hidden on single-system editions.

### 4.3 Super Admin

| Step | Route | Action |
| --- | --- | --- |
| 1 | Super Admin Login | `/login?role=super_admin` |
| 2 | Platform home | `/super-admin` |
| 3 | Create business | System type + admin + licence → new customer org |

Platform modules: Overview, Businesses, Users, Licences, Payments, Tax, Health, Security, Broadcast, Settings.

---

## 5. How separate customers are created

### Isolation stack

```
users
  → organization_memberships (role, permissions, branchScope, navAllowlist)
  → organizations          ← CUSTOMER BOUNDARY
       systemType          ← permanent vertical lock
       licence / modules / FBR-PRA flags
       publicMenuSlug      ← restaurant QR token
  → pops_branches          ← locations under that org
  → domain tables          ← ALWAYS organizationId (often branchId)
```

**Rule:** Every tenant API query filters by JWT `organizationId`. Customer A never reads Customer B’s rows.

### Provisioning steps

1. Super Admin → Businesses → **Create**.
2. Choose **system type**, business name, licence, first System Admin.
3. API creates org + admin user + first branch.
4. Admin logs in on shop PC → **device install**.
5. Admin creates staff with roles and optional branch scope.
6. Day-to-day work stays inside that org’s `/pops` shell.

To re-provision a PC for another customer: open with `/?reset-install=1`.

We do **not** need a separate server or Vercel project per customer. Isolation is JWT + org FK.

---

## 6. Auth, roles & JWT

| Login type | Who | Notes |
| --- | --- | --- |
| Password | Everyone | Primary path |
| PIN | Staff (waiter, cashier, …) | Branch code + PIN |
| Offline | Remembered device | Local verifier when API down |
| Super Admin | Platform | No tenant membership |

| JWT claim | Meaning |
| --- | --- |
| `organizationId` | Tenant boundary |
| `systemType` | Vertical lock |
| `role` | admin / manager / cashier / waiter / … / super_admin |
| `permissions` | e.g. `pops.read`, `pops.menu.manage`, `*` |
| `branchScope` | `"all"` or one branch code |
| `navAllowlist` | Optional path whitelist |

Wrong systemType on an API → **403**. Wrong role on login page → clear error.

---

## 7. Branches

A **branch** is a physical or logical location of one customer (`pops_branches`).

- After login → branch picker.
- Menu, stock, and many sales docs are **per branch**.
- `branchScope = "all"` → HQ can see every branch; else locked to one code.
- Header shows branch name + city · role; **Switch branch** returns to picker.

---

## 8. Shared platform capabilities (all verticals)

| Capability | Purpose |
| --- | --- |
| PopsShell chrome | Header tools: Live API, zoom, theme, alerts, switch branch/system, sign out |
| Settings | Org / device / module settings |
| Sync | `/pops/sync` — connection & offline queue |
| Tax (FBR / PRA) | Pakistani fiscal integration |
| Printing | Desktop silent print; mobile → cloud or LAN `:9740` to EXE |
| Day closing | `/pops/closing` — Z-report style end of day |
| HR / accounting | Shared modules where enabled for the vertical |
| Licences / modules | Super Admin ceiling on what each org can use |

---

## 9. Offline & sync

| Component | Role |
| --- | --- |
| `@platform/connectivity` | Online detection |
| Runtime SQLite (desktop) | Local durable store |
| `@platform/sync-engine` | Outbox queue |
| `/v1/sync/*` | push, pull, status, register-device |

Typical pattern: take sale offline → queue locally → when API reachable, push → server applies under same `organizationId`.

| Client | Offline support |
| --- | --- |
| Web | POS localStorage queue / sync outbox |
| Desktop | SQLite + sync engine + POS queue |
| Mobile | Offline banner; needs network for live orders |

---

## 10. System-by-system functions

### 10.1 Restaurant / Ice Cream (Scoops)

- Dashboard, Menu, POS, Cash drawer, Waiter, Tables, Orders, Bills, Kitchen, Delivery, CRM shell  
- Inventory: ingredients, suppliers, POs, GRN, recipes, waste, stock count, reports  
- Public **Customer menu QR** → guest `/m/{slug}` (view-only)  
- Order types: dine-in, takeaway, delivery, online / Foodpanda-style, staff food  
- Printing: bill/receipt, KOT, section printers (Kitchen, Bar, …), 58/80mm  

Ice Cream Bar shares restaurant-family POS/kitchen/tables APIs with scoop-oriented branding.

### 10.2 Pharmacy ERP

- Counter POS / sale window  
- Medicines, batches, expiry  
- Suppliers, purchase, GRN  
- Inventory, schemes/pricing  
- Finance / accounting  

### 10.3 Medical Distribution (Azra OS Dist)

- Trade customers, order booking / sale window  
- Pricing schemes  
- Delivery + POD  
- Collections / recovery  
- Field force / PJP / territory  
- Supplier & inventory depth  
- A4 wholesale print documents  

### 10.4 General Store ERP

- Retail products & categories  
- Store POS checkout  
- Warehouses / stock  
- Purchases & suppliers  
- Store accounting & reports  

### 10.5 EducationFlow

- Admissions & students  
- Academics / batches  
- Fees, exams  
- Certificates / campus admin  

### 10.6 MobiZone

- Buy / sell phones  
- IMEI stock & search  
- CNIC photo capture flows  
- Shopkeeper ledgers  
- Bank / expenses / contra / vouchers  
- WhatsApp statements / printable P&L  
- Mobile + `mobizone-web` clients  

### 10.7 Embroidery Factory

- Parties, designs, machines  
- Jobs / CN / daily production  
- QC, packing, delivery  
- Piece-rate payroll & MIS  

### 10.8 Taqreeb Hall Management

- Hall calendar & bookings  
- Customers & payments  
- Banquet POS / kitchen (event)  
- Expenses, HR, reports, AI assistant  

---

## 11. Two control planes

| | Platform Super Admin | Tenant ERP |
| --- | --- | --- |
| UI | `/super-admin` | `/pops/*` |
| API prefix | `/v1/platform/*` | `/v1/menu`, `/v1/pharmacy`, `/v1/store`, … |
| Create customers | Yes | No |
| Sees all orgs | Yes | No — only own `organizationId` |
| SystemTypeGuard | Forbidden on tenant APIs | Required match |

---

## 12. Restaurant public QR menu

1. Staff → **Menu** → Customer menu QR card → `GET /v1/menu/public-qr`  
2. Backend ensures `publicMenuSlug`; returns path `/m/{slug}`  
3. Guest scans → `PublicMenuPage` → `GET /v1/public/menu/{slug}` (no JWT)  
4. View-only active menu for that restaurant org only  

Slug does **not** grant POS or admin access.

---

## 13. Deploy & editions

### Hosting

| Side | Host | Notes |
| --- | --- | --- |
| Frontend | **Vercel** | Build `universal-web`; SPA rewrite for `/m/...` and `/pops/...` |
| Backend | **Railway** | Docker; schema ensure on boot |

### Desktop installers

| Installer | End-user product |
| --- | --- |
| Suite | Azra OS Universal Management System (all systems + picker) |
| Restaurant | Azra OS Restaurant Management System |
| Ice Cream Bar | Scoops Ice Cream Bar |
| Pharmacy | Azra OS Pharmacy Management System |
| General Store | Azra OS General Store Management System |
| Distribution | Azra OS Distribution System |
| Education | EducationFlow |

Auto-update feeds (separate GitHub repos): `zivra-desktop-updates`, `zivra-distribution-updates`, `zivra-mobile-updates`, `ice-cream-bar-updates`.

### Key env vars

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Frontend → API |
| `EXPO_PUBLIC_API_BASE_URL` | Mobile → API |
| `DATABASE_URL` | Backend Postgres |
| `JWT_ACCESS_SECRET` | Token signing |
| `CORS_ORIGINS` | Allowed browser / Tauri origins |
| `SEED_*` | Demo / first-boot accounts |

---

## 14. Quick FAQ

**Is each customer a separate server?**  
No. Shared API + DB; isolation by `organizationId`.

**Can a pharmacy user open restaurant POS?**  
No. JWT `systemType` + guards block it.

**Can restaurant staff open Ice Cream Bar?**  
Yes (family allow), when their org/membership is restaurant-family.

**Where is the guest menu after QR scan?**  
`/m/{token}`.

**How do I move a PC to another customer?**  
Open with `/?reset-install=1`, then login as the new business.

**Where is the deep architecture doc?**  
[ARCHITECTURE.md](./ARCHITECTURE.md)

**Where are restaurant business flows?**  
[AZRA_OS_MY_POS_BUSINESS_FLOWS_AND_FEATURES.md](./AZRA_OS_MY_POS_BUSINESS_FLOWS_AND_FEATURES.md)

---

## 15. Glossary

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

---

*Complete system overview for Azra OS across all verticals. Prefer updating this file for high-level “how the whole platform works” summaries; keep [ARCHITECTURE.md](./ARCHITECTURE.md) as the deep technical master.*
