import { Navigate, useSearchParams } from "react-router-dom";
import { SessionLoadingScreen } from "../components/SessionLoadingScreen";
import { ThemeToggle } from "../components/ThemeToggle";
import {
  isRestaurantFamilySystem,
  type BusinessSystem,
  type BusinessSystemId,
} from "../lib/businessSystems";
import { getAvailableSystems, IS_SUITE, isSingleSystemEdition } from "../lib/edition";
import {
  clearDeviceInstall,
  getEffectiveSystemLock,
  getInstalledSystemId,
} from "../lib/deviceInstall";
import {
  getExternalProducts,
  launchExternalProduct,
  type ExternalProduct,
} from "../lib/externalProducts";
import { useSessionReady } from "../hooks/useSessionReady";
import { useSystemReady } from "../hooks/useSystemReady";
import { loggedInHomePath } from "../lib/loggedInHomePath";
import { mutedClass } from "../pops/lib/themeClasses";
import { roleSelectPath } from "../lib/loginRoles";
import { useSessionStore } from "../stores/sessionStore";
import { usePopsStore } from "../stores/popsStore";
import { useSystemStore } from "../stores/systemStore";

function SystemIcon({ system }: { system: BusinessSystem }): JSX.Element {
  return (
    <div
      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${system.gradientClass} text-lg font-bold text-white shadow-lg`}
    >
      {system.iconLetter}
    </div>
  );
}

function SystemCard({
  system,
  onSelect,
}: {
  system: BusinessSystem;
  onSelect: (id: BusinessSystemId) => void;
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => onSelect(system.id)}
      className="group flex w-full flex-col rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-slate-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700 dark:hover:bg-slate-900"
    >
      <div className="flex items-start gap-4">
        <SystemIcon system={system} />
        <div className="min-w-0 flex-1">
          <p className={`text-xs font-semibold uppercase tracking-[0.2em] ${system.accentClass}`}>
            {system.shortName}
          </p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{system.name}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{system.tagline}</p>
        </div>
      </div>
      <p className={`mt-4 text-sm leading-relaxed ${mutedClass}`}>{system.description}</p>
      <span className="mt-5 inline-flex items-center text-sm font-medium text-amber-700 transition group-hover:text-amber-800 dark:text-amber-400 dark:group-hover:text-amber-300">
        Open {system.shortName}
        <svg className="ml-1.5 h-4 w-4 transition group-hover:translate-x-0.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
          <path
            fillRule="evenodd"
            d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z"
            clipRule="evenodd"
          />
        </svg>
      </span>
    </button>
  );
}

/** Opens a companion product in a new tab — does not enter Azra OS ERP auth/routes. */
function ExternalProductCard({ product }: { product: ExternalProduct }): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => launchExternalProduct(product)}
      className="group flex w-full flex-col rounded-2xl border border-teal-500/30 bg-white p-6 text-left shadow-sm transition hover:border-teal-500/50 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 dark:border-teal-500/25 dark:bg-slate-900/60 dark:hover:border-teal-400/40 dark:hover:bg-slate-900"
    >
      <div className="flex items-start gap-4">
        <div
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${product.gradientClass} text-lg font-bold text-white shadow-lg`}
        >
          {product.iconLetter}
        </div>
        <div className="min-w-0 flex-1">
          <p className={`text-xs font-semibold uppercase tracking-[0.2em] ${product.accentClass}`}>
            {product.shortName} · External
          </p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{product.name}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{product.tagline}</p>
        </div>
      </div>
      <p className={`mt-4 text-sm leading-relaxed ${mutedClass}`}>{product.description}</p>
      <span className="mt-5 inline-flex items-center text-sm font-medium text-teal-700 transition group-hover:text-teal-800 dark:text-teal-400 dark:group-hover:text-teal-300">
        Launch app
        <svg className="ml-1.5 h-4 w-4 transition group-hover:translate-x-0.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
          <path
            fillRule="evenodd"
            d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z"
            clipRule="evenodd"
          />
        </svg>
      </span>
    </button>
  );
}

export function SystemSelectPage(): JSX.Element {
  const [params] = useSearchParams();
  const sessionReady = useSessionReady();
  const systemReady = useSystemReady();
  const accessToken = useSessionStore((s) => s.accessToken);
  const claims = useSessionStore((s) => s.claims);
  const branch = usePopsStore((s) => s.branch);
  const displayRole = usePopsStore((s) => s.displayRole);
  const setSystem = useSystemStore((s) => s.setSystem);
  const persistedSystemId = useSystemStore((s) => s.systemId);

  // Support/re-provisioning hatch: `/?reset-install=1` unbinds this machine.
  if (params.get("reset-install") === "1" && getInstalledSystemId()) {
    clearDeviceInstall();
  }

  // Wait for storage hydrate — otherwise a logged-in user briefly sees the picker
  // (looks like a fake login) before redirecting into their system.
  if (!sessionReady || !systemReady) {
    return <SessionLoadingScreen />;
  }

  const lockedSystemId = getEffectiveSystemLock();
  const availableSystems = getAvailableSystems();
  const externalProducts = IS_SUITE ? getExternalProducts() : [];

  // Any live session must leave the picker (Super Admin → control plane, tenant → their system).
  // SystemGate re-binds JWT systemType so ERP routes never bounce back here.
  if (accessToken) {
    const home =
      loggedInHomePath({
        claims,
        preferredSystemId: persistedSystemId,
        lockedSystemId,
        hasBranch: Boolean(branch),
        displayRole,
      }) ?? "/pops/branches";
    return <Navigate to={home} replace />;
  }

  // Single-system installers, and pharmacy/store device locks, skip the picker.
  // Restaurant-family locks still show Restaurant + Ice Cream Bar in suite.
  if (lockedSystemId && (isSingleSystemEdition() || !isRestaurantFamilySystem(lockedSystemId))) {
    return <Navigate to={roleSelectPath(lockedSystemId)} replace />;
  }

  function onSelect(id: BusinessSystemId): void {
    setSystem(id);
    window.location.assign(roleSelectPath(id));
  }

  return (
    <div className="mx-auto min-h-screen max-w-5xl bg-slate-50 px-6 py-10 dark:bg-slate-950">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-700 dark:text-amber-400">
            Azra OS
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Choose your business system
          </h1>
          <p className={`mt-2 max-w-xl text-sm ${mutedClass}`}>
            Sign in to the system you administer. After login you must sign out before opening another system.
          </p>
        </div>
        <ThemeToggle compact />
      </header>

      <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-2">
        {availableSystems.map((system) => (
          <SystemCard key={system.id} system={system} onSelect={onSelect} />
        ))}
      </div>

      {externalProducts.length > 0 ? (
        <section className="mt-12">
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-400">
            Companion apps
          </h2>
          <p className={`mt-2 max-w-2xl text-sm ${mutedClass}`}>
            Separate products with their own login and database. Opening one does not sign you into
            Azra OS ERP.
          </p>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-2">
            {externalProducts.map((product) => (
              <ExternalProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      ) : null}

      <p className="mt-10 text-center text-xs text-slate-500 dark:text-slate-500">
        Offline-first · multi-tenant RBAC · strict system isolation
      </p>
    </div>
  );
}
