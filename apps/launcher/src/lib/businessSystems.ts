import {
  popsNavItems,
  type PopsNavGroup,
  type PopsNavItem,
  type PopsNavLink,
} from "../pops/spec/modules";
import { pharmacyNavItems } from "../pharmacy/spec/nav";
import { distributionNavItems } from "../distribution/spec/nav";
import { storeNavItems } from "../store/spec/nav";
import { educationNavItems, filterEducationNavByModules } from "../education/spec/nav";
import { mobizoneNavItems } from "../mobizone/spec/nav";
import { embroideryNavItems } from "../embroidery/spec/nav";
import { taqreebNavItems } from "../taqreeb/spec/nav";
import { frontendIdToSystemType, systemTypeToFrontendId, type SystemType } from "@platform/contracts";

export type BusinessSystemId =
  | "restaurant"
  | "ice-cream-bar"
  | "pharmacy"
  | "distribution"
  | "general-store"
  | "education"
  | "mobizone"
  | "embroidery"
  | "taqreeb";

export type BusinessSystem = {
  id: BusinessSystemId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  accentClass: string;
  iconLetter: string;
  gradientClass: string;
  /** Route prefix for the ERP shell (shared across systems for now). */
  routePrefix: string;
  hiddenNavPaths: Set<string>;
};

const restaurantHidden = new Set<string>();
const distributionHidden = new Set([
  "menu",
  "tables",
  "kitchen",
  "waiter",
  "delivery",
  "pos",
  "orders",
  "bills",
  "dashboard",
  "inventory/recipes",
  "inventory/ingredients",
  "manufacturing",
  "content",
]);
const pharmacyHidden = new Set([
  "menu",
  "tables",
  "kitchen",
  "waiter",
  "delivery",
  "pos",
  "orders",
  "bills",
  "inventory/recipes",
  "manufacturing",
  "content",
]);
const generalStoreHidden = new Set([
  "menu",
  "tables",
  "kitchen",
  "waiter",
  "delivery",
  "inventory/recipes",
  "inventory/ingredients",
  "manufacturing",
  "content",
]);
const educationHidden = new Set([
  "menu",
  "tables",
  "kitchen",
  "waiter",
  "delivery",
  "pos",
  "orders",
  "bills",
  "inventory/recipes",
  "inventory/ingredients",
  "manufacturing",
  "content",
]);

