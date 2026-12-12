import { useState, type FormEvent } from "react";
import { apiFetch } from "../lib/api";
import type { Session } from "../lib/session";

export function AuthPage({ onAuthed }: { onAuthed: (s: Session) => void }): JSX.Element {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  async function submitLogin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await apiFetch<Session>("/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      onAuthed(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand-kicker">Provisioned by Super Admin</div>
        <h1>AI Camera Monitoring</h1>
        <p className="muted" style={{ marginTop: "0.5rem" }}>
          Sign in with the <strong>business admin email and password</strong> that Super Admin set
          for your organization (after Unlock AI Camera). Organizations are not created from this
          page.
        </p>

        <form className="stack" style={{ marginTop: "1.25rem" }} onSubmit={submitLogin}>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              required
              autoComplete="username"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              required
              minLength={6}
              autoComplete="current-password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
            />
          </label>
          {error ? <p className="error">{error}</p> : null}
          <button className="btn" type="submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
