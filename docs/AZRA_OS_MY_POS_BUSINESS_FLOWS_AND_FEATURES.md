# Azra OS My POS System — Complete Business Flows & Features

**Company / product brand:** Azra OS (BARIQ ERP Solutions)  
**Internal / legacy names:** POPS, Universal Application System, Platform Launcher  
**Scope of this document:** One consolidated reference for Azra OS My POS only — every major business flow, every restaurant function, and the other Azra OS verticals in the suite.  
**Source of truth:** Live codebase in `Universal-application-system-` + `backend-system` (routes, nav, architecture, POS, printers).  
**Date:** 8 December 2026

---

## 1. What Azra OS My POS is

Azra OS is a **multi-vertical ERP / POS platform**:

- One **launcher** (web + Windows desktop EXE) and one **hosted API** (NestJS + PostgreSQL).
- Each paying customer is one **Organization**, permanently locked to one **system type** (e.g. restaurant, pharmacy).
- Staff only see that org’s data. Guests (restaurant) only see that org’s public menu via a unique QR.
- Optional **locked installers** so a shop PC only runs one vertical (Restaurant Management System, Pharmacy, etc.).

| Layer | Role |
| --- | --- |
| Product brand | **Azra OS** |
| Desktop / web client | `Universal-application-system-` → Vercel / Tauri EXE |
| API | `backend-system` → Railway |
| Staff mobile | `waiter-mobile` (Expo) — waiter, rider, admin, MobiZone |

---

## 2. Product catalog (Azra OS suite)

| System ID | Product name | What it does |
| --- | --- | --- |
| `restaurant` | **Restaurant ERP / Restaurant Management System** | Full-service restaurant: POS, kitchen, tables, menu, inventory, HR, accounting |
| `ice-cream-bar` | **Scoops Ice Cream Bar** | Same restaurant family; scoop / parlour oriented |
| `pharmacy` | Pharmacy ERP | Counter POS, medicines, batches, purchases, finance |
| `distribution` | Medical Distribution (Azra OS Dist) | Wholesale booking, trade customers, PJP, delivery, collections |
| `general-store` | General Store ERP | Retail checkout, products, stock, purchases |
| `education` | EducationFlow | School / academy / college ERP |
| `mobizone` | MobiZone ERP | Mobile buy/sell, IMEI, ledgers |
| `embroidery` | Embroidery Factory | Factory jobs, machines, piece-rate payroll |
| `taqreeb` | Taqreeb Hall Management | Marriage halls, bookings, banquets |

**This document focuses on Restaurant (primary), then briefly covers other Azra OS systems.**

---

## 3. Shared platform flows (all verticals)

### 3.1 Main login journey (suite)

1. **System Select** → pick Restaurant / Pharmacy / …
2. **Role Select** → Admin / Manager / Cashier / Waiter / …
3. **Login** → email+password or staff PIN
4. **Device install** (desktop) → PC binds to that system
5. **Branch Select** → choose location
6. Enter **PopsShell** → sidebar modules + header tools

Locked EXE skips system picker and stays on one vertical.

### 3.2 Super Admin journey (platform)

1. Super Admin login  
2. `/super-admin` — businesses, users, licences, payments, tax, health, security, broadcast, settings  
3. **Create business** → system type + admin + licence → new customer org + first branch  

### 3.3 Auth & roles

| Type | Who | Notes |
| --- | --- | --- |
| Password | Everyone | Primary |
| PIN | Waiter / cashier / staff | Branch + PIN |
| Offline login | Remembered device | Local verifier when API down |
| Super Admin | Platform only | Not a tenant member |

**Restaurant-family roles:** Admin, Manager, Cashier, Waiter, Kitchen, Accountant, HR, Rider.  
Cashier default nav: POS, Tables, Menu only. Void/discount often PIN-gated for Manager (`allow` / `deny` / `pin`).

### 3.4 Branches

- Physical/logical locations under one org.  
- Menu, stock, and many sales docs are **per branch**.  
- `branchScope = "all"` → HQ can see every branch; else locked to one code.  
- Header: Switch branch / Switch system / Theme / Zoom / Alerts / Sign out.

### 3.5 Offline & sync

- Desktop can take sales offline → local SQLite outbox → push when API is back.  
- UI: `/pops/sync` (Connection & Sync).  
- Tenant data always scoped by `organizationId`.

### 3.6 Printing (restaurant-critical shared infra)

| Path | Behavior |
| --- | --- |
| Desktop Auto | Silent print via Windows spooler (USB / network) |
| Desktop dialog | Browser print if no OS printer linked |
| Mobile Live | Phone → cloud print job → EXE claims → PC printer |
| Mobile LAN | Phone → PC `:9740` branch print server |
| Fallback | Expo / phone print dialog |

