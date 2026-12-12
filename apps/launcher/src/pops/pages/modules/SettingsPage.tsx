import { Button } from "@platform/ui";
import type { DataResetScope } from "@platform/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { usePopsStore } from "../../../stores/popsStore";
import { useSessionStore } from "../../../stores/sessionStore";
import {
  fetchBusinessProfile,
  resetOrgData,
  updatePopsBranch,
} from "../../api/operations";
import { useActiveSystemId } from "../../../hooks/useActiveSystemId";
import { getBusinessSystem, isRestaurantFamilySystem } from "../../../lib/businessSystems";
import {
  DEFAULT_POS_SETTINGS,
  loadPosSettings,
  normalizePosSettings,
  posSettingsFromTaxApi,
  savePosSettings,
  savePosSettingsSynced,
  type PosSettings,
} from "../../lib/posSettings";
import { POS_ORDER_MODES, type PosOrderMode } from "../../lib/posOrderMode";
import {
  DEFAULT_POS_ORDER_MODE_VISIBILITY,
  loadPosOrderModeVisibility,
  normalizePosOrderModeVisibility,
  POS_ORDER_MODE_VISIBILITY_KEYS,
  savePosOrderModeVisibility,
  type PosOrderModeVisibility,
} from "../../lib/posOrderModeVisibility";
import {
  applyOrderNumberStart,
  peekNextOrderRef,
} from "../../lib/orderNumber";
import {
  defaultOrderNumberSettings,
  loadOrderNumberSettings,
  normalizeOrderNumberSettings,
  previewOrderRef,
  saveOrderNumberSettings,
  type OrderNumberSettings,
} from "../../lib/orderNumberSettings";
import { fetchTaxSettings } from "../../api/accounting";
import {
  loadBillPrintSettings,
  saveBillPrintSettings,
} from "../../lib/billPrintSettings";
import {
  authorizeTerminal,
  getOrCreateTerminalId,
  loadAuthorizedTerminals,
  revokeTerminal,
} from "../../lib/terminalAuth";
import { computeTicketTotals } from "../../lib/posDiscount";
import { DashboardBusinessDaySettings } from "../../components/dashboard/DashboardBusinessDaySettings";
import { TaxAuthoritySettingsPanel } from "../../components/TaxAuthoritySettingsPanel";
import { AiCameraMonitoringSettingsPanel } from "../../components/AiCameraMonitoringSettingsPanel";
import {
  isTaxAuthorityEnabled,
  useTaxAuthorityFeatures,
} from "../../hooks/useTaxAuthorityFeatures";
import {
  isAiCameraMonitoringAllowed,
  useAiCameraFeatures,
} from "../../hooks/useAiCameraFeatures";
import { ThemeToggle } from "../../../components/ThemeToggle";
import { useThemeStore } from "../../../stores/themeStore";
import {
  loadUiSpacing,
  setUiSpacing,
  UI_SPACING_CHANGED_EVENT,
  UI_SPACING_OPTIONS,
  type UiSpacingDensity,
} from "../../../lib/uiSpacing";
import {
  loadDistSaleWindowSettings,
  saveDistSaleWindowSettings,
  type DistSaleWindowSettings,
} from "../../../distribution/lib/distSaleWindowSettings";
import {
  DeliveryChargesSettingsPanel,
  HappyHourSettingsPanel,
  StockAlertsSettingsPanel,
} from "../../components/SettingsExtraPanels";
import { hasAnyPermission, sessionCanManageUsers } from "../../lib/roleAccess";
import { PageHeader } from "../../ui/PageHeader";
import { fieldInputClass } from "../../lib/themeClasses";

const PrinterPageLazy = lazy(() =>
  import("./PrinterPage").then((m) => ({ default: m.PrinterPage })),
);
const SecurityPageLazy = lazy(() =>
  import("./SecurityPage").then((m) => ({ default: m.SecurityPage })),
);

type SettingsTabId =
  | "branch"
  | "appearance"
  | "pos"
  | "orders"
  | "business-day"
  | "terminals"
  | "tax-authority"
  | "ai-camera"
  | "delivery"
  | "stock-alerts"
  | "happy-hour"
  | "printer"
  | "security"
  | "data-reset";

const SETTINGS_TABS: { id: SettingsTabId; label: string; restaurantOnly?: boolean }[] = [
  { id: "branch", label: "Branch" },
  { id: "appearance", label: "Appearance" },
  { id: "pos", label: "POS & tax" },
  { id: "orders", label: "Order numbers" },
  { id: "business-day", label: "Business day" },
  { id: "terminals", label: "Terminals" },
  { id: "tax-authority", label: "FBR / PRA" },
  { id: "ai-camera", label: "AI Camera", restaurantOnly: true },
  { id: "delivery", label: "Delivery", restaurantOnly: true },
  { id: "stock-alerts", label: "Stock alerts" },
  { id: "happy-hour", label: "Happy hour", restaurantOnly: true },
  { id: "printer", label: "Printer settings" },
  { id: "security", label: "Security" },
  { id: "data-reset", label: "Data reset" },
];

