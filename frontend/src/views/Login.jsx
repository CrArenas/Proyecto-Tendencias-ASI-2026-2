import { useState } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { api, auth } from "../api";
import { ErrorBanner, JanusMark } from "../shared";

export default function Login({ onSuccess }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { token } = await api("/login", { method: "POST", body: { username, password } });
      auth.set(token);
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <section className="login-art" aria-hidden="true">
        <div className="login-faces">
          <JanusMark size={180} />
        </div>
        <p className="login-motto">
          Una cara mira hacia afuera.
          <br />
          La otra, hacia adentro.
        </p>
      </section>
      <section className="login-panel">
        <form className="login-form" onSubmit={submit}>
          <div className="login-brand">
            <JanusMark size={34} />
            <span>Janus</span>
          </div>
          <h1>Control de acceso del laboratorio</h1>
          <p className="muted">Ingresa con la cuenta de administración.</p>
          <div className="field">
            <label htmlFor="user">Usuario</label>
            <input id="user" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
          </div>
          <div className="field">
            <label htmlFor="pass">Contraseña</label>
            <input
              id="pass"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          <ErrorBanner message={error} />
          <button className="btn btn-primary btn-wide" disabled={busy}>
            {busy ? "Ingresando..." : "Ingresar"}
            <ArrowRight size={18} weight="bold" aria-hidden="true" />
          </button>
        </form>
      </section>
    </div>
  );
}