export const businessSystems: Record<BusinessSystemId, BusinessSystem> = {
  restaurant: {
    id: "restaurant",
    name: "Restaurant ERP",
    shortName: "Azra OS",
    tagline: "Full-service restaurant operations",
    description: "POS, kitchen, tables, menu, inventory, HR, and compliance for restaurants.",
    accentClass: "text-amber-400",
    iconLetter: "A",
    gradientClass: "from-amber-400 to-amber-600",
    routePrefix: "/pops",
    hiddenNavPaths: restaurantHidden,
  },
  "ice-cream-bar": {
    id: "ice-cream-bar",
    name: "Ice Cream Bar",
    shortName: "Scoops",
    tagline: "Gelato parlour operations",
    description: "POS, kitchen, and parlour workflows for scoop shops and dessert bars.",
    accentClass: "text-[#2563EB]",
    iconLetter: "S",
    gradientClass: "from-[#1E4A7A] to-[#38BDF8]",
    routePrefix: "/pops",
    hiddenNavPaths: restaurantHidden,
  },
  pharmacy: {
    id: "pharmacy",
    name: "Pharmacy ERP",
    shortName: "Pharmacy",
    tagline: "Dispensing, stock, and retail billing",
    description: "Counter POS, drug inventory, purchases, accounting, and regulatory workflows.",
    accentClass: "text-emerald-400",
    iconLetter: "Rx",
    gradientClass: "from-emerald-400 to-teal-600",
    routePrefix: "/pops",
    hiddenNavPaths: pharmacyHidden,
  },
  distribution: {
    id: "distribution",
    name: "Medical Distribution",
    shortName: "Azra OS Dist",
    tagline: "Wholesale booking, field force, and recovery",
    description:
      "Order booking, trade customers, deliveries, collections, territory/PJP, and pricing schemes.",
    accentClass: "text-cyan-400",
    iconLetter: "A",
    gradientClass: "from-cyan-400 to-blue-600",
    routePrefix: "/pops",
    hiddenNavPaths: distributionHidden,
  },
  "general-store": {
    id: "general-store",
    name: "General Store ERP",
    shortName: "Store",
    tagline: "Retail POS and stock management",
    description: "Checkout, categories, suppliers, purchases, and store accounting.",
    accentClass: "text-sky-400",
    iconLetter: "G",
    gradientClass: "from-sky-400 to-indigo-600",
    routePrefix: "/pops",
    hiddenNavPaths: generalStoreHidden,
  },
  education: {
    id: "education",
    name: "EducationFlow Management System",
    shortName: "EducationFlow",
    tagline: "School • Academy • College Management System",
    description:
      "Separate school/college/academy ERP — admissions, students, academics, fees, exams, certificates, and campus administration.",
    accentClass: "text-blue-400",
    iconLetter: "Ed",
    gradientClass: "from-blue-500 to-slate-700",
    routePrefix: "/pops",
    hiddenNavPaths: educationHidden,
  },
  mobizone: {
    id: "mobizone",
    name: "MobiZone ERP",
    shortName: "MobiZone",
    tagline: "Mobile buy · sell · IMEI stock",
    description:
      "Buy/sell phones with CNIC photos, shopkeeper ledgers, bank accounts, IMEI search, WhatsApp statements, and printable P&L.",
    accentClass: "text-teal-400",
    iconLetter: "MZ",
    gradientClass: "from-slate-800 to-teal-600",
    routePrefix: "/pops",
    hiddenNavPaths: new Set([
      "menu",
      "tables",
      "kitchen",
      "waiter",
      "delivery",
      "inventory/recipes",
      "inventory/ingredients",
      "manufacturing",
      "content",
    ]),
  },
  embroidery: {
    id: "embroidery",
    name: "Embroidery Factory Management System",
    shortName: "Embroidery",
    tagline: "Designs, machines, jobs, and factory ERP",
    description:
      "Factory-native embroidery ERP — parties, CN, daily production sheet, job bills, piece-rate payroll, and MIS.",
    accentClass: "text-teal-400",
    iconLetter: "E",
    gradientClass: "from-teal-500 to-slate-700",
    routePrefix: "/pops",
    // Hide every restaurant / ice-cream / POS path — factory shell only.
    hiddenNavPaths: new Set([
      "menu",
      "tables",
      "kitchen",
      "waiter",
      "delivery",
      "pos",
      "orders",
      "bills",
      "dashboard",
      "daily-sheet",
      "inventory/recipes",
      "inventory/ingredients",
      "manufacturing",
      "content",
      "multi-branch",
      "sync",
      "closing",
      "tax",
    ]),
  },
  taqreeb: {
    id: "taqreeb",
    name: "Taqreeb Hall Management",
    shortName: "Taqreeb",
    tagline: "Marriage halls, bookings, and banquets",
    description:
      "Banquet ERP — hall calendar, customer bookings, payments, expenses, HR, reports, and AI assistant.",
    accentClass: "text-rose-400",
    iconLetter: "Tq",
    gradientClass: "from-rose-500 to-violet-700",
    routePrefix: "/pops",
    hiddenNavPaths: new Set([
      "menu",
      "tables",
      "kitchen",
      "waiter",
      "delivery",
      "pos",
      "orders",
      "bills",
      "dashboard",
      "daily-sheet",
      "inventory/recipes",
      "inventory/ingredients",
      "manufacturing",
      "content",
      "multi-branch",
      "sync",
      "closing",
      "tax",
      "accounting",
      "hr",
      "store",
      "inventory",
    ]),
  },
};

export const businessSystemList: BusinessSystem[] = [
  businessSystems.restaurant,
  businessSystems["ice-cream-bar"],
  businessSystems.pharmacy,
  businessSystems.distribution,
  businessSystems["general-store"],
  businessSystems.education,
  businessSystems.mobizone,
  businessSystems.embroidery,
  businessSystems.taqreeb,
];

/** Backend-provisioned ERP types Super Admin can create. */
export const provisionableBusinessSystems: BusinessSystem[] = businessSystemList;

