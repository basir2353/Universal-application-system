/** Warm lazy page chunks on hover/focus so the next click feels instant. */

const warmed = new Set<string>();

function warm(key: string, loader: () => Promise<unknown>): void {
  if (warmed.has(key)) return;
  warmed.add(key);
  void loader().catch(() => {
    warmed.delete(key);
  });
}

/** Map `/pops/...` path to its lazy module import. */
export function prefetchPopsPath(to: string): void {
  const path = to.replace(/^\/pops\/?/, "").split("?")[0] ?? "";
  if (!path) return;

  // Hot restaurant / shared modules first
  if (path === "dashboard" || path.startsWith("dashboard/")) {
    warm("dashboard", () => import("../pops/pages/PopsDashboardPage"));
    return;
  }
  if (path === "assistant" || path.startsWith("assistant/")) {
    warm("assistant", () => import("../pops/pages/modules/RestaurantAiAssistantPage"));
    return;
  }
  if (path === "pos" || path.startsWith("pos/")) {
    warm("pos", () => import("../pops/pages/modules/PosPage"));
    return;
  }
  if (path === "orders" || path.startsWith("orders/")) {
    warm("orders", () => import("../pops/pages/modules/OrdersPage"));
    return;
  }
  if (path === "kitchen" || path.startsWith("kitchen/")) {
    warm("kitchen", () => import("../pops/pages/modules/KitchenPage"));
    return;
  }
  if (path === "menu" || path.startsWith("menu/")) {
    warm("menu", () => import("../pops/pages/modules/MenuPage"));
    return;
  }
  if (path === "customer-menu" || path.startsWith("customer-menu/")) {
    warm("customer-menu", () => import("../pops/pages/modules/CustomerMenuPage"));
    return;
  }
  if (path === "tables" || path.startsWith("tables/")) {
    warm("tables", () => import("../pops/pages/modules/TablesPage"));
    return;
  }
  if (path === "reservations" || path.startsWith("reservations/")) {
    warm("reservations", () => import("../pops/pages/modules/ReservationsPage"));
    return;
  }
  if (path === "settings" || path.startsWith("settings/")) {
    warm("settings", () => import("../pops/pages/modules/SettingsPage"));
    return;
  }
  if (path === "printer" || path.startsWith("printer/")) {
    warm("settings", () => import("../pops/pages/modules/SettingsPage"));
    return;
  }
  if (path === "auth" || path.startsWith("auth/")) {
    warm("auth", () => import("../pops/pages/modules/AuthPage"));
    return;
  }
  if (path.startsWith("accounting")) {
    warm("accounting", () => import("../pops/pages/modules/AccountingPage"));
    return;
  }
  if (path.startsWith("distribution")) {
    warm("dist-ps", () => import("../distribution/pages/DistributionPsWindowPage"));
    if (path.includes("orders") || path.includes("sale")) {
      warm("dist-orders", () => import("../distribution/pages/DistributionOrdersPage"));
    }
    return;
  }
  if (path.startsWith("pharmacy")) {
    warm("pharm-pos", () => import("../pharmacy/pages/PharmacyPosPage"));
    return;
  }
  if (path.startsWith("store") || path.includes("general-store")) {
    warm("store-pos", () => import("../store/pages/StorePosPage"));
    return;
  }
  if (path.startsWith("mobizone")) {
    warm("mz-dash", () => import("../mobizone/pages/MobizoneDashboardPage"));
    return;
  }
  if (path.startsWith("embroidery")) {
    warm("emb-dash", () => import("../embroidery/pages/EmbroideryDashboardPage"));
    return;
  }
  if (path.startsWith("taqreeb")) {
    warm("tq-dash", () => import("../taqreeb/pages/TaqreebDashboardPage"));
    if (path.includes("pos")) {
      warm("tq-pos", () => import("../taqreeb/pages/TaqreebPosPage"));
    }
    return;
  }
  if (path.startsWith("education")) {
    warm("edu-dash", () => import("../education/pages/EducationDashboardPage"));
  }
}
