import { NavLink } from "react-router-dom";
import type { ReactNode } from "react";
import type { Session } from "../lib/session";
import { getApiBase } from "../lib/api";

export function Shell({
  session,
  onLogout,
  children,
}: {
  session: Session;
  onLogout: () => void;
  children: ReactNode;
}): JSX.Element {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-kicker">Azra OS ecosystem</div>
          <h1 className="brand-title">AI Camera Monitoring</h1>
          <p className="muted" style={{ margin: "0.4rem 0 0", fontSize: "0.8rem" }}>
            Independent product · {session.organization.name}
          </p>
        </div>
        <nav className="nav">
          <NavLink to="/" end>
            Dashboard
          </NavLink>
          <NavLink to="/cameras">Cameras</NavLink>
          <NavLink to="/devices">Edge devices</NavLink>
          <NavLink to="/integrations">Connected systems</NavLink>
          <NavLink to="/events">Events</NavLink>
        </nav>
        <div style={{ marginTop: "auto", padding: "0.5rem 0.75rem" }}>
          <p className="muted" style={{ fontSize: "0.78rem", margin: 0 }}>
            {session.user.name} · {session.user.role}
          </p>
          <p className="mono muted" style={{ fontSize: "0.7rem", margin: "0.35rem 0" }}>
            API {getApiBase()}
          </p>
          <button type="button" className="btn secondary" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
