import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import type { Session } from "../lib/session";

type Dashboard = {
  stats: {
    cameras: number;
    camerasOnline: number;
    devices: number;
    devicesOnline: number;
    integrations: number;
    events24h: number;
  };
  brands: Array<{ id: string; label: string; description: string }>;
  recentEvents: Array<{ id: string; type: string; tableRef: string | null; createdAt: string }>;
};

export function DashboardPage({ session }: { session: Session }): JSX.Element {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const d = await apiFetch<Dashboard>("/v1/dashboard", { token: session.accessToken });
        if (!cancelled) setData(d);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session.accessToken]);

  return (
    <div>
      <h2 className="page-title">Operations dashboard</h2>
      <p className="page-sub">
        Cameras, edge connectors, and ERP links for {session.organization.name} (
        {session.organization.countryCode}).
      </p>
      {error ? <p className="error">{error}</p> : null}
      <div className="grid-stats">
        <div className="stat">
          <div className="stat-label">Cameras</div>
          <div className="stat-value">{data?.stats.cameras ?? "—"}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Cameras online</div>
          <div className="stat-value">{data?.stats.camerasOnline ?? "—"}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Edge devices</div>
          <div className="stat-value">
            {data ? `${data.stats.devicesOnline}/${data.stats.devices}` : "—"}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Events (24h)</div>
          <div className="stat-value">{data?.stats.events24h ?? "—"}</div>
        </div>
      </div>

      <div className="stack">
        <div className="card">
          <h3 style={{ margin: 0 }}>Supported camera brands</h3>
          <p className="muted" style={{ marginTop: "0.35rem" }}>
            Modular adapters — ONVIF / RTSP / vendor APIs. Inference stays on the edge agent.
          </p>
          <div className="row" style={{ marginTop: "0.75rem" }}>
            {(data?.brands ?? []).map((b) => (
              <span key={b.id} className="pill" title={b.description}>
                {b.label}
              </span>
            ))}
          </div>
        </div>

        <div className="card">
          <h3 style={{ margin: 0 }}>Recent integration events</h3>
          {(data?.recentEvents?.length ?? 0) === 0 ? (
            <p className="muted">No events yet. Connect an Azra OS / ERP system to push occupancy events.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Table</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {data!.recentEvents.map((e) => (
                  <tr key={e.id}>
                    <td className="mono">{e.type}</td>
                    <td>{e.tableRef ?? "—"}</td>
                    <td>{new Date(e.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
