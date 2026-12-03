import { useEffect, useState } from "react";
import { auth } from "./api";
import Login from "./views/Login";
import StatusView from "./views/StatusView";
import UsersView from "./views/UsersView";
import LogsView from "./views/LogsView";
import AlertsView from "./views/AlertsView";

const TABS = [
  { id: "status", label: "Estado", View: StatusView },
  { id: "users", label: "Usuarios", View: UsersView },
  { id: "logs", label: "Accesos", View: LogsView },
  { id: "alerts", label: "Alertas", View: AlertsView },
];

export default function App() {
  const [loggedIn, setLoggedIn] = useState(Boolean(auth.get()));
  const [tab, setTab] = useState("status");

  useEffect(() => {
    const onLogout = () => setLoggedIn(false);
    window.addEventListener("accesolab:logout", onLogout);
    return () => window.removeEventListener("accesolab:logout", onLogout);
  }, []);

  if (!loggedIn) return <Login onSuccess={() => setLoggedIn(true)} />;

  const { View } = TABS.find((t) => t.id === tab);
  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          AccesoLab
        </div>
        <nav aria-label="Secciones">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`tab ${t.id === tab ? "active" : ""}`}
              aria-current={t.id === tab ? "page" : undefined}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <button
          className="btn btn-ghost"
          onClick={() => {
            auth.clear();
            setLoggedIn(false);
          }}
        >
          Cerrar sesión
        </button>
      </header>
      <main className="content">
        <View />
      </main>
    </div>
  );
}