Print types: **bill/receipt**, **KOT**, section printers (Kitchen, Bar, …), thermal 58/80mm layouts. Settings live on the machine (localStorage), not in Postgres.

### 3.7 Tax

- FBR / PRA module (`/pops/tax`) for Pakistani fiscal integration on applicable sales.

### 3.8 Day closing

- `/pops/closing` — end-of-day / Z-report style closing (permission-gated).

---

## 4. Restaurant — complete feature / function list

Navigation source: `apps/launcher/src/pops/spec/modules.ts` + `restaurantRoutes.tsx`.

### 4.1 Front-of-house & sales

| Function | Path | What it does |
| --- | --- | --- |
| **Dashboard** | `/pops/dashboard` | Live sales, active orders, inventory alerts, attendance, delivery, revenue / P&L style overview |
| **Menu** | `/pops/menu` | Categories & items, prices, active/inactive; **Customer menu QR** card (public guest menu) |
| **POS** | `/pops/pos` | Main selling screen: order modes, cart/variants, table, KOT (+ delta KOT), hold/pay, split bill, discounts/voids, pay-in/out, PRA, WhatsApp bill share, recent orders |
| **Cash drawer** | `/pops/pos/cash-drawer` | Open/close cash session, float, paid-in/out, count, movement slips |
| **Waiter** | `/pops/waiter` | Desktop floor drafts → KOT + optional bill; waiter user CRUD; printer assignment |
| **Tables** | `/pops/tables` | Sections + tables (number, seats); occupancy from active tickets; transfer / server change |
| **Orders** | `/pops/orders` | Unified kitchen tickets + bills; complete held; change table; PRA; print; WhatsApp; delete |
| **Bill management** | `/pops/bills` | Held/completed/void bills; create/edit/complete; print settings; customization / suppliers / employees tabs |
| **Kitchen** | `/pops/kitchen` | KOT board: status `new → cooking → ready → done`; bump priority; reprint; multi-branch monitor |
| **Delivery** | `/pops/delivery` | Delivery orders; rider CRUD; status `unassigned → assigned → out_for_delivery → delivered`; charges; print |
| **CRM** | `/pops/crm` | Customers / loyalty / campaigns UI shell — **fixture/demo data** (not a full backend CRM yet) |
| **Menu extras** | `/pops/menu` | Variants/sub-prices, featured, images, per-item kitchen printer routing, happy hour, Customer QR card |

### 4.2 Inventory & kitchen supply

| Function | Path | What it does |
| --- | --- | --- |
| Inventory dashboard | `/pops/inventory` | Stock health overview |
| Ingredients | `/pops/inventory/ingredients` | Raw materials master |
| Categories | `/pops/inventory/categories` | Ingredient / stock categories |
| Suppliers | `/pops/inventory/suppliers` | Supplier master |
| Kitchen demand (POs) | `/pops/inventory/purchase-orders` | Demand / purchase orders toward kitchen supply |
| Goods receiving | `/pops/inventory/goods-receiving` | GRN — receive stock against PO |
| Stock management | `/pops/inventory/stock` | On-hand quantities |
| Recipe management | `/pops/inventory/recipes` | Recipe ↔ menu item → auto stock deduction logic |
| Stock adjustments | `/pops/inventory/adjustments` | Manual up/down corrections |
| Waste management | `/pops/inventory/waste` | Spoilage / waste logging |
| Stock count | `/pops/inventory/stock-count` | Physical count sessions |
| Inventory reports | `/pops/inventory/reports` | Stock / usage reporting |
| Inventory audit logs | `/pops/inventory/audit-logs` | Who changed what |
| Purchase | `/pops/purchase` | Broader purchase entry |

### 4.3 Accounting & finance

| Function | Path | What it does |
| --- | --- | --- |
| Accounting dashboard | `/pops/accounting` | Finance home |
| Sales accounting | `/pops/accounting/sales` | Sales postings |
| Expenses | `/pops/accounting/expenses` | Expense vouchers |
| Purchases | `/pops/accounting/purchases` | Purchase accounting |
| Vendors | `/pops/accounting/vendors` | Vendor master |
| Customers | `/pops/accounting/customers` | AR customers |
| Inventory accounting | `/pops/accounting/inventory` | Stock valuation / inventory GL |
| Payroll (accounting) | `/pops/accounting/payroll` | Payroll cost side |
| Cash management | `/pops/accounting/cash` | Cash books |
| Bank accounts | `/pops/accounting/bank` | Bank masters & movements |
| Accounts receivable | `/pops/accounting/receivable` | Customer dues |
| Accounts payable | `/pops/accounting/payable` | Vendor dues |
| Journal entries | `/pops/accounting/journal` | Manual journals |
| Tax management | `/pops/accounting/tax` | Tax books |
| Accounting reports | `/pops/accounting/reports` | Financial reports |
| Chart of accounts | `/pops/accounting/accounts` | COA |
| Accounting audit | `/pops/accounting/audit-logs` | Finance audit trail |

