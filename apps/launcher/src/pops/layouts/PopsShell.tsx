import { Button } from "@platform/ui";
import { useQuery } from "@tanstack/react-query";
import { Suspense, useEffect, useRef, useState, startTransition } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { RouteFallback } from "../../components/RouteFallback";
import { getBusinessSystem, isRestaurantFamilySystem } from "../../lib/businessSystems";
import { canAccessNavPath } from "../lib/roleAccess";
import { resolveAssignedBusinessSystemId } from "../../lib/assignedSystem";
import { businessLogoLetter } from "../../lib/businessLogoLetter";
import { getEffectiveSystemLock, getInstalledSystemId } from "../../lib/deviceInstall";
import { roleSelectPath } from "../../lib/loginRoles";
import { SOFTWARE_VENDOR_NAME } from "../../lib/productBrand";
import {
  loadUiZoomIndex,
  UI_ZOOM_CHANGED_EVENT,
  UI_ZOOM_DEFAULT_INDEX,
  uiZoomScale,
  type UiZoomChangedDetail,
} from "../../lib/uiZoom";
import { useActiveSystemId } from "../../hooks/useActiveSystemId";
import { SystemRouteGuard } from "../../components/SystemRouteGuard";
import { UiZoomControls } from "../../components/UiZoomControls";
import { VendorBrandMark } from "../../components/VendorBrandMark";
import { useSessionStore } from "../../stores/sessionStore";
import { usePopsStore } from "../../stores/popsStore";
import { useSystemStore } from "../../stores/systemStore";
import { ThemeToggle } from "../../components/ThemeToggle";
import { LiveServerBadge } from "../../components/LiveServerBadge";
import { PopsAlertCenter } from "../components/PopsAlertCenter";
import { LicencePaymentAlertBanner } from "../components/LicencePaymentAlertBanner";
import { BranchAutoConnect } from "../components/BranchAutoConnect";
import { BranchPrintBootstrap } from "../components/BranchPrintBootstrap";
import { RestaurantAiFloatingWidget } from "../components/RestaurantAiFloatingWidget";
import { IconSparkles } from "../components/restaurantAiIcons";
import { fetchBusinessProfile } from "../api/operations";
import {
  loadPosHeaderVisible,
  POS_HEADER_VISIBLE_EVENT,
} from "../lib/posTopExperience";
import { DistGlobalSearch } from "../../distribution/components/DistGlobalSearch";
import { useConnectivity } from "../../hooks/useConnectivity";
import { useDataModeStore } from "../../stores/dataModeStore";
import { PopsSidebarNav } from "./PopsNavMenu";

const SIDEBAR_STORAGE_KEY = "pops-sidebar-visible";

