import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ThemeToggle } from "../components/ThemeToggle";
import {
  clearBranch,
  clearSession,
  fetchBranches,
  loadBranch,
  loadSession,
  saveBranch,
  type Branch,
} from "../lib/auth";

export function BranchPage(): React.JSX.Element {
  const navigate = useNavigate();
  const session = loadSession()!;
  const [branches, setBranches] = useState<Branch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const existing = loadBranch();
    if (existing) {
      navigate("/home", { replace: true });
      return;
    }
    void (async () => {
      try {
        const list = await fetchBranches(session.accessToken);
        const scope = session.claims.branchScope?.trim() ?? "";
        const scoped =
          scope && scope.toLowerCase() !== "all"
            ? list.filter((b) => b.code.toUpperCase() === scope.toUpperCase())
            : list;
        setBranches(scoped);
        if (scoped.length === 1) {
          saveBranch(scoped[0]!);
          navigate("/home", { replace: true });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load branches");
      } finally {
        setLoading(false);
      }
    })();
  }, [navigate, session.accessToken, session.claims.branchScope]);

  function logout(): void {
    clearSession();
    clearBranch();
    navigate("/", { replace: true });
  }

  return (
    <main className="mz-page auth-page">
      <header className="mz-navy">
        <div>
          <p className="eyebrow" style={{ color: "var(--accent-bright)" }}>
            Azra OS MobiZone
          </p>
          <h1>Select branch</h1>
          <p className="sub">Same shops as desktop EXE / Android APK</p>
        </div>
        <div className="mz-navy-actions">
          <ThemeToggle className="icon-btn ghost" />
        </div>
      </header>

      {loading ? <p className="muted">Loading branches…</p> : null}
      {error ? <p className="banner danger">{error}</p> : null}

      <div>
        {branches.map((b) => (
          <button
            key={b.code}
            type="button"
            className="list-btn"
            onClick={() => {
              saveBranch(b);
              navigate("/home", { replace: true });
            }}
          >
            <strong>{b.name}</strong>
            <div className="muted">{b.code}</div>
          </button>
        ))}
        {!loading && branches.length === 0 && !error ? (
          <p className="empty">No branches available for this account.</p>
        ) : null}
      </div>

      <button type="button" className="btn btn-ghost" onClick={logout}>
        Sign out
      </button>
    </main>
  );
}