### 4.4 HR & payroll

| Function | Path | What it does |
| --- | --- | --- |
| HR dashboard | `/pops/hr` | Staff overview |
| Employees | `/pops/hr/employees` | Employee master |
| Staff food | `/pops/hr/staff-food` | Staff meal deductions / tracking |
| Attendance | `/pops/hr/attendance` | Check-in / attendance |
| Leave | `/pops/hr/leave` | Leave requests |
| Payroll runs | `/pops/hr/payroll` | Run payroll |
| Salary slips | `/pops/hr/salary-slips` | Slip generation / history |

### 4.5 Multi-branch

| Function | Path | What it does |
| --- | --- | --- |
| Overview | `/pops/multi-branch` | HQ multi-location view |
| Transfers | `/pops/multi-branch/transfers` | Inter-branch stock transfer out |
| Receive | `/pops/multi-branch/receive` | Accept incoming transfer |
| Branch pricing | `/pops/multi-branch/pricing` | Price lists per branch |
| Consolidated report | `/pops/multi-branch/reports` | Cross-branch consolidated numbers |

### 4.6 Reports (restaurant operations)

| Report | Purpose |
| --- | --- |
| Sales by item | What sold |
| Cashier out | Cashier settlement |
| Cash report | Cash position |
| Sales by kitchen | Kitchen-wise sales |
| Kitchen sale report | Kitchen sale detail |
| Sales by employee | Staff sales |
| Sales by order type | Dine-in / takeaway / delivery mix |
| Delivery report | Delivery performance |
| Discount report | Discounts given |
| Canceled orders | Voids / cancels |
| Item remove | Line removals |
| Cashier over/short | Drawer variance |
| Profit & loss | P&L |
| Expense report | Expenses |
| Sales by hall | Hall / area sales |
| Cash drawer | Drawer activity |
| Kitchen printing logs | KOT print audit |
| Kitchen missing log | Missed kitchen tickets |
| Table server change | Waiter/table reassignment audit |
| Customer / employee / vendor ledgers | Party ledgers |
| Vendors with balance | AP balances |
| Day book / In-out | Daily cash movement |
| Kitchen-wise purchase | Purchase by kitchen |
| Sale-purchase by party / Party report | Party trading |
| Universal ledger | Cross ledger view |
| Ingredients usage / stock | Recipe consumption & stock |
| Kitchen cancellations | Kitchen cancel audit |

### 4.7 Ops, content, security, settings

| Function | Path | What it does |
| --- | --- | --- |
| Users & access | `/pops/auth` | Staff users, roles, permissions, PIN |
| FBR / PRA | `/pops/tax` | Fiscal tax integration |
| Connection & Sync | `/pops/sync` | Online status, outbox |
| Notifications | `/pops/notifications` | Alerts overview + templates |
| Production | `/pops/manufacturing` | Production / manufacturing runs |
| Content updation | `/pops/content` | Content / media updates |
| Security | `/pops/security` | Security settings |
| Settings | `/pops/settings` | Branch / org settings |
| Printer | `/pops/printer` | Printer routing, KOT/bill layouts, sections |
| Daily sheet | `/pops/daily-sheet` | Daily sheet (also ice-cream parlour use) |
| Closing | `/pops/closing` | Day close / Z-report |

### 4.8 Public guest surface

| Function | Route | What it does |
| --- | --- | --- |
| **Customer QR menu** | `/m/{publicMenuSlug}` | View-only digital menu for that restaurant only (no ordering in current pass) |

Staff generate QR from **Menu → Customer menu QR**.

### 4.9 Mobile apps (restaurant family)

**Waiter app**

- Home, tables, take order, order detail, history  
- Table transfer  
- Printers (silent relay to desktop)  
- Manage PIN  

**Rider app**

- Rider home, deliveries list, delivery detail  

**Admin mobile**

- Home, orders, kitchen, tables, menu, inventory  
- Cash, sales, ledger, vendors, payout  
- Users, tax / PRA, reports, activity, more  

---

## 5. Restaurant — business flows (end-to-end)

### Flow A — Provision a new restaurant customer

