import { Button } from "@platform/ui";
import { AuthClient, isLikelyNetworkFailure } from "@platform/auth-client";
import { isOnline } from "@platform/connectivity";
import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { decodeAccessToken, isSuperAdminClaims } from "../lib/jwt";
import { getApiBaseUrl } from "../lib/apiBase";
import { useSystemReady } from "../hooks/useSystemReady";
import {
  assignedSystemAllows,
  getBusinessSystem,
  getErpEntryPath,
  isBusinessSystemId,
} from "../lib/businessSystems";
import { resolveAssignedBusinessSystemId } from "../lib/assignedSystem";
import {
  clearDeviceInstall,
  getEffectiveSystemLock,
  getInstalledSystemId,
  recordDeviceInstall,
} from "../lib/deviceInstall";
import { isSingleSystemEdition } from "../lib/edition";
import { loggedInHomePath } from "../lib/loggedInHomePath";
import {
  loginRolesForSystem,
  membershipMatchesLoginRole,
  parseLoginRoleParam,
  roleSelectPath,
  DEMO_OWNER_PASSWORD,
  DEMO_STAFF_PASSWORD,
  DEMO_SUPER_ADMIN_EMAIL,
  DEMO_SUPER_ADMIN_PASSWORD,
} from "../lib/loginRoles";
import { useSystemStore } from "../stores/systemStore";
import { SessionLoadingScreen } from "../components/SessionLoadingScreen";
import { ThemeToggle } from "../components/ThemeToggle";
import { fieldInputClass, loginCardClass, mutedClass, subtleClass } from "../pops/lib/themeClasses";
import { getOrCreateDeviceId } from "../lib/deviceId";
import {
  offlineLoginMessage,
  rememberOfflineIdentity,
  verifyOfflinePassword,
} from "../lib/offlineAuth";
import { useSessionStore } from "../stores/sessionStore";
import { usePopsStore } from "../stores/popsStore";
import { findUserIdByPin, isValidPin, loadBranchPinMap } from "../pops/lib/posPinAuth";
import { isPopsRole } from "../pops/lib/roleAccess";
import { normalizeMembershipRole } from "../lib/loginRoles";
import { isLocalDataMode } from "../stores/dataModeStore";
import { useSessionReady } from "../hooks/useSessionReady";

type LoginMode = "password" | "pin";