export function isBusinessSystemId(value: string): value is BusinessSystemId {
  return (
    value === "restaurant" ||
    value === "ice-cream-bar" ||
    value === "pharmacy" ||
    value === "distribution" ||
    value === "general-store" ||
    value === "education" ||
    value === "mobizone" ||
    value === "embroidery" ||
    value === "taqreeb"
  );
}

/** Restaurant POS APIs and JWT `restaurant` also cover Ice Cream Bar. */
export function isRestaurantFamilySystem(id: BusinessSystemId): boolean {
  return id === "restaurant" || id === "ice-cream-bar";
}

/** True when a JWT-assigned system may open the selected launcher system. */
export function assignedSystemAllows(
  assigned: BusinessSystemId | null | undefined,
  selected: BusinessSystemId,
): boolean {
  if (!assigned) return true;
  if (assigned === selected) return true;
  // Restaurant family shares POS/menu staff — allow either direction.
  if (isRestaurantFamilySystem(assigned) && isRestaurantFamilySystem(selected)) return true;
  return false;
}

export function getBusinessSystem(id: BusinessSystemId): BusinessSystem {
  return businessSystems[id];
}

export function getSystemHomePath(_id: BusinessSystemId): string {
  return "/pops";
}

/** Map JWT / DB system type onto the frontend ERP shell id. */
export function businessSystemIdFromSystemType(
  systemType: string | null | undefined,
): BusinessSystemId | null {
  if (!systemType) return null;
  if (systemType === "grocery" || systemType === "retail") return "general-store";
  if (systemType === "ice_cream" || systemType === "ice-cream" || systemType === "ice-cream-bar") {
    return "ice-cream-bar";
  }
  const frontend = systemTypeToFrontendId(systemType as SystemType);
  return isBusinessSystemId(frontend) ? frontend : null;
}

export function systemTypeForBusinessSystemId(id: BusinessSystemId): SystemType {
  if (id === "ice-cream-bar") return "ice_cream";
  return frontendIdToSystemType(id) ?? "restaurant";
}

/** First ERP screen after auth — skips redirect-only `/pops` hop. */
export function getErpEntryPath(systemId: BusinessSystemId, hasBranch: boolean): string {
  if (!hasBranch) return "/pops/branches";
  if (systemId === "pharmacy") {
    return "/pops/pharmacy/pos";
  }
  if (systemId === "distribution") {
    return "/pops/distribution/ps";
  }
  if (systemId === "general-store") {
    return "/pops/store/pos";
  }
  if (systemId === "education") {
    return "/pops/education/dashboard";
  }
  if (systemId === "mobizone") {
    return "/pops/mobizone/dashboard";
  }
  if (systemId === "embroidery") {
    return "/pops/embroidery/dashboard";
  }
  if (systemId === "taqreeb") {
    return "/pops/taqreeb/dashboard";
  }
  // Restaurant dashboard is admin-only; callers with a role should use erpEntryPathForRole.
  return "/pops/pos";
}

/** Shared across restaurant / pharmacy / distribution / general-store (must not be treated as restaurant-only). */
const SHARED_ERP_PATH_PREFIXES = [
  "auth",
  "notifications",
  "settings",
  "tax",
  "printer",
  "closing",
  "security",
  "sync",
  "multi-branch",
  "accounting",
  "hr",
] as const;

function isSharedErpSubpath(sub: string): boolean {
  if (!sub || sub === "branches") return true;
  return SHARED_ERP_PATH_PREFIXES.some((p) => sub === p || sub.startsWith(`${p}/`));
}

/** Infer business system from the current `/pops` route, when unambiguous. */
export function resolveBusinessSystemFromPath(pathname: string): BusinessSystemId | null {
  if (pathname.startsWith("/pops/pharmacy/") || pathname === "/pops/pharmacy") {
    return "pharmacy";
  }
  if (pathname.startsWith("/pops/distribution/") || pathname === "/pops/distribution") {
    return "distribution";
  }
  if (pathname.startsWith("/pops/store/") || pathname === "/pops/store") {
    return "general-store";
  }
  if (pathname.startsWith("/pops/education/") || pathname === "/pops/education") {
    return "education";
  }
  if (pathname.startsWith("/pops/mobizone/") || pathname === "/pops/mobizone") {
    return "mobizone";
  }
  if (pathname.startsWith("/pops/embroidery/") || pathname === "/pops/embroidery") {
    return "embroidery";
  }
  if (pathname.startsWith("/pops/taqreeb/") || pathname === "/pops/taqreeb") {
    return "taqreeb";
  }
  return null;
}