1. Super Admin creates org with `systemType = restaurant` + licence + admin user + first branch.  
2. Admin installs **Restaurant Management System** EXE (or Suite) and logs in.  
3. Device binds to restaurant.  
4. Admin creates staff (managers, cashiers, waiters), sets PINs, nav allowlists, branch scope.  
5. Admin configures menu, tables, printers, tax, delivery settings.

### Flow B — Open the shop for the day

1. Staff login (password or PIN) → select branch.  
2. Open **cash drawer** / confirm opening float (Cash drawer / Pay-in).  
3. Confirm printers online (Printer page / branch print server).  
4. Kitchen display ready (`/pops/kitchen`).  
5. POS / Waiter / mobile ready to take orders.

### Flow C — Core POS (all order modes)

Desktop POS order modes:

1. **Dine-in** — table required  
2. **Takeaway**  
3. **Delivery** — customer / phone / address / rider / charge  
4. **Online Orders**  
5. **Foodpanda Orders**  
6. **Staff Food** — staff or guest consumer + HR linkage  

```
Select mode
    → Add items (variants, qty, line discount, kitchen notes)
    → Order / Send → POST kitchen ticket + print KOT (section printers)
    → Guest continues → delta KOT for new/changed lines
    → Hold bill  OR  Pay (cash / card / bank; multi-tender)
    → Optional split bill, discount %, service charge + tax by mode
    → Optional PRA fiscal + receipt print + WhatsApp share
    → Table released on close (dine-in)
    → Recipe-linked stock consumption where configured
```

**Variations**

| Variation | Difference |
| --- | --- |
| **Takeaway** | No table (or counter); still KOT + pay + receipt |
| **Delivery** | Customer, phone, address, rider, delivery charge; Delivery module + rider mobile |
| **Online / Foodpanda** | Aggregator / online channel modes on desktop POS |
| **Staff Food** | Links to HR staff-food tracking |
| **Split bill** | One order → multiple pay parts |
| **Discount / void** | Capability / PIN gated |
| **Happy hour** | Time-based pricing when configured on menu |
| **Table transfer** | Move order between tables (desktop or mobile) |
| **Server change** | Reassign waiter; audited in reports |
| **Recent order reopen** | Recall recent order to add items / pay (rules apply) |
| **Pay-in / Pay-out** | Non-sale cash movements on drawer |
| **Offline sale** | Queue locally → sync later |

Mobile Staff APK modes: **dine-in, takeaway, delivery only** (not Online / Foodpanda / Staff Food).

### Flow D — Kitchen (KOT) lifecycle

1. POS/Waiter sends order → KOT printed to correct **section printer** (Kitchen / Bar / …).  
2. Kitchen screen shows ticket with status **`new → cooking → ready → done`**.  
3. Cook prepares → optional **bump** priority (capability `pops.kitchen.bump`).  
4. Cancellations / missing prints audited in kitchen reports.  
5. Reprint possible via print history / kitchen logs.

### Flow E — Inventory replenishment

```
Supplier master
  → Kitchen demand / Purchase order
  → Goods receiving (GRN)
  → Stock increases
  → Recipes link menu items to ingredients
  → Sales consume stock
  → Waste / adjustments / stock count correct reality
  → Inventory reports + audit logs
```

### Flow F — Multi-branch stock move

```
HQ / Branch A creates transfer
  → Branch B receives
  → Optional branch-specific pricing
  → Consolidated reports at HQ
```

### Flow G — Purchase → payables → accounting

```
Purchase / GRN
  → Vendor bill / AP
  → Payments / cash / bank
  → Journal + COA
  → Accounting reports / day book / ledgers
```

### Flow H — HR → payroll

```
Employees + attendance + leave + staff food
  → Payroll run
  → Salary slips
  → Accounting payroll / cash impact
```

### Flow I — Delivery order

```
POS mode = Delivery
  → Capture customer / phone / address / charge
  → Assign rider
  → KOT + pack
  → Rider mobile tracks delivery
  → Collect payment / close
  → Delivery report
```

### Flow J — Guest QR menu (no order)

```
Staff opens Menu → Customer menu QR
  → Print / share QR
  → Guest scans → /m/{slug}
  → Views that restaurant’s active menu only
```

### Flow K — End of day / closing

```
Settle open tables / bills
  → Cashier out / cash report / over-short
  → Cash drawer close (counted cash)
  → Closing page: pause orders → close kitchen → run Z-report → verify backup → close day
  → Day book / P&L / expense review
```

### Flow L — Printing from mobile

```
Waiter places order on phone
  → Silent print mode (Live cloud or LAN :9740)
  → Desktop EXE prints KOT/bill on assigned printer
  → No phone popup if Auto path succeeds
```