export function LoginPage(): JSX.Element {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const sessionReady = useSessionReady();
  const systemReady = useSystemReady();
  const isSuperAdminLogin = params.get("role") === "super_admin";
  const selectedRole = parseLoginRoleParam(params.get("role"));
  const accessToken = useSessionStore((s) => s.accessToken);
  const claims = useSessionStore((s) => s.claims);
  const setTokens = useSessionStore((s) => s.setTokens);
  const clearSession = useSessionStore((s) => s.clear);
  const branch = usePopsStore((s) => s.branch);
  const displayRole = usePopsStore((s) => s.displayRole);
  const setDisplayRole = usePopsStore((s) => s.setDisplayRole);
  const setSystem = useSystemStore((s) => s.setSystem);
  const persistedSystemId = useSystemStore((s) => s.systemId);
  const querySystem = params.get("system");
  const systemLock = getEffectiveSystemLock();
  const queryId = querySystem && isBusinessSystemId(querySystem) ? querySystem : null;
  const systemId = isSingleSystemEdition()
    ? (systemLock ?? queryId ?? persistedSystemId)
    : (queryId ?? systemLock ?? persistedSystemId);
  const system = systemId ? getBusinessSystem(systemId) : null;

  const roleMeta = useMemo(() => {
    if (isSuperAdminLogin) {
      return {
        id: "super_admin" as const,
        label: "Super Admin",
        description: "Full control of every business system and client installation",
        demoEmail: DEMO_SUPER_ADMIN_EMAIL,
        kind: "admin" as const,
      };
    }
    if (!systemId || !selectedRole) return null;
    const { admin, staff } = loginRolesForSystem(systemId);
    if (admin.id === selectedRole) return { ...admin, kind: "admin" as const };
    const staffRole = staff.find((r) => r.id === selectedRole);
    return staffRole ? { ...staffRole, kind: "staff" as const } : null;
  }, [systemId, selectedRole, isSuperAdminLogin]);

  const isAdminLogin = roleMeta?.kind === "admin";
  const [mode, setMode] = useState<LoginMode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [pinEmail, setPinEmail] = useState("");
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!roleMeta) return;
    // Client EXEs (Restaurant / Store / Pharmacy): empty fields — user types given credentials.
    // Suite keeps demo autofill for platform testing only.
    if (isSingleSystemEdition()) {
      setEmail("");
      setPinEmail("");
      setPassword("");
    } else {
      setEmail(roleMeta.demoEmail ?? "");
      setPinEmail(roleMeta.demoEmail ?? "");
      if (isSuperAdminLogin) {
        setPassword(DEMO_SUPER_ADMIN_PASSWORD);
      } else if (roleMeta.kind === "admin") {
        setPassword(DEMO_OWNER_PASSWORD);
      } else {
        setPassword(DEMO_STAFF_PASSWORD);
      }
    }
    setMode("password");
    setError(null);
    setMfaToken(null);
    setMfaCode("");
  }, [roleMeta?.id, roleMeta?.kind, roleMeta?.demoEmail, isSuperAdminLogin]);

  useEffect(() => {
    if (querySystem && isBusinessSystemId(querySystem) && querySystem !== persistedSystemId) {
      setSystem(querySystem);
    }
  }, [querySystem, persistedSystemId, setSystem]);

  if (!sessionReady || (!systemReady && !isSuperAdminLogin && !systemId)) {
    return <SessionLoadingScreen />;
  }

  // Already signed in — never open another login form until the user signs out.
  if (accessToken && claims) {
    const home =
      loggedInHomePath({
        claims,
        preferredSystemId: systemId ?? persistedSystemId,
        lockedSystemId: getEffectiveSystemLock(),
        hasBranch: Boolean(branch),
        displayRole,
      }) ?? "/";
    return <Navigate to={home} replace />;
  }

  // Locked client installers cannot open Super Admin at all.
  if (isSuperAdminLogin && isSingleSystemEdition()) {
    const locked = getEffectiveSystemLock() ?? getInstalledSystemId();
    return <Navigate to={locked ? roleSelectPath(locked) : "/"} replace />;
  }

  // Once a business system is installed on this machine the Super Admin console
  // is no longer reachable from it — the device belongs to that system admin.
  if (isSuperAdminLogin && getInstalledSystemId()) {
    return <Navigate to={roleSelectPath(getInstalledSystemId()!)} replace />;
  }

  if (isSuperAdminLogin) {
    // fall through to render Super Admin login form
  } else if (!systemId || !system) {
    return <Navigate to="/" replace />;
  } else if (!selectedRole || !roleMeta) {
    return <Navigate to={systemId ? roleSelectPath(systemId) : "/"} replace />;
  }

  async function completeLogin(
    accessToken: string,
    refreshToken: string,
    opts?: { offline?: boolean; lastOnlineAt?: string | null },
  ): Promise<void> {
    const claims = decodeAccessToken(accessToken);
    const loginEmail = email.trim().toLowerCase() || null;
    const offline = Boolean(opts?.offline);

    if (isSuperAdminLogin) {
      if (!isSuperAdminClaims(claims)) {
        clearSession();
        throw new Error("This account is not a Super Admin.");
      }
      setTokens(accessToken, refreshToken, claims, loginEmail, {
        offline,
        lastOnlineAt: opts?.lastOnlineAt,
      });
      navigate("/super-admin", { replace: true });
      return;
    }

    if (isSuperAdminClaims(claims)) {
      clearSession();
      if (isSingleSystemEdition()) {
        throw new Error("This app does not support Super Admin login. Use your business credentials.");
      }
      throw new Error("Super Admin accounts must sign in from the Super Admin login.");
    }

    if (!membershipMatchesLoginRole(claims.role, selectedRole!)) {
      clearSession();
      const actual = claims.role ?? "unknown";
      throw new Error(
        `This account is role “${actual}”, but you chose “${roleMeta!.label}”. Go back and pick the matching role.`,
      );
    }

    const assignedSystemId = resolveAssignedBusinessSystemId(claims, {
      preferred: systemId ?? getInstalledSystemId(),
    });
    if (assignedSystemId && systemId && !assignedSystemAllows(assignedSystemId, systemId)) {
      clearSession();
      throw new Error(
        `This account is permanently assigned to the ${assignedSystemId} system and cannot access ${systemId}.`,
      );
    }

    const lockedId =
      systemId === "ice-cream-bar" &&
      (assignedSystemId === "restaurant" || assignedSystemId === "ice-cream-bar")
        ? "ice-cream-bar"
        : (assignedSystemId ?? systemId!);
    // Provision this device for the account's system: after logout the app
    // returns here instead of the picker or the Super Admin login.
    recordDeviceInstall(
      lockedId === "embroidery" ? "embroidery" : (claims.systemType ?? lockedId),
      lockedId,
    );
    setSystem(lockedId);
    setTokens(accessToken, refreshToken, claims, loginEmail, {
      offline,
      lastOnlineAt: opts?.lastOnlineAt,
    });
    if (!offline && loginEmail && password) {
      try {
        await rememberOfflineIdentity({
          email: loginEmail,
          password,
          claims,
          accessToken,
          refreshToken,
        });
      } catch {
        /* SQLite unavailable — online session still works */
      }
      void fetch(`${getApiBaseUrl()}/v1/sync/register-device`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          deviceId: getOrCreateDeviceId(),
          deviceName: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 80) : "desktop",
          platform: "launcher",
        }),
      }).catch(() => {
        /* device table may not be migrated yet */
      });
    }
    const display = normalizeMembershipRole(claims.role) ?? selectedRole!;
    if (isPopsRole(claims.role) || claims.role === "owner") {
      setDisplayRole(display);
    }
    navigate(getErpEntryPath(lockedId, false));
  }

  async function tryOfflineLogin(opts?: {
    /** When online API failed first, keep that error if no offline profile exists. */
    onlineError?: string;
  }): Promise<boolean> {
    const verified = await verifyOfflinePassword(email, password);
    if (verified.ok && verified.identity.lastAccessToken && verified.identity.lastRefreshToken) {
      await completeLogin(verified.identity.lastAccessToken, verified.identity.lastRefreshToken, {
        offline: true,
        lastOnlineAt: verified.identity.lastOnlineAt,
      });
      return true;
    }
    if (opts?.onlineError && (!verified.ok && verified.reason === "never")) {
      setError(
        `${opts.onlineError} If you have signed in online on this device before, an offline profile will be saved.`,
      );
      return false;
    }
    setError(
      verified.ok
        ? "Offline profile is incomplete. Sign in online once first."
        : offlineLoginMessage(verified.reason),
    );
    return false;
  }

  async function onSubmitPassword(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      // Local-only mode: never hit the cloud API.
      if (isLocalDataMode()) {
        await tryOfflineLogin();
        return;
      }
      // Always try online first when not local-only. navigator.onLine is often wrong
      // (Wi‑Fi on but WebView still reports offline) and was skipping the API entirely.
      try {
        const client = new AuthClient({ baseUrl: getApiBaseUrl() });
        const result = await client.login(email, password);
        if (result.kind === "mfa") {
          setMfaToken(result.mfaToken);
          setMfaCode("");
          setError(null);
          return;
        }
        await completeLogin(result.tokens.accessToken, result.tokens.refreshToken);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Login failed";
        if (isLikelyNetworkFailure(err) || !isOnline()) {
          await tryOfflineLogin({ onlineError: msg });
          return;
        }
        throw err;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function onSubmitMfa(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!mfaToken) return;
    setError(null);
    setLoading(true);
    try {
      const client = new AuthClient({ baseUrl: getApiBaseUrl() });
      const tokens = await client.loginMfa(mfaToken, mfaCode.trim());
      setMfaToken(null);
      setMfaCode("");
      await completeLogin(tokens.accessToken, tokens.refreshToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authenticator login failed");
    } finally {
      setLoading(false);
    }
  }

  async function onSubmitPin(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (!branch?.code) {
      setError("Select a branch before using PIN login (switch branch after first password login, or ask admin).");
      return;
    }
    if (!isValidPin(pin)) {
      setError("Enter a 4-digit PIN.");
      return;
    }
    const userId = findUserIdByPin(branch.code, pin);
    if (!userId) {
      setError("PIN not recognized for this branch.");
      return;
    }
    if (!pinEmail.trim()) {
      setError("Enter your staff email linked to this PIN.");
      return;
    }
    setLoading(true);
    try {
      const client = new AuthClient({ baseUrl: getApiBaseUrl() });
      const result = await client.login(pinEmail.trim(), password);
      if (result.kind === "mfa") {
        setError("This account requires Google Authenticator. Use Super Admin login.");
        return;
      }
      await completeLogin(result.tokens.accessToken, result.tokens.refreshToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PIN login failed — verify email and password.");
    } finally {
      setLoading(false);
    }
  }

  const pinUsers = branch?.code ? Object.keys(loadBranchPinMap(branch.code)).length : 0;
  const accentRing = isAdminLogin
    ? "ring-1 ring-teal-500/40"
    : "ring-1 ring-teal-500/25";

  if (isSuperAdminLogin && roleMeta) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center bg-[var(--bg)] px-6 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="text-xs font-medium text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            ← Systems
          </button>
          <ThemeToggle />
        </div>
        <div className="mb-3 rounded-lg border border-[color:var(--brand)]/25 bg-[var(--brand-cream)] px-3 py-2 text-center text-xs font-semibold text-[color:var(--ink)]">
          Desktop v{__APP_VERSION__} · auto-update live · API {getApiBaseUrl().replace(/^https?:\/\//, "")}
        </div>
        <div className={`${loginCardClass} border-teal-500/20 shadow-lg shadow-teal-900/5 ring-1 ring-teal-500/35`}>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700 dark:text-teal-300">
            Azra OS
          </p>
          <h1 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">
            {roleMeta.label}
          </h1>
          <p className={`mt-1 text-sm ${mutedClass}`}>{roleMeta.description}</p>
          {mfaToken ? (
            <form className="mt-4 space-y-4" onSubmit={onSubmitMfa}>
              <p className={`text-sm ${mutedClass}`}>
                Enter the 6-digit code from Google Authenticator for this Super Admin account.
              </p>
              <label className={`block text-sm ${subtleClass}`}>
                Authenticator code
                <input
                  className={`mt-1 w-full ${fieldInputClass} tracking-[0.35em]`}
                  value={mfaCode}
                  onChange={(ev) => setMfaCode(ev.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={6}
                  autoFocus
                />
              </label>
              {error ? <div className="text-sm text-red-600 dark:text-red-400">{error}</div> : null}
              <Button className="w-full !bg-teal-700 hover:!bg-teal-800" disabled={loading || mfaCode.length !== 6} type="submit">
                {loading ? "Verifying…" : "Verify & continue"}
              </Button>
              <button
                type="button"
                className="w-full text-xs font-medium text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                onClick={() => {
                  setMfaToken(null);
                  setMfaCode("");
                  setError(null);
                }}
              >
                ← Back to password
              </button>
            </form>
          ) : (
            <form className="mt-4 space-y-4" onSubmit={onSubmitPassword}>
              <label className={`block text-sm ${subtleClass}`}>
                Email
                <input
                  className={`mt-1 w-full ${fieldInputClass}`}
                  value={email}
                  onChange={(ev) => setEmail(ev.target.value)}
                  autoComplete="username"
                />
              </label>
              <label className={`block text-sm ${subtleClass}`}>
                Password
                <input
                  className={`mt-1 w-full ${fieldInputClass}`}
                  type="password"
                  value={password}
                  onChange={(ev) => setPassword(ev.target.value)}
                  autoComplete="current-password"
                />
              </label>
              {error ? <div className="text-sm text-red-600 dark:text-red-400">{error}</div> : null}
              <Button className="w-full !bg-teal-700 hover:!bg-teal-800" disabled={loading} type="submit">
                {loading ? "Signing in…" : "Sign in as Super Admin"}
              </Button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center bg-[var(--bg)] px-6 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(systemId ? roleSelectPath(systemId) : "/role")}
          className="text-xs font-medium text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          ← Change role
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              clearDeviceInstall();
              useSystemStore.getState().clearSystem();
              clearSession();
              window.location.assign("/?reset-install=1");
            }}
            className="text-xs font-medium text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            ← Systems
          </button>
          <ThemeToggle />
        </div>
      </div>

      <div className="mb-3 rounded-lg border border-[color:var(--brand)]/25 bg-[var(--brand-cream)] px-3 py-2 text-center text-xs font-semibold text-[color:var(--ink)]">
        Desktop v{__APP_VERSION__} · auto-update live
      </div>

      <div className={`${loginCardClass} shadow-lg ${accentRing}`}>
        <p className={`text-xs font-semibold uppercase tracking-[0.2em] ${system!.accentClass}`}>
          {system!.shortName}
        </p>
        <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
          {isAdminLogin ? "Admin login" : "Staff login"}
        </p>
        <h1 className="mt-1 text-lg font-semibold text-[color:var(--ink)]">
          {roleMeta!.label}
        </h1>
        <p className={`mt-1 text-sm ${mutedClass}`}>{roleMeta!.description}</p>

        {!isAdminLogin ? (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium ${
                mode === "password"
                  ? "bg-teal-700 text-white dark:bg-teal-600"
                  : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
              }`}
              onClick={() => setMode("password")}
            >
              Email &amp; password
            </button>
            <button
              type="button"
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium ${
                mode === "pin"
                  ? "bg-teal-700 text-white dark:bg-teal-600"
                  : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
              }`}
              onClick={() => setMode("pin")}
            >
              4-digit PIN
            </button>
          </div>
        ) : null}

        {isAdminLogin || mode === "password" ? (
          <form className="mt-6 space-y-4" onSubmit={onSubmitPassword}>
            <label className={`block text-sm ${subtleClass}`}>
              Email
              <input
                className={`mt-1 w-full ${fieldInputClass}`}
                value={email}
                onChange={(ev) => setEmail(ev.target.value)}
                autoComplete="username"
              />
            </label>
            <label className={`block text-sm ${subtleClass}`}>
              Password
              <input
                className={`mt-1 w-full ${fieldInputClass}`}
                type="password"
                value={password}
                onChange={(ev) => setPassword(ev.target.value)}
                autoComplete="current-password"
              />
            </label>
            {error ? <div className="text-sm text-red-600 dark:text-red-400">{error}</div> : null}
            <Button className="w-full" disabled={loading} type="submit">
              {loading ? "Signing in…" : `Sign in as ${roleMeta!.label}`}
            </Button>
          </form>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={onSubmitPin}>
            <p className={`text-xs ${mutedClass}`}>
              {pinUsers > 0
                ? `${pinUsers} staff PIN(s) configured for this branch. Enter PIN, email, and password.`
                : "Admin must configure staff PINs under Users & access first."}
            </p>
            <label className={`block text-sm ${subtleClass}`}>
              4-digit PIN
              <input
                className={`mt-1 w-full ${fieldInputClass} tracking-[0.5em]`}
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                value={pin}
                onChange={(ev) => setPin(ev.target.value.replace(/\D/g, "").slice(0, 4))}
                autoComplete="one-time-code"
              />
            </label>
            <label className={`block text-sm ${subtleClass}`}>
              Staff email
              <input
                className={`mt-1 w-full ${fieldInputClass}`}
                value={pinEmail}
                onChange={(ev) => setPinEmail(ev.target.value)}
                autoComplete="username"
              />
            </label>
            <label className={`block text-sm ${subtleClass}`}>
              Password
              <input
                className={`mt-1 w-full ${fieldInputClass}`}
                type="password"
                value={password}
                onChange={(ev) => setPassword(ev.target.value)}
                autoComplete="current-password"
              />
            </label>
            {error ? <div className="text-sm text-red-600 dark:text-red-400">{error}</div> : null}
            <Button className="w-full" disabled={loading} type="submit">
              {loading ? "Signing in…" : `Sign in as ${roleMeta!.label}`}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
