import { useEffect, useState, type FormEvent } from "react";
import { INTEGRATION_KINDS } from "../vendor/shared";
import { apiFetch, getApiBase } from "../lib/api";
import type { Session } from "../lib/session";

type Integration = {
  id: string;
  name: string;
  kind: string;
  apiKeyPrefix: string;
  webhookUrl: string | null;
  baseUrl: string | null;
  enabled: boolean;
};

export function IntegrationsPage({ session }: { session: Session }): JSX.Element {
  const [rows, setRows] = useState<Integration[]>([]);
  const [name, setName] = useState("Azra OS Restaurant ERP");
  const [kind, setKind] = useState("zivra");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const data = await apiFetch<{ integrations: Integration[] }>("/v1/integrations", {
      token: session.accessToken,
    });
    setRows(data.integrations);
  }

  useEffect(() => {
    refresh().catch((err) => setError(err instanceof Error ? err.message : "Load failed"));
  }, [session.accessToken]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatedKey(null);
    try {
      const data = await apiFetch<{ integration: Integration; apiKey: string }>("/v1/integrations", {
        method: "POST",
        token: session.accessToken,
        body: JSON.stringify({
          name,
          kind,
          webhookUrl: webhookUrl.trim() || null,
          enabled: true,
          config: {},
        }),
      });
      setCreatedKey(data.apiKey);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    }
  }

  return (
    <div>
      <h2 className="page-title">Connected systems</h2>
      <p className="page-sub">
        API keys for Azra OS and third-party ERP/POS. Applications stay separate — integrate over REST
        / webhooks only.
      </p>

      <form className="card stack" onSubmit={create} style={{ marginTop: "1.25rem" }}>
        <div className="row">
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label className="field">
            <span>Kind</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {INTEGRATION_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Outbound webhook URL (optional)</span>
            <input
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://erp.example/hooks/ai-camera"
            />
          </label>
        </div>
        <button className="btn" type="submit">
          Create integration + API key
        </button>
        {createdKey ? (
          <p className="success mono">
            API key (copy now): {createdKey}
          </p>
        ) : null}
        {error ? <p className="error">{error}</p> : null}
        <p className="muted mono" style={{ margin: 0 }}>
          Example: GET {getApiBase()}/v1/integrations/floor-summary
          <br />
          Authorization: Bearer &lt;api_key&gt;
        </p>
      </form>

      <div className="card" style={{ marginTop: "1rem" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Kind</th>
              <th>Key prefix</th>
              <th>Enabled</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td>
                <td>{r.kind}</td>
                <td className="mono">{r.apiKeyPrefix}…</td>
                <td>{r.enabled ? "Yes" : "No"}</td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="muted">
                  No connected systems yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