/** True for restaurant-only screens (not pharmacy, store, distribution, education, mobizone, or shared ERP modules). */
export function isRestaurantExclusivePath(pathname: string): boolean {
  const sub = String(pathname ?? "")
    .replace(/^\/pops\/?/, "")
    .replace(/\/$/, "");
  if (sub.startsWith("pharmacy/") || sub === "pharmacy") return false;
  if (sub.startsWith("distribution/") || sub === "distribution") return false;
  if (sub.startsWith("store/") || sub === "store") return false;
  if (sub.startsWith("education/") || sub === "education") return false;
  if (sub.startsWith("mobizone/") || sub === "mobizone") return false;
  if (sub.startsWith("embroidery/") || sub === "embroidery") return false;
  if (sub.startsWith("taqreeb/") || sub === "taqreeb") return false;
  if (isSharedErpSubpath(sub)) return false;
  return true;
}

/**
 * Shared restaurant/store modules that embroidery factory must not use
 * (accounts/HR/store inventory). Auth + settings remain allowed.
 */
/** Shared restaurant/store modules that taqreeb must not use (dedicated finance/HR pages). */
export function isTaqreebForbiddenSharedPath(pathname: string): boolean {
  const sub = String(pathname ?? "")
    .replace(/^\/pops\/?/, "")
    .replace(/\/$/, "");
  if (!sub) return false;
  if (sub === "auth" || sub.startsWith("auth/")) return false;
  if (sub === "settings" || sub.startsWith("settings/")) return false;
  if (sub === "branches" || sub.startsWith("branches/")) return false;
  const blocked = ["accounting", "hr", "store", "inventory", "pos", "menu", "tables", "kitchen", "waiter"];
  return blocked.some((p) => sub === p || sub.startsWith(`${p}/`));
}

export function isEmbroideryForbiddenSharedPath(pathname: string): boolean {
  const sub = String(pathname ?? "")
    .replace(/^\/pops\/?/, "")
    .replace(/\/$/, "");
  if (!sub) return false;
  if (sub === "auth" || sub.startsWith("auth/")) return false;
  if (sub === "settings" || sub.startsWith("settings/")) return false;
  if (sub === "branches" || sub.startsWith("branches/")) return false;
  const blocked = [
    "accounting",
    "hr",
    "store",
    "inventory",
    "pos",
    "menu",
    "tables",
    "kitchen",
    "waiter",
    "daily-sheet",
    "manufacturing",
    "printer",
    "closing",
    "tax",
    "cash-drawer",
  ];
  return blocked.some((p) => sub === p || sub.startsWith(`${p}/`));
}

function filterNavItem(item: PopsNavItem, hidden: Set<string>): PopsNavItem | null {
  if (item.type === "link") {
    return hidden.has(item.path) ? null : item;
  }
  const children = item.children.filter((c) => !hidden.has(c.path));
  if (children.length === 0) return null;
  if (children.length === 1) {
    const only = children[0]!;
    const link: PopsNavLink = { type: "link", path: only.path, label: only.label };
    return link;
  }
  const group: PopsNavGroup = { type: "group", label: item.label, children };
  return group;
}

export function getNavItemsForSystem(
  id: BusinessSystemId,
  options?: { educationModules?: { moduleKey: string; enabled: boolean }[] | null },
): PopsNavItem[] {
  if (id === "pharmacy") {
    return pharmacyNavItems;
  }
  if (id === "distribution") {
    return distributionNavItems;
  }
  if (id === "general-store") {
    return storeNavItems;
  }
  if (id === "education") {
    return filterEducationNavByModules(educationNavItems, options?.educationModules);
  }
  if (id === "mobizone") {
    return mobizoneNavItems;
  }
  if (id === "embroidery") {
    return embroideryNavItems;
  }
  if (id === "taqreeb") {
    return taqreebNavItems;
  }
  const hidden = businessSystems[id].hiddenNavPaths;
  const out: PopsNavItem[] = [];
  for (const item of popsNavItems) {
    const filtered = filterNavItem(item, hidden);
    if (filtered) out.push(filtered);
  }
  return out;
}