---

## 6. Ice Cream Bar (Scoops) — same family

- Shares restaurant POS / kitchen / tables APIs (backend restaurant–ice_cream family).  
- Product branding: Scoops; daily sheet heavily used.  
- Staff assigned to restaurant family can cross-login ice-cream-bar (and vice versa) when policy allows.

---

## 7. Other Azra OS systems — functions summary

### 7.1 Pharmacy ERP

- Counter POS / sale window  
- Medicines, batches, expiry  
- Suppliers, purchase, GRN  
- Inventory, schemes/pricing (as implemented)  
- Finance / accounting  
- Regulatory-oriented workflows  

### 7.2 Medical Distribution (Azra OS Dist)

- Trade customers  
- Order booking / sale window  
- Pricing schemes  
- Delivery + POD  
- Collections / recovery  
- Field force / PJP / territory  
- Supplier & inventory depth  
- A4 wholesale print documents  

### 7.3 General Store ERP

- Retail products & categories  
- Store POS checkout  
- Warehouses / stock  
- Purchases & suppliers  
- Store accounting & reports  

### 7.4 EducationFlow

- Admissions & students  
- Academics / batches  
- Fees  
- Exams  
- Certificates / campus admin  

### 7.5 MobiZone

- Buy / sell phones  
- IMEI stock & search  
- CNIC photo capture flows  
- Shopkeeper ledgers  
- Bank / expenses / contra / vouchers  
- WhatsApp statements / printable P&L  
- Mobile + `mobizone-web` clients  

### 7.6 Embroidery Factory

- Parties, designs, machines  
- Jobs / CN / daily production  
- QC, packing, delivery  
- Piece-rate payroll & MIS  

### 7.7 Taqreeb Hall Management

- Hall calendar & bookings  
- Customers & payments  
- Banquet POS / kitchen (event)  
- Expenses, HR, reports, AI assistant  

---

## 8. Capability gates (restaurant POS control)

| Capability | Meaning |
| --- | --- |
| `pops.pos.void` | Void / remove lines |
| `pops.pos.discount` | Discount override |
| `pops.closing.report` | Z-report / closing |
| `pops.kitchen.bump` | Bump KOT on kitchen board |

Values typically: `allow` / `deny` / `pin` (manager PIN required).

---

## 9. Installers & editions

| Installer | Desktop name | Includes |
| --- | --- | --- |
| `installer:restaurant` | Restaurant Management System | Restaurant UI only |
| `installer:pharmacy` | Pharmacy Management System | Pharmacy only |
| `installer:general-store` | General Store Management System | Store only |
| `installer:education` | EducationFlow | Education only |
| Suite | Azra OS Universal / Platform Launcher | All systems + picker |

Auto-update feeds publish under Azra OS GitHub update repos (`zivra-desktop-updates`, etc.).

---

## 10. Quick reference — restaurant order-type matrix

| Order type | Table | Kitchen KOT | Rider | Typical pay point |
| --- | --- | --- | --- | --- |
| Dine-in | Required | Yes | No | At table / cashier |
| Takeaway | Optional / none | Yes | No | Counter |
| Delivery | No | Yes | Yes | On delivery or prepaid |
| Online Orders | No | Yes | Optional | Per channel rules |
| Foodpanda Orders | No | Yes | Aggregator | Aggregator / counter |
| Staff Food | Optional | Yes | No | Staff deduction / guest pay |

---

## 11. Key source files (for engineers)

| Concern | Path |
| --- | --- |
| System catalog | `apps/launcher/src/lib/businessSystems.ts` |
| Restaurant routes | `apps/launcher/src/routes/restaurantRoutes.tsx` |
| Nav labels | `apps/launcher/src/pops/spec/modules.ts` |
| Architecture master | `docs/ARCHITECTURE.md` |
| Printer workflow | `docs/printer-workflow.md` |
| POS screen | `apps/launcher/src/pops/pages/modules/PosPage.tsx` |
| Roles / capabilities | `packages/contracts/src/users.ts` |
| Public QR menu | `apps/launcher/src/pages/PublicMenuPage.tsx` |
| Installers | `apps/launcher/INSTALLER.md` |

---

## 12. Document purpose

This file is the **single** Azra OS My POS consolidated reference for:

1. Product identity (Azra OS only)  
2. Full restaurant function list (what each module does)  
3. All major restaurant business flows and variations  
4. Shared platform flows (auth, branch, print, sync, tax, closing)  
5. Brief coverage of other Azra OS verticals in the same suite  

No other companies’ products are in scope.

---

*End of document — Azra OS My POS System Business Flows & Features*