function SettingsTabBar(props: {
  tabs: { id: SettingsTabId; label: string }[];
  active: SettingsTabId;
  onChange: (id: SettingsTabId) => void;
}): JSX.Element {
  return (
    <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900/40">
      {props.tabs.map((tab) => {
        const on = props.active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => props.onChange(tab.id)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
              on
                ? "bg-[color:var(--brand)] text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

type OrderTypeChargeKey = {
  service: keyof PosSettings;
  tax: keyof PosSettings;
};

const ORDER_TYPE_CHARGE_KEYS: Record<PosOrderMode, OrderTypeChargeKey> = {
  "dine-in": { service: "serviceOnDineIn", tax: "taxOnDineIn" },
  takeaway: { service: "serviceOnTakeaway", tax: "taxOnTakeaway" },
  delivery: { service: "serviceOnDelivery", tax: "taxOnDelivery" },
  online: { service: "serviceOnOnline", tax: "taxOnOnline" },
  foodpanda: { service: "serviceOnFoodpanda", tax: "taxOnFoodpanda" },
  "staff-food": { service: "serviceOnStaffFood", tax: "taxOnStaffFood" },
};

const DATA_RESET_OPTIONS: {
  scope: DataResetScope;
  title: string;
  detail: string;
  /** When set, only these systems see the option. Omit = all systems. */
  systems?: Array<
    "restaurant" | "ice-cream-bar" | "pharmacy" | "distribution" | "general-store" | "education"
  >;
}[] = [
  {
    scope: "hr",
    title: "HR reset",
    detail:
      "Removes employees, payroll, advances, attendance, leave, and staff food. Login accounts stay.",
  },
  {
    scope: "restaurant",
    title: "Restaurant reset",
    detail:
      "Removes sales, bills, kitchen tickets, cash sessions, journals, expenses, inventory movements, and zeros stock balances. Menu and users stay.",
    systems: ["restaurant", "ice-cream-bar"],
  },
  {
    scope: "all",
    title: "All data reset",
    detail:
      "Full wipe of transactional data for this business (sales, stock movements, journals, HR). Users and catalogue stay. Dashboard and P&L go to zero.",
  },
];

function DataResetPanel(props: {
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}): JSX.Element {
  const systemId = useActiveSystemId();
  const restaurantUi = isRestaurantFamilySystem(systemId);
  const options = DATA_RESET_OPTIONS.filter(
    (o) => !o.systems || o.systems.includes(systemId),
  );
  const [scope, setScope] = useState<DataResetScope>(restaurantUi ? "restaurant" : "hr");
  const [confirmText, setConfirmText] = useState("");
  const profile = useQuery({
    queryKey: ["operations", "business-profile"],
    queryFn: fetchBusinessProfile,
  });
  const businessName = profile.data?.name ?? "";

  useEffect(() => {
    if (!options.some((o) => o.scope === scope)) {
      setScope(options[0]?.scope ?? "hr");
    }
  }, [options, scope]);

  const resetMut = useMutation({
    mutationFn: () => resetOrgData(scope, confirmText),
    onSuccess: (result) => {
      setConfirmText("");
      props.onNotice(result.message);
    },
    onError: (err) => {
      props.onError(err instanceof Error ? err.message : "Data reset failed");
    },
  });

  const confirmOk =
    confirmText.trim().toLowerCase() === "reset" ||
    (businessName.length > 0 &&
      confirmText.trim().toLowerCase() === businessName.trim().toLowerCase());

  const selected = options.find((o) => o.scope === scope) ?? options[0]!;

  return (
    <section className="max-w-xl space-y-3 rounded-xl border border-red-300 bg-red-50 p-4 dark:border-red-900/60 dark:bg-red-950/30">
      <h3 className="text-sm font-semibold text-red-900 dark:text-red-100">Data reset</h3>
      <p className="text-xs text-red-800/90 dark:text-red-200/90">
        Permanently delete module data for this business. This cannot be undone. Type{" "}
        <span className="font-semibold">RESET</span>
        {businessName ? (
          <>
            {" "}
            or the business name <span className="font-semibold">“{businessName}”</span>
          </>
        ) : null}{" "}
        to confirm.
      </p>

      <div className="space-y-2">
        {options.map((opt) => (
          <label
            key={opt.scope}
            className="flex cursor-pointer gap-2 rounded-lg border border-red-200/80 bg-white/70 px-3 py-2 dark:border-red-900/50 dark:bg-slate-950/40"
          >
            <input
              type="radio"
              name="data-reset-scope"
              className="mt-1"
              checked={scope === opt.scope}
              onChange={() => setScope(opt.scope)}
            />
            <span>
              <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                {opt.title}
              </span>
              <span className="mt-0.5 block text-[11px] text-slate-600 dark:text-slate-400">
                {opt.detail}
              </span>
            </span>
          </label>
        ))}
      </div>

      <label className="block text-xs font-medium text-red-900 dark:text-red-100">
        Confirm
        <input
          className={`mt-1 w-full ${fieldInputClass}`}
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder={businessName || "RESET"}
          autoComplete="off"
        />
      </label>

      <Button
        type="button"
        variant="ghost"
        className="text-xs text-red-700 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/40"
        disabled={resetMut.isPending || !confirmOk}
        onClick={() => {
          if (
            !window.confirm(
              `Reset ${selected.title.replace(/ reset$/i, "")} data? Deleted rows cannot be recovered.`,
            )
          ) {
            return;
          }
          resetMut.mutate();
        }}
      >
        {resetMut.isPending ? "Resetting…" : `Run ${selected.title.toLowerCase()}`}
      </Button>
    </section>
  );
}

export function SettingsPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const branch = usePopsStore((s) => s.branch);
  const setBranch = usePopsStore((s) => s.setBranch);
  const claims = useSessionStore((s) => s.claims);
  const themeMode = useThemeStore((s) => s.mode);
  const systemId = useActiveSystemId();
  const restaurantUi = isRestaurantFamilySystem(systemId);
  const systemName = getBusinessSystem(systemId).shortName;
  const visibleTabs = useMemo(
    () => SETTINGS_TABS.filter((t) => !t.restaurantOnly || restaurantUi),
    [restaurantUi],
  );
  const tabFromUrl = searchParams.get("tab") as SettingsTabId | null;
  const activeTab: SettingsTabId = visibleTabs.some((t) => t.id === tabFromUrl)
    ? (tabFromUrl as SettingsTabId)
    : "branch";

  function setActiveTab(id: SettingsTabId): void {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", id);
        return next;
      },
      { replace: true },
    );
  }
  const [saved, setSaved] = useState<PosSettings>(DEFAULT_POS_SETTINGS);
  const [draft, setDraft] = useState<PosSettings>(DEFAULT_POS_SETTINGS);
  const [modeVisibilityDraft, setModeVisibilityDraft] = useState<PosOrderModeVisibility>(
    DEFAULT_POS_ORDER_MODE_VISIBILITY,
  );
  const [distSaleDraft, setDistSaleDraft] = useState<DistSaleWindowSettings>(() =>
    loadDistSaleWindowSettings(),
  );
  const [orderNumDraft, setOrderNumDraft] = useState<OrderNumberSettings>(() =>
    defaultOrderNumberSettings(),
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [taxError, setTaxError] = useState<string | null>(null);
  const [branchDraft, setBranchDraft] = useState({ name: "", city: "", code: "" });
  const [uiSpacing, setUiSpacingState] = useState<UiSpacingDensity>(() => loadUiSpacing());
  const terminalId = getOrCreateTerminalId();

  useEffect(() => {
    function onSpacingChanged(event: Event): void {
      const detail = (event as CustomEvent<{ density?: UiSpacingDensity }>).detail;
      setUiSpacingState(detail?.density ? detail.density : loadUiSpacing());
    }
    window.addEventListener(UI_SPACING_CHANGED_EVENT, onSpacingChanged);
    return () => window.removeEventListener(UI_SPACING_CHANGED_EVENT, onSpacingChanged);
  }, []);
  const taxFeatures = useTaxAuthorityFeatures();
  const taxUnlockedBySuperAdmin = isTaxAuthorityEnabled(taxFeatures.data);
  const aiCameraFeatures = useAiCameraFeatures();
  const aiCameraUnlockedBySuperAdmin = isAiCameraMonitoringAllowed(aiCameraFeatures.data);

  const canManageTaxFeatures =
    sessionCanManageUsers(claims) ||
    hasAnyPermission(claims?.permissions, ["pops.accounting.manage", "pops.users.manage"]);
  /** Settings FBR/PRA toggles only after Super Admin enables tax for this business. */
  const showTaxFeatureToggles = canManageTaxFeatures && taxUnlockedBySuperAdmin;
  const canManageAiCamera = canManageTaxFeatures;
  const showAiCameraToggles =
    restaurantUi && canManageAiCamera && aiCameraUnlockedBySuperAdmin;
  const canEditBranch = hasAnyPermission(claims?.permissions, [
    "pops.menu.manage",
    "pops.multi_branch.manage",
    "*",
  ]);
  const canResetData = sessionCanManageUsers(claims);

  const authorizedTerminals = useMemo(
    () => loadAuthorizedTerminals(branch?.code),
    [branch?.code, notice],
  );

  useEffect(() => {
    const loaded = loadPosSettings(branch?.code);
    setSaved(loaded);
    setDraft(loaded);
    setModeVisibilityDraft(loadPosOrderModeVisibility(branch?.code));
    setOrderNumDraft(loadOrderNumberSettings(branch?.code));
  }, [branch?.code]);

  const cloudTaxQuery = useQuery({
    queryKey: ["accounting", "tax", "pos-charges", branch?.code],
    enabled: Boolean(branch?.code),
    queryFn: () => fetchTaxSettings(branch!.code),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!branch?.code || !cloudTaxQuery.data) return;
    const local = loadPosSettings(branch.code);
    const fromCloud = posSettingsFromTaxApi(cloudTaxQuery.data, {
      showBillNotes: local.showBillNotes,
      fullScreenMenuEnabled: local.fullScreenMenuEnabled,
      menuViewMode: local.menuViewMode,
    });
    // Prefer cloud when it has explicit posCharges; otherwise keep local custom rates
    // but push local → cloud once so mobile can see them.
    if (cloudTaxQuery.data.posCharges) {
      savePosSettings(branch.code, fromCloud);
      setSaved(fromCloud);
      setDraft(fromCloud);
      return;
    }
    void savePosSettingsSynced(branch.code, local).catch(() => {
      // Local still works if sync fails (permissions / offline).
    });
  }, [branch?.code, cloudTaxQuery.data]);

  useEffect(() => {
    if (!branch) return;
    setBranchDraft({ name: branch.name, city: branch.city, code: branch.code });
  }, [branch?.id, branch?.name, branch?.city, branch?.code]);

  const branchUpdateMut = useMutation({
    mutationFn: () => {
      if (!branch?.id) throw new Error("No branch selected");
      return updatePopsBranch(branch.id, {
        name: branchDraft.name.trim(),
        city: branchDraft.city.trim(),
        code: branchDraft.code.trim() || undefined,
      });
    },
    onSuccess: (updated) => {
      setBranch({
        id: updated.id,
        code: updated.code,
        name: updated.name,
        city: updated.city,
      });
      setTaxError(null);
      setNotice(`Branch saved as “${updated.name}” (${updated.code}).`);
    },
    onError: (err) => {
      setNotice(null);
      setTaxError(err instanceof Error ? err.message : "Branch update failed");
    },
  });

  const preview = useMemo(() => {
    const sampleSubtotal = 10_000;
    const taxPct = draft.taxByPaymentMethod
      ? draft.taxEnabled
        ? draft.cashTaxPct
        : 0
      : draft.taxEnabled
        ? draft.taxPct
        : 0;
    const autoDisc = draft.autoDiscountEnabled
      ? Math.round(sampleSubtotal * (draft.autoDiscountPct / 100))
      : 0;
    return computeTicketTotals(sampleSubtotal, autoDisc, draft.servicePct, taxPct);
  }, [draft]);

  async function apply(): Promise<void> {
    if (!branch?.code) return;
    try {
      const next = normalizePosSettings(draft);
      // If tax master toggle is off, force payment-method tax off too.
      if (!next.taxEnabled) {
        next.taxByPaymentMethod = false;
      }
      let syncedToCloud = false;
      let syncError: string | null = null;
      try {
        await savePosSettingsSynced(branch.code, next);
        syncedToCloud = true;
      } catch (err) {
        // Still save locally so desktop POS works even if cloud sync is denied.
        savePosSettings(branch.code, next);
        syncError = err instanceof Error ? err.message : "Cloud sync failed";
      }
      // Keep bill print template in sync: off means hide Tax line on next prints.
      const billPrint = loadBillPrintSettings(branch.code);
      saveBillPrintSettings(branch.code, {
        ...billPrint,
        fields: { ...billPrint.fields, tax: next.taxEnabled },
      });
      setSaved(next);
      setDraft(next);
      const nextVisibility = normalizePosOrderModeVisibility(modeVisibilityDraft);
      savePosOrderModeVisibility(branch.code, nextVisibility);
      setModeVisibilityDraft(nextVisibility);
      if (systemId === "distribution") {
        saveDistSaleWindowSettings(distSaleDraft);
      }
      if (syncedToCloud) {
        setTaxError(null);
        setNotice(
          next.taxEnabled
            ? `POS charges saved & synced for mobile (service ${next.servicePct}%). Tax is ON for new tickets.`
            : `POS charges saved & synced for mobile (service ${next.servicePct}%). Tax is OFF — new bills will not add or show tax.`,
        );
      } else {
        setNotice(
          `Saved on this PC only (service ${next.servicePct}%). Mobile will keep the old rate until cloud sync works.`,
        );
        setTaxError(
          `Cloud sync failed — ${syncError ?? "unknown"}. Need permission pops.accounting.manage or pops.menu.manage, then Save again.`,
        );
      }
    } catch (err) {
      setTaxError(err instanceof Error ? err.message : "Could not save POS settings (storage full?).");
      setNotice(null);
    }
  }

  function reset(): void {
    setDraft(DEFAULT_POS_SETTINGS);
    setModeVisibilityDraft(DEFAULT_POS_ORDER_MODE_VISIBILITY);
  }

  if (!branch?.code) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Settings"
          subtitle="Select a branch for POS charges, or manage FBR / PRA for the business below."
        />
        {notice ? (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
            {notice}
          </p>
        ) : null}
        {taxError ? (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-200">
            {taxError}
          </p>
        ) : null}
        {showTaxFeatureToggles ? (
          <TaxAuthoritySettingsPanel
            onNotice={(m) => {
              setTaxError(null);
              setNotice(m);
            }}
            onError={(m) => {
              setNotice(null);
              setTaxError(m);
            }}
          />
        ) : canManageTaxFeatures ? (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
            FBR / PRA Settings appear here only after the platform Super Admin enables FBR, FPRA, or Real PRA for this business.
          </p>
        ) : (
          <p className="text-sm text-slate-500">
            Ask an Admin to manage FBR / FPRA / Real PRA in Settings (after Super Admin unlocks
            tax for this business).
          </p>
        )}

        {restaurantUi && showAiCameraToggles ? (
          <AiCameraMonitoringSettingsPanel
            onNotice={(m) => {
              setTaxError(null);
              setNotice(m);
            }}
            onError={(m) => {
              setNotice(null);
              setTaxError(m);
            }}
          />
        ) : restaurantUi && canManageAiCamera ? (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
            AI Camera Monitoring appears here only after the platform Super Admin unlocks it for
            this business.
          </p>
        ) : null}

        {canResetData ? (
          <DataResetPanel
            onNotice={(m) => {
              setTaxError(null);
              setNotice(m);
            }}
            onError={(m) => {
              setNotice(null);
              setTaxError(m);
            }}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle={`All ${systemName} settings for ${branch.name} (${branch.code}) — pick a tab below.`}
      />

      <SettingsTabBar tabs={visibleTabs} active={activeTab} onChange={setActiveTab} />

      {notice ? (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          {notice}
        </p>
      ) : null}
      {taxError ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-200">
          {taxError}
        </p>
      ) : null}

      {activeTab === "branch" && canEditBranch ? (
        <section className="max-w-xl space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Branch details</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Edit the currently open branch. Name and city are safe to change anytime.
          </p>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Name
            <input
              className={`mt-1 w-full ${fieldInputClass}`}
              value={branchDraft.name}
              onChange={(e) => setBranchDraft((f) => ({ ...f, name: e.target.value }))}
            />
          </label>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            City
            <input
              className={`mt-1 w-full ${fieldInputClass}`}
              value={branchDraft.city}
              onChange={(e) => setBranchDraft((f) => ({ ...f, city: e.target.value }))}
            />
          </label>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Code
            <input
              className={`mt-1 w-full ${fieldInputClass}`}
              value={branchDraft.code}
              onChange={(e) => setBranchDraft((f) => ({ ...f, code: e.target.value }))}
            />
          </label>
          <Button
            type="button"
            disabled={
              branchUpdateMut.isPending ||
              !branchDraft.name.trim() ||
              !branchDraft.city.trim() ||
              (branchDraft.name === branch.name &&
                branchDraft.city === branch.city &&
                branchDraft.code === branch.code)
            }
            onClick={() => branchUpdateMut.mutate()}
          >
            {branchUpdateMut.isPending ? "Saving…" : "Save branch"}
          </Button>
        </section>
      ) : null}
      {activeTab === "branch" && !canEditBranch ? (
        <p className="text-sm text-slate-500">You need branch-manage permission to edit branch details.</p>
      ) : null}

      {activeTab === "tax-authority" ? (
        showTaxFeatureToggles ? (
          <TaxAuthoritySettingsPanel
            onNotice={(m) => {
              setTaxError(null);
              setNotice(m);
            }}
            onError={(m) => {
              setNotice(null);
              setTaxError(m);
            }}
          />
        ) : canManageTaxFeatures ? (
          <p className="max-w-xl rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
            FBR / PRA Settings appear here only after the platform Super Admin enables FBR, FPRA,
            or Real PRA for this business.
          </p>
        ) : (
          <p className="text-sm text-slate-500">Ask an Admin to manage FBR / PRA after Super Admin unlocks tax.</p>
        )
      ) : null}

      {activeTab === "ai-camera" ? (
        restaurantUi && showAiCameraToggles ? (
          <AiCameraMonitoringSettingsPanel
            onNotice={(m) => {
              setTaxError(null);
              setNotice(m);
            }}
            onError={(m) => {
              setNotice(null);
              setTaxError(m);
            }}
          />
        ) : restaurantUi && canManageAiCamera ? (
          <p className="max-w-xl rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
            AI Camera Monitoring appears here only after the platform Super Admin unlocks it for
            this business.
          </p>
        ) : (
          <p className="text-sm text-slate-500">AI Camera is available for restaurant-family systems.</p>
        )
      ) : null}

      {activeTab === "appearance" ? (
      <div className="erp-section-stack max-w-xl">
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="text-sm font-semibold text-slate-900 dark:text-white">Appearance</div>
          <p className="mt-1 text-xs text-slate-500">
            {systemId === "ice-cream-bar"
              ? `Choose light or dark, plus Yellow Black, Blue Black Sky, or Mint. Current: ${themeMode}.`
              : `Choose light or dark mode for the ${systemName} ERP interface. Current: ${themeMode}.`}
          </p>
          <div className="mt-3">
            <ThemeToggle />
          </div>
        </div>

        {restaurantUi ? (
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Layout spacing</div>
            <p className="mt-1 text-xs text-slate-500">
              Consistent gaps between page headings, section stacks, and boxes across the restaurant UI.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {UI_SPACING_OPTIONS.map((opt) => {
                const active = uiSpacing === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setUiSpacingState(setUiSpacing(opt.id))}
                    className={
                      active
                        ? "rounded-lg border border-[color:var(--brand)] bg-[color:var(--brand)]/10 px-3 py-2.5 text-left shadow-sm"
                        : "rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-left hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950/40 dark:hover:border-slate-600"
                    }
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{opt.label}</div>
                    <div className="mt-0.5 text-[10px] leading-snug text-slate-500">{opt.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
      ) : null}

      {activeTab === "pos" ? (
      <div className="max-w-xl rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="text-sm font-semibold text-slate-900 dark:text-white">POS charges & tax</div>
        <p className="mt-1 text-xs text-slate-500">
          Current: service {saved.servicePct}%
          {(() => {
            const serviceModes = POS_ORDER_MODES.filter(
              (m) => Boolean(saved[ORDER_TYPE_CHARGE_KEYS[m.id].service]),
            ).map((m) => m.label);
            return serviceModes.length
              ? ` on ${serviceModes.join(", ")}`
              : " (off for all order types)";
          })()}
          , tax{" "}
          {saved.taxEnabled
            ? (() => {
                const taxModes = POS_ORDER_MODES.filter(
                  (m) => Boolean(saved[ORDER_TYPE_CHARGE_KEYS[m.id].tax]),
                ).map((m) => m.label);
                return taxModes.length
                  ? `${saved.taxPct}% on ${taxModes.join(", ")}`
                  : "off for all order types";
              })()
            : "off"}
          {saved.autoDiscountEnabled ? `, auto discount ${saved.autoDiscountPct}%` : ""}.
        </p>

        <label className="mt-4 flex items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            checked={draft.taxEnabled}
            onChange={(e) => setDraft((prev) => ({ ...prev, taxEnabled: e.target.checked }))}
          />
          Enable tax on invoices
        </label>

        <label className="mt-3 flex items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            checked={draft.taxByPaymentMethod}
            disabled={!draft.taxEnabled}
            onChange={(e) => setDraft((prev) => ({ ...prev, taxByPaymentMethod: e.target.checked }))}
          />
          Different tax rates by payment method (cash / card / online)
        </label>

        <label className="mt-3 flex items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            className="accent-amber-500"
            checked={draft.autoDiscountEnabled}
            onChange={(e) => setDraft((prev) => ({ ...prev, autoDiscountEnabled: e.target.checked }))}
          />
          Automatic discount on every sale
        </label>
        <p className="mt-1 text-[10px] text-slate-500">
          When enabled, this discount applies to every ticket automatically (discountable items only).
          Original item prices stay visible; the discounted amount shows separately in the totals.
        </p>

        <label className="mt-3 flex items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            className="accent-amber-500"
            checked={draft.showBillNotes}
            onChange={(e) => setDraft((prev) => ({ ...prev, showBillNotes: e.target.checked }))}
          />
          Show bill note on POS ticket
        </label>
        <p className="mt-1 text-[10px] text-slate-500">
          On: bill note / item note fields appear on New order. Off: those fields are hidden.
        </p>

        {restaurantUi ? (
        <div className="mt-4 rounded-lg border border-slate-700/80 bg-slate-950/40 p-3">
          <div className="text-xs font-semibold text-slate-300">Display · Full screen menu</div>
          <label className="mt-2 flex items-center gap-2 text-xs text-slate-400">
            <input
              type="checkbox"
              className="accent-amber-500"
              checked={draft.fullScreenMenuEnabled}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, fullScreenMenuEnabled: e.target.checked }))
              }
            />
            Enable Full Screen Menu button on POS
          </label>
          <p className="mt-1 text-[10px] text-slate-500">
            After Dine-in / Takeaway / Delivery, show a Full Screen control so waiters can browse the
            menu on the whole screen during rush.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!draft.fullScreenMenuEnabled}
              onClick={() => setDraft((prev) => ({ ...prev, menuViewMode: "category" }))}
              className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
                draft.menuViewMode === "category"
                  ? "bg-amber-500 text-slate-950"
                  : "bg-slate-800 text-slate-300 ring-1 ring-slate-700 disabled:opacity-40"
              }`}
            >
              Category wise
            </button>
            <button
              type="button"
              disabled={!draft.fullScreenMenuEnabled}
              onClick={() => setDraft((prev) => ({ ...prev, menuViewMode: "all" }))}
              className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
                draft.menuViewMode === "all"
                  ? "bg-amber-500 text-slate-950"
                  : "bg-slate-800 text-slate-300 ring-1 ring-slate-700 disabled:opacity-40"
              }`}
            >
              All items
            </button>
          </div>
          <p className="mt-1 text-[10px] text-slate-500">
            Category wise: categories on top, items below. All items: every dish in one list.
          </p>
        </div>
        ) : null}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-xs text-slate-400">
            Service charge (%)
            <input
              type="number"
              min={0}
              max={30}
              step={1}
              value={draft.servicePct}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, servicePct: Number(e.target.value) || 0 }))
              }
              className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50"
            />
          </label>
          <label className="block text-xs text-slate-400">
            Automatic discount (%)
            <input
              type="number"
              min={0}
              max={50}
              step={1}
              value={draft.autoDiscountPct}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, autoDiscountPct: Number(e.target.value) || 0 }))
              }
              disabled={!draft.autoDiscountEnabled}
              className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50 disabled:opacity-50"
            />
          </label>
        </div>

        {systemId !== "distribution" ? (
        <div className="mt-4 rounded-lg border border-slate-700/60 bg-slate-950/40 p-3">
          <div className="text-xs font-medium text-slate-300">Charges by order type</div>
          <p className="mt-1 text-[10px] text-slate-500">
            Show = tab appears on POS. Service / Tax = whether those charges apply. At least one
            order type must stay on.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-0 text-left text-xs text-slate-400 sm:min-w-[320px]">
              <thead>
                <tr className="border-b border-slate-700/80 text-[10px] uppercase tracking-wide text-slate-500">
                  <th className="pb-2 pr-2 font-medium">Order type</th>
                  <th className="pb-2 px-2 font-medium text-center">Show</th>
                  <th className="pb-2 px-2 font-medium text-center">Service</th>
                  <th className="pb-2 pl-2 font-medium text-center">Tax</th>
                </tr>
              </thead>
              <tbody>
                {POS_ORDER_MODES.map(({ id, label }) => {
                  const keys = ORDER_TYPE_CHARGE_KEYS[id];
                  const showKey = POS_ORDER_MODE_VISIBILITY_KEYS[id];
                  const showChecked = Boolean(modeVisibilityDraft[showKey]);
                  const enabledCount = Object.values(modeVisibilityDraft).filter(Boolean).length;
                  return (
                    <tr key={id} className="border-b border-slate-800/80 last:border-0">
                      <td className="py-2 pr-2 text-slate-300">{label}</td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Show ${label} on POS`}
                          checked={showChecked}
                          disabled={showChecked && enabledCount <= 1}
                          onChange={(e) =>
                            setModeVisibilityDraft((prev) =>
                              normalizePosOrderModeVisibility({
                                ...prev,
                                [showKey]: e.target.checked,
                              }),
                            )
                          }
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Service on ${label}`}
                          checked={Boolean(draft[keys.service])}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, [keys.service]: e.target.checked }))
                          }
                        />
                      </td>
                      <td className="py-2 pl-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Tax on ${label}`}
                          checked={Boolean(draft[keys.tax])}
                          disabled={!draft.taxEnabled}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, [keys.tax]: e.target.checked }))
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        ) : null}

        {systemId === "distribution" ? (
          <div className="mt-4 rounded-lg border border-cyan-800/50 bg-cyan-950/20 p-3">
            <div className="text-xs font-medium text-cyan-200">Sale Window · Sell / Held / Orders</div>
            <p className="mt-1 text-[10px] text-slate-500">
              Control paid status, history, zero-stock, and Pay popup methods (Cash / Bank / Card /
              Discount) on Distribution Sale Window.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-0 text-left text-xs text-slate-400 sm:min-w-[320px]">
                <thead>
                  <tr className="border-b border-slate-700/80 text-[10px] uppercase tracking-wide text-slate-500">
                    <th className="pb-2 pr-2 font-medium">Panel</th>
                    <th className="pb-2 px-2 font-medium text-center">Show</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      {
                        key: "showHeldPayment" as const,
                        label: "Held — payment / not-paid badge",
                      },
                      {
                        key: "showOrdersPayment" as const,
                        label: "Orders — Paid / Credit badge",
                      },
                      {
                        key: "showOrdersHistory" as const,
                        label: "Orders — status history line",
                      },
                      {
                        key: "blockZeroStockAdd" as const,
                        label: "Sell — block zero stock (red → Purchase)",
                      },
                      {
                        key: "allowPayCash" as const,
                        label: "Pay popup — Cash",
                      },
                      {
                        key: "allowPayBank" as const,
                        label: "Pay popup — Bank",
                      },
                      {
                        key: "allowPayCard" as const,
                        label: "Pay popup — Card",
                      },
                      {
                        key: "allowPayDiscount" as const,
                        label: "Pay popup — Discount field",
                      },
                    ] as const
                  ).map((row) => (
                    <tr key={row.key} className="border-b border-slate-800/80 last:border-0">
                      <td className="py-2 pr-2 text-slate-300">{row.label}</td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={row.label}
                          checked={Boolean(distSaleDraft[row.key])}
                          onChange={(e) =>
                            setDistSaleDraft((prev) => ({
                              ...prev,
                              [row.key]: e.target.checked,
                            }))
                          }
                        />
                      </td>
                    </tr>
                  ))}
                  <tr className="border-b border-slate-800/80 last:border-0">
                    <td className="py-2 pr-2 text-slate-300">Pay popup — max discount %</td>
                    <td className="py-2 px-2 text-center">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label="Max discount percent"
                        value={distSaleDraft.maxDiscountPct}
                        disabled={!distSaleDraft.allowPayDiscount}
                        onChange={(e) =>
                          setDistSaleDraft((prev) => ({
                            ...prev,
                            maxDiscountPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-16 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-center text-xs text-white disabled:opacity-40"
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-xs text-slate-400">
            Default sales tax (%)
            <input
              type="number"
              min={0}
              max={30}
              step={1}
              value={draft.taxPct}
              onChange={(e) => setDraft((prev) => ({ ...prev, taxPct: Number(e.target.value) || 0 }))}
              disabled={!draft.taxEnabled}
              className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50 disabled:opacity-50"
            />
          </label>
          <label className="block text-xs text-slate-400">
            Cash payment tax (%)
            <input
              type="number"
              min={0}
              max={30}
              value={draft.cashTaxPct}
              onChange={(e) => setDraft((prev) => ({ ...prev, cashTaxPct: Number(e.target.value) || 0 }))}
              disabled={!draft.taxByPaymentMethod || !draft.taxEnabled}
              className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50 disabled:opacity-50"
            />
          </label>
          <label className="block text-xs text-slate-400">
            Card payment tax (%)
            <input
              type="number"
              min={0}
              max={30}
              value={draft.cardTaxPct}
              onChange={(e) => setDraft((prev) => ({ ...prev, cardTaxPct: Number(e.target.value) || 0 }))}
              disabled={!draft.taxByPaymentMethod || !draft.taxEnabled}
              className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50 disabled:opacity-50"
            />
          </label>
          <label className="block text-xs text-slate-400">
            Online payment tax (%)
            <input
              type="number"
              min={0}
              max={30}
              value={draft.onlineTaxPct}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, onlineTaxPct: Number(e.target.value) || 0 }))
              }
              disabled={!draft.taxByPaymentMethod || !draft.taxEnabled}
              className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50 disabled:opacity-50"
            />
          </label>
        </div>

        <p className="mt-4 text-xs text-slate-500">
          Example on Rs 10,000 subtotal
          {draft.autoDiscountEnabled
            ? ` with ${draft.autoDiscountPct}% auto discount`
            : ""}
          : service Rs {preview.service.toLocaleString()}, tax Rs {preview.tax.toLocaleString()}
          {preview.discount > 0 ? `, discount −Rs ${preview.discount.toLocaleString()}` : ""}, total
          Rs {preview.total.toLocaleString()}.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" className="text-xs" onClick={() => apply()}>
            Save POS settings
          </Button>
          <Button type="button" variant="ghost" className="text-xs" onClick={() => reset()}>
            Reset to defaults
          </Button>
        </div>
      </div>
      ) : null}

      {activeTab === "orders" ? (
      <div className="max-w-xl rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="text-sm font-semibold text-slate-900 dark:text-white">Order numbering</div>
        <p className="mt-1 text-xs text-slate-500">
          Control how POS order numbers start, how many digits show, and whether each order type
          (Dine-in, Takeaway, Delivery…) has its own sequence.
        </p>

        <label className="mt-4 flex items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            className="accent-amber-500"
            checked={orderNumDraft.separateByOrderType}
            onChange={(e) =>
              setOrderNumDraft((prev) => ({ ...prev, separateByOrderType: e.target.checked }))
            }
          />
          Separate sequence per order type
        </label>

        {!orderNumDraft.separateByOrderType ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="block text-xs text-slate-400">
              Prefix
              <input
                value={orderNumDraft.prefix}
                maxLength={8}
                onChange={(e) =>
                  setOrderNumDraft((prev) => ({ ...prev, prefix: e.target.value.toUpperCase() }))
                }
                className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50"
                placeholder="ORD"
              />
            </label>
            <label className="block text-xs text-slate-400">
              Start from
              <input
                type="number"
                min={1}
                max={999999999}
                value={orderNumDraft.startAt}
                onChange={(e) =>
                  setOrderNumDraft((prev) => ({
                    ...prev,
                    startAt: Number(e.target.value) || 1,
                  }))
                }
                className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50"
              />
            </label>
            <label className="block text-xs text-slate-400">
              Digits to show
              <input
                type="number"
                min={0}
                max={8}
                value={orderNumDraft.digitCount}
                onChange={(e) =>
                  setOrderNumDraft((prev) => ({
                    ...prev,
                    digitCount: Number(e.target.value) || 0,
                  }))
                }
                className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50"
              />
              <span className="mt-1 block text-[10px] text-slate-500">
                0 = no padding. 4 → 0007
              </span>
            </label>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <label className="block text-xs text-slate-400 sm:max-w-[10rem]">
              Digits to show (all types)
              <input
                type="number"
                min={0}
                max={8}
                value={orderNumDraft.digitCount}
                onChange={(e) =>
                  setOrderNumDraft((prev) => ({
                    ...prev,
                    digitCount: Number(e.target.value) || 0,
                  }))
                }
                className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50"
              />
            </label>
            <div className="overflow-x-auto rounded-lg border border-slate-700/60">
              <table className="w-full min-w-0 text-left text-xs text-slate-400 sm:min-w-[360px]">
                <thead>
                  <tr className="border-b border-slate-700/80 text-[10px] uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-2 font-medium">Order type</th>
                    <th className="px-2 py-2 font-medium">Prefix</th>
                    <th className="px-2 py-2 font-medium">Start from</th>
                    <th className="px-3 py-2 font-medium">Next preview</th>
                  </tr>
                </thead>
                <tbody>
                  {POS_ORDER_MODES.map(({ id, label }) => {
                    const row = orderNumDraft.byMode[id];
                    const nextPreview = previewOrderRef(
                      orderNumDraft,
                      Math.max(row.startAt, 1),
                      id,
                    );
                    return (
                      <tr key={id} className="border-b border-slate-800/80 last:border-0">
                        <td className="px-3 py-2 text-slate-300">{label}</td>
                        <td className="px-2 py-2">
                          <input
                            value={row.prefix}
                            maxLength={8}
                            onChange={(e) =>
                              setOrderNumDraft((prev) => ({
                                ...prev,
                                byMode: {
                                  ...prev.byMode,
                                  [id]: {
                                    ...prev.byMode[id],
                                    prefix: e.target.value.toUpperCase(),
                                  },
                                },
                              }))
                            }
                            className="w-20 rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-white outline-none focus:border-amber-500/50"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min={1}
                            value={row.startAt}
                            onChange={(e) =>
                              setOrderNumDraft((prev) => ({
                                ...prev,
                                byMode: {
                                  ...prev.byMode,
                                  [id]: {
                                    ...prev.byMode[id],
                                    startAt: Number(e.target.value) || 1,
                                  },
                                },
                              }))
                            }
                            className="w-24 rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-white outline-none focus:border-amber-500/50"
                          />
                        </td>
                        <td className="px-3 py-2 font-mono text-amber-300/90">{nextPreview}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <p className="mt-3 text-xs text-slate-500">
          Next on this terminal
          {orderNumDraft.separateByOrderType
            ? `: e.g. ${previewOrderRef(orderNumDraft, orderNumDraft.byMode["dine-in"].startAt, "dine-in")} (Dine-in start)`
            : `: ${previewOrderRef(orderNumDraft, orderNumDraft.startAt)}`}
          {branch?.code ? ` · live peek ${peekNextOrderRef(branch.code, "dine-in")}` : ""}.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            className="text-xs"
            onClick={() => {
              const savedNum = saveOrderNumberSettings(branch?.code, orderNumDraft);
              setOrderNumDraft(savedNum);
              if (savedNum.separateByOrderType) {
                for (const { id } of POS_ORDER_MODES) {
                  applyOrderNumberStart(branch?.code, savedNum, id);
                }
              } else {
                applyOrderNumberStart(branch?.code, savedNum);
              }
              setNotice(
                savedNum.separateByOrderType
                  ? "Order numbering saved (per order type)."
                  : `Order numbering saved. Next starts from ${savedNum.prefix}-${savedNum.startAt}.`,
              );
            }}
          >
            Save order numbering
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="text-xs"
            onClick={() => setOrderNumDraft(normalizeOrderNumberSettings(null))}
          >
            Reset numbering defaults
          </Button>
        </div>
      </div>
      ) : null}

      {activeTab === "terminals" ? (
      <div className="max-w-xl rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="text-sm font-semibold text-slate-900 dark:text-white">Authorized terminals</div>
        <p className="mt-1 text-xs text-slate-500">
          Restrict POS access to registered devices. This terminal: <code>{terminalId}</code>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            className="text-xs"
            onClick={() => {
              authorizeTerminal(branch.code);
              setNotice("This terminal authorized for POS access.");
            }}
          >
            Authorize this terminal
          </Button>
        </div>
        {authorizedTerminals.length > 0 ? (
          <ul className="mt-3 space-y-1 text-xs text-slate-400">
            {authorizedTerminals.map((id) => (
              <li key={id} className="flex items-center justify-between">
                <span>{id}</span>
                <button
                  type="button"
                  className="text-red-400"
                  onClick={() => {
                    revokeTerminal(branch.code, id);
                    setNotice(`Terminal ${id} revoked.`);
                  }}
                >
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-slate-500">No restrictions — all terminals allowed.</p>
        )}
      </div>
      ) : null}

      {activeTab === "business-day" ? (
        <div className="max-w-xl">
          <DashboardBusinessDaySettings branchCode={branch.code} />
        </div>
      ) : null}

      {activeTab === "delivery" ? (
        <DeliveryChargesSettingsPanel
          onNotice={(m) => {
            setTaxError(null);
            setNotice(m);
          }}
        />
      ) : null}

      {activeTab === "stock-alerts" ? (
        <StockAlertsSettingsPanel
          onNotice={(m) => {
            setTaxError(null);
            setNotice(m);
          }}
        />
      ) : null}

      {activeTab === "happy-hour" ? (
        <HappyHourSettingsPanel
          onNotice={(m) => {
            setTaxError(null);
            setNotice(m);
          }}
        />
      ) : null}

      {activeTab === "printer" ? (
        <Suspense
          fallback={<p className="text-sm text-slate-500">Loading printer settings…</p>}
        >
          <PrinterPageLazy embedded />
        </Suspense>
      ) : null}

      {activeTab === "security" ? (
        <Suspense fallback={<p className="text-sm text-slate-500">Loading security…</p>}>
          <SecurityPageLazy />
        </Suspense>
      ) : null}

      {activeTab === "data-reset" ? (
        canResetData ? (
          <DataResetPanel
            onNotice={(m) => {
              setTaxError(null);
              setNotice(m);
            }}
            onError={(m) => {
              setNotice(null);
              setTaxError(m);
            }}
          />
        ) : (
          <p className="text-sm text-slate-500">Only admins can run data reset.</p>
        )
      ) : null}
    </div>
  );
}