function CloseIcon(): JSX.Element {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

function MenuIcon(): JSX.Element {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function readSidebarVisible(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

function useIsNarrow(maxPx: number): boolean {
  const [narrow, setNarrow] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(`(max-width: ${maxPx}px)`).matches : false,
  );
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${maxPx}px)`);
    const onChange = () => setNarrow(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [maxPx]);
  return narrow;
}

export function PopsShell(): JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const clearSession = useSessionStore((s) => s.clear);
  const claims = useSessionStore((s) => s.claims);
  const clearBranch = usePopsStore((s) => s.clearBranch);
  const branch = usePopsStore((s) => s.branch);
  const displayRole = usePopsStore((s) => s.displayRole);
  const offlineSession = useSessionStore((s) => s.offlineSession);
  const connectionMode = useDataModeStore((s) => s.connectionMode);
  const online = useConnectivity();
  const showOffline =
    !online || offlineSession || connectionMode === "local_only";
  const systemId = useActiveSystemId();
  const system = getBusinessSystem(systemId);
  const assignedSystemId = resolveAssignedBusinessSystemId(claims, {
    preferred: systemId ?? getInstalledSystemId(),
  });
  const systemLocked =
    assignedSystemId != null
      ? assignedSystemId !== "restaurant"
      : Boolean(getEffectiveSystemLock());
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarVisible);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [headerMoreOpen, setHeaderMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const [posHeaderVisible, setPosHeaderVisibleState] = useState(loadPosHeaderVisible);
  const [uiZoomIndex, setUiZoomIndexState] = useState(loadUiZoomIndex);
  const isPhone = useIsNarrow(639);
  const isPosRoute = /\/pos(?:\/|$)/.test(location.pathname);
  const isAssistantRoute = /\/assistant(?:\/|$)/.test(location.pathname);
  /** POS + AI Assistant fill the main pane (less outer chrome padding). */
  const isFillMainRoute = isPosRoute || isAssistantRoute;
  const showHeader = !isPosRoute || posHeaderVisible;
  const effectiveZoomIndex = isPhone ? Math.min(uiZoomIndex, UI_ZOOM_DEFAULT_INDEX) : uiZoomIndex;
  const uiZoom = uiZoomScale(effectiveZoomIndex);

  const businessProfile = useQuery({
    queryKey: ["operations", "business-profile"],
    queryFn: fetchBusinessProfile,
    staleTime: 60_000,
    retry: 1,
  });
  const businessName = businessProfile.data?.name?.trim() || "";
  const brandTitle = businessName || system.name;
  const brandLetter = businessName ? businessLogoLetter(businessName) : system.iconLetter;

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarOpen));
    } catch {
      // ignore storage errors
    }
  }, [sidebarOpen]);

  useEffect(() => {
    setMobileOpen(false);
    setHeaderMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function onHeaderVisible(event: Event): void {
      const visible = Boolean((event as CustomEvent<{ visible?: boolean }>).detail?.visible);
      setPosHeaderVisibleState(visible);
    }
    window.addEventListener(POS_HEADER_VISIBLE_EVENT, onHeaderVisible);
    return () => window.removeEventListener(POS_HEADER_VISIBLE_EVENT, onHeaderVisible);
  }, []);

  useEffect(() => {
    function onZoomChanged(event: Event): void {
      const detail = (event as CustomEvent<UiZoomChangedDetail>).detail;
      if (typeof detail?.index === "number") setUiZoomIndexState(detail.index);
      else setUiZoomIndexState(loadUiZoomIndex());
    }
    window.addEventListener(UI_ZOOM_CHANGED_EVENT, onZoomChanged);
    return () => window.removeEventListener(UI_ZOOM_CHANGED_EVENT, onZoomChanged);
  }, []);

  useEffect(() => {
    if (!headerMoreOpen) return;
    function onDocClick(e: MouseEvent): void {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setHeaderMoreOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [headerMoreOpen]);

  // Lock document scroll so only sidebar + main panes scroll (avoids a 2nd browser scrollbar).
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      htmlHeight: html.style.height,
      bodyHeight: body.style.height,
    };
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.height = "100%";
    body.style.height = "100%";
    return () => {
      html.style.overflow = prev.htmlOverflow;
      body.style.overflow = prev.bodyOverflow;
      html.style.height = prev.htmlHeight;
      body.style.height = prev.bodyHeight;
    };
  }, []);

  function go(to: string, opts?: { replace?: boolean }): void {
    startTransition(() => {
      navigate(to, opts);
    });
  }

  function signOut(): void {
    const returnTo = getEffectiveSystemLock() ?? systemId;
    clearSession();
    clearBranch();
    startTransition(() => {
      navigate(roleSelectPath(returnTo), { replace: true });
    });
  }

  /** Clears the session so `/` shows the system picker instead of bouncing back in. */
  function switchSystem(): void {
    clearSession();
    clearBranch();
    useSystemStore.getState().clearSystem();
    startTransition(() => {
      navigate("/", { replace: true });
    });
  }

  const shellBox = {
    zoom: uiZoom,
    width: `${100 / uiZoom}dvw`,
    height: `${100 / uiZoom}dvh`,
    maxWidth: `${100 / uiZoom}dvw`,
    maxHeight: `${100 / uiZoom}dvh`,
  } as const;

  const brandBlock = (
    <div className="flex min-w-0 items-center gap-3">
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${system.gradientClass} text-base font-extrabold text-slate-950 shadow-md`}
        title={brandTitle}
        aria-hidden
      >
        {brandLetter}
      </div>
      <div className="min-w-0">
        <div
          className="truncate text-sm font-extrabold leading-tight text-[color:var(--sidebar-fg,var(--ink))] dark:text-white"
          title={brandTitle}
        >
          {brandTitle}
        </div>
        <div className={`mt-0.5 truncate text-[10px] font-semibold uppercase tracking-[0.14em] ${system.accentClass}`}>
          {system.name}
        </div>
        <div className="mt-0.5 truncate text-[10px] font-bold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
          {SOFTWARE_VENDOR_NAME}
        </div>
      </div>
    </div>
  );

  const syncCard = (
    <button
      type="button"
      onClick={() => {
        setMobileOpen(false);
        go("/pops/sync");
      }}
      className="w-full rounded-lg border border-[color:var(--sidebar-line,var(--line))] bg-[var(--card,#ffffff)] px-3 py-2 text-left transition hover:border-[color:var(--brand)] dark:border-slate-600 dark:bg-slate-700"
      title="Open Connection & Sync"
    >
      <div className="flex items-center gap-2">
        <span className="relative flex h-2 w-2">
          {showOffline ? null : (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--success)] opacity-40" />
          )}
          <span
            className={`relative inline-flex h-2 w-2 rounded-full ${
              showOffline ? "bg-amber-500" : "bg-[var(--success)]"
            }`}
          />
        </span>
        <span className="text-[11px] font-semibold text-[color:var(--ink)] dark:text-slate-100">
          {showOffline ? "Offline" : "Online"}
        </span>
      </div>
      <p className="mt-1 text-[10px] font-medium leading-relaxed text-[color:var(--muted)] dark:text-slate-300">
        {showOffline
          ? connectionMode === "local_only"
            ? "Local only · SQLite queue"
            : "SQLite · sync when online"
          : "SQLite · sync outbox"}
      </p>
    </button>
  );

  const sidebarInner = (opts: { closeable: boolean; onNavigate?: () => void }) => (
    <>
      <div className="shrink-0 border-b border-[color:var(--sidebar-line,var(--line))] bg-[var(--sidebar,#ffffff)] px-4 py-4 dark:border-slate-800 dark:bg-slate-800">
        <div className="flex items-start justify-between gap-2">
          {brandBlock}
          {opts.closeable ? (
            <button
              type="button"
              className="shrink-0 rounded-lg p-1.5 text-[color:var(--sidebar-muted,var(--muted))] transition hover:bg-[var(--nav-active,white)] hover:text-[color:var(--nav-active-fg,var(--ink))] dark:hover:bg-slate-700 dark:hover:text-white"
              aria-label="Close sidebar"
              title="Close sidebar"
              onClick={() => {
                setSidebarOpen(false);
                setMobileOpen(false);
              }}
            >
              <CloseIcon />
            </button>
          ) : null}
        </div>
      </div>
      <nav
        className="pops-sidebar-scroll min-h-0 flex-1 overflow-y-scroll overscroll-contain px-3 py-3"
        aria-label="Module navigation"
      >
        <PopsSidebarNav onNavigate={opts.onNavigate} />
      </nav>
      <div className="shrink-0 border-t border-[color:var(--sidebar-line,var(--line))] bg-[var(--sidebar,#ffffff)] px-4 py-3 dark:border-slate-800 dark:bg-slate-800">
        <VendorBrandMark className="mb-2 px-1" />
        {syncCard}
      </div>
    </>
  );

  return (
    <div
      className="flex overflow-hidden bg-[var(--bg)] text-[color:var(--ink)] dark:bg-slate-950 dark:text-slate-100"
      style={shellBox}
    >
      <BranchAutoConnect />
      <BranchPrintBootstrap />
      {sidebarOpen ? (
        <aside className="hidden h-full min-h-0 w-60 shrink-0 flex-col overflow-hidden border-r border-[color:var(--sidebar-line,var(--line))] bg-[var(--sidebar,#ffffff)] text-[color:var(--sidebar-fg,var(--ink))] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:flex">
          {sidebarInner({ closeable: true })}
        </aside>
      ) : null}

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex sm:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="shell-mobile-drawer relative z-10 flex h-full w-[min(18rem,88vw)] flex-col overflow-hidden border-r border-[color:var(--sidebar-line,var(--line))] bg-[var(--sidebar,#ffffff)] text-[color:var(--sidebar-fg,var(--ink))] shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
            {sidebarInner({
              closeable: true,
              onNavigate: () => setMobileOpen(false),
            })}
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {showHeader ? (
          <header className="shell-app-header">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                className="shell-icon-btn sm:hidden"
                aria-label="Open menu"
                title="Open menu"
                onClick={() => setMobileOpen(true)}
              >
                <MenuIcon />
              </button>
              {!sidebarOpen ? (
                <button
                  type="button"
                  className="shell-icon-btn hidden sm:inline-flex"
                  aria-label="Open sidebar"
                  title="Open sidebar"
                  onClick={() => setSidebarOpen(true)}
                >
                  <MenuIcon />
                </button>
              ) : null}
              <div className="shell-app-header-meta">
                <div className="shell-app-header-title">{branch?.name ?? "—"}</div>
                <div className="shell-app-header-sub">
                  {branch?.city} · Role:{" "}
                  <span className="text-[color:var(--ink)] dark:text-slate-200">{displayRole}</span>
                </div>
              </div>
            </div>

            <div className="flex min-w-0 shrink-0 flex-nowrap items-center justify-end gap-2">
              <div className="flex flex-nowrap items-center gap-2">
                <VendorBrandMark compact className="hidden sm:block" />
                {systemId === "distribution" ? (
                  <div className="hidden min-w-0 max-w-[12rem] lg:block xl:max-w-[16rem]">
                    <DistGlobalSearch />
                  </div>
                ) : null}
                <LiveServerBadge compact />
                <div className="hidden sm:block">
                  <UiZoomControls compact />
                </div>
                <ThemeToggle compact />
                <PopsAlertCenter />
              </div>

              <div className="hidden flex-nowrap items-center gap-0.5 lg:flex">
                {isRestaurantFamilySystem(systemId) &&
                canAccessNavPath("assistant", claims?.permissions ?? []) ? (
                  <Button
                    variant="ghost"
                    className="h-8 gap-1 px-2 text-xs"
                    onClick={() => go("/pops/assistant")}
                  >
                    <IconSparkles className="h-3.5 w-3.5" />
                    AI Assistant
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  className="h-8 px-2 text-xs"
                  onClick={() => go("/pops/branches")}
                >
                  Switch branch
                </Button>
                {systemLocked ? null : (
                  <Button
                    variant="ghost"
                    className="h-8 px-2 text-xs"
                    title="Signs out so you can open another system"
                    onClick={switchSystem}
                  >
                    Switch system
                  </Button>
                )}
                <Button
                  variant="ghost"
                  className="h-8 px-2 text-xs"
                  onClick={() => go("/platform")}
                >
                  Module runtime
                </Button>
                <Button variant="ghost" className="h-8 px-2 text-xs" onClick={signOut}>
                  Sign out
                </Button>
              </div>

              <div className="relative lg:hidden" ref={moreRef}>
                <Button
                  variant="ghost"
                  className="h-8 px-2 text-xs"
                  aria-expanded={headerMoreOpen}
                  aria-haspopup="menu"
                  onClick={() => setHeaderMoreOpen((v) => !v)}
                >
                  More
                </Button>
                {headerMoreOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 z-40 mt-1 w-48 overflow-hidden rounded-xl border border-[color:var(--line)] bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      className="block w-full px-3 py-2 text-left text-xs font-medium text-[color:var(--ink)] hover:bg-[var(--bg)] dark:text-slate-100 dark:hover:bg-slate-800"
                      onClick={() => {
                        setHeaderMoreOpen(false);
                        go("/pops/branches");
                      }}
                    >
                      Switch branch
                    </button>
                    {systemLocked ? null : (
                      <button
                        type="button"
                        role="menuitem"
                        className="block w-full px-3 py-2 text-left text-xs font-medium text-[color:var(--ink)] hover:bg-[var(--bg)] dark:text-slate-100 dark:hover:bg-slate-800"
                        onClick={() => {
                          setHeaderMoreOpen(false);
                          switchSystem();
                        }}
                      >
                        Switch system
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      className="block w-full px-3 py-2 text-left text-xs font-medium text-[color:var(--ink)] hover:bg-[var(--bg)] dark:text-slate-100 dark:hover:bg-slate-800"
                      onClick={() => {
                        setHeaderMoreOpen(false);
                        go("/platform");
                      }}
                    >
                      Module runtime
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="block w-full px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-[var(--bg)] dark:text-rose-400 dark:hover:bg-slate-800"
                      onClick={() => {
                        setHeaderMoreOpen(false);
                        signOut();
                      }}
                    >
                      Sign out
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </header>
        ) : isPosRoute ? (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[color:var(--line)] bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900/30">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="inline-flex rounded-lg border border-[color:var(--line)] bg-white p-1.5 text-[color:var(--muted)] sm:hidden dark:border-slate-700"
                aria-label="Open menu"
                onClick={() => setMobileOpen(true)}
              >
                <MenuIcon />
              </button>
              <VendorBrandMark compact />
            </div>
            <div className="flex items-center gap-2">
              <LiveServerBadge compact />
              <div className="hidden sm:block">
                <UiZoomControls compact />
              </div>
            </div>
          </div>
        ) : null}

        <div className="shrink-0">
          <LicencePaymentAlertBanner />
        </div>

        <main
          className={
            isPosRoute
              ? "pops-erp-main pops-erp-main--fill flex min-h-0 flex-1 flex-col overflow-hidden px-0 py-0 md:px-0 md:py-0"
              : isAssistantRoute
                ? "pops-erp-main pops-erp-main--fill flex min-h-0 flex-1 flex-col overflow-hidden px-2 py-2 sm:px-3 sm:py-2.5"
                : "pops-erp-main flex min-h-0 flex-1 flex-col overflow-hidden px-3 py-3 sm:px-4 sm:py-4 md:px-6 md:py-5"
          }
        >
          <div className="pops-main-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
            <div
              className={
                isFillMainRoute
                  ? "pops-main-scroll-inner flex min-h-0 min-w-0 flex-1 flex-col"
                  : "pops-main-scroll-inner flex min-h-0 min-w-0 flex-1 flex-col pb-[max(5.5rem,calc(env(safe-area-inset-bottom,0px)+4.75rem))]"
              }
            >
              <Suspense fallback={<RouteFallback />}>
                <SystemRouteGuard />
              </Suspense>
            </div>
          </div>
        </main>
      </div>
      {isRestaurantFamilySystem(systemId) ? <RestaurantAiFloatingWidget /> : null}
    </div>
  );
}
