import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BottomNav } from "../components/BottomNav";
import { ThemeToggle } from "../components/ThemeToggle";
import { clearBranch, clearSession, loadBranch, loadSession } from "../lib/auth";
import { loadTheme } from "../lib/theme";
import { syncNow } from "../lib/ledger";

const GROUPS = [
  {
    title: "Trade",
    links: [
      { to: "/sale", title: "New sale", note: "Sell + cash / bank" },
      { to: "/purchase", title: "Purchase entry", note: "Buy phone · add stock" },
      { to: "/history", title: "Sale / Purchase history", note: "Browse synced ledger" },
      { to: "/stock", title: "Stock / Inventory", note: "In-stock phones & IMEI" },
    ],
  },
  {
    title: "Settings",
    links: [{ to: "/receipt", title: "Bill print settings", note: "Colors · paper · preview" }],
  },
] as const;

export function MorePage(): React.JSX.Element {
  const navigate = useNavigate();
  const branch = loadBranch()!;
  const session = loadSession()!;
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const theme = loadTheme();

  async function onSync(): Promise<void> {
    setSyncing(true);
    setMsg(null);
    try {
      const result = await syncNow(branch.code, session.accessToken);
      setMsg(result === "ok" ? "Synced laptop ↔ iPhone cloud" : "Offline — local data kept");
    } catch {
      setMsg("Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  function logout(): void {
    clearSession();
    clearBranch();
    navigate("/", { replace: true });
  }

  return (
    <>
      <main className="mz-page">
        <header className="mz-navy">
          <div>
            <h1>More</h1>
            <p className="sub">
              {branch.name} · {session.email || "shop user"}
            </p>
          </div>
          <ThemeToggle className="icon-btn ghost" />
        </header>

        {msg ? <p className="banner">{msg}</p> : null}

        {GROUPS.map((group) => (
          <section key={group.title} className="stack-gap">
            <p className="section-label">{group.title}</p>
            <div className="more-group">
              {group.links.map((link) => (
                <Link key={link.to} className="more-link" to={link.to}>
                  <div>
                    <strong>{link.title}</strong>
                    <div className="note">{link.note}</div>
                  </div>
                  <span className="chev">›</span>
                </Link>
              ))}
            </div>
          </section>
        ))}

        <section className="card stack-gap" style={{ gap: 10 }}>
          <p className="section-label" style={{ margin: 0 }}>
            Device
          </p>
          <div className="row-between">
            <div>
              <strong>Theme</strong>
              <div className="muted">{theme === "dark" ? "Dark" : "Light"} mode</div>
            </div>
            <ThemeToggle className="icon-btn" />
          </div>
          <button type="button" className="btn btn-soft" onClick={() => void onSync()} disabled={syncing}>
            {syncing ? "Syncing…" : "Sync laptop ↔ mobile"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={logout}>
            Sign out
          </button>
          <p className="muted" style={{ textAlign: "center", margin: 0 }}>
            Azra OS MobiZone Web · v1.1.0
          </p>
        </section>
      </main>
      <BottomNav />
    </>
  );
}
