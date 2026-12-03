import { useEffect, useState } from "react";
import { ClockCounterClockwise, Door, Moon, SignOut, Siren, Sun, UsersThree } from "@phosphor-icons/react";
import { auth } from "./api";
import { JanusMark } from "./shared";
import Login from "./views/Login";
import StatusView from "./views/StatusView";
import UsersView from "./views/UsersView";
import LogsView from "./views/LogsView";
import AlertsView from "./views/AlertsView";

const SECTIONS = [
  { id: "status", label: "Puerta", icon: Door, View: StatusView },
  { id: "logs", label: "Historial", icon: ClockCounterClockwise, View: LogsView },
  { id: "alerts", label: "Alertas", icon: Siren, View: AlertsView },
  { id: "users", label: "Personas", icon: UsersThree, View: UsersView },
];

const THEME_KEY = "janus-theme";

function useTheme() {
  const [theme, setTheme] = useState(
    () => localStorage.getItem(THEME_KEY) ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"),
  );
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);
  return [theme, () => setTheme(theme === "dark" ? "light" : "dark")];
}

export default function App() {
  const [loggedIn, setLoggedIn] = useState(Boolean(auth.get()));
  const [section, setSection] = useState("status");
  const [theme, toggleTheme] = useTheme();

  useEffect(() => {
    const onLogout = () => setLoggedIn(false);
    window.addEventListener("janus:logout", onLogout);
    return () => window.removeEventListener("janus:logout", onLogout);
  }, []);

  if (!loggedIn) return <Login onSuccess={() => setLoggedIn(true)} />;

  const { View } = SECTIONS.find((s) => s.id === section);
  return (
    <div className="shell">
      <aside className="rail">
        <div className="rail-brand" title="Janus">
          <JanusMark size={30} />
        </div>
        <nav className="rail-nav" aria-label="Secciones">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`rail-item ${id === section ? "active" : ""}`}
              aria-current={id === section ? "page" : undefined}
              onClick={() => setSection(id)}
            >
              <Icon size={22} weight={id === section ? "fill" : "regular"} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="rail-foot">
          <button
            className="rail-item"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
          >
            {theme === "dark" ? <Sun size={22} aria-hidden="true" /> : <Moon size={22} aria-hidden="true" />}
            <span>Tema</span>
          </button>
          <button
            className="rail-item"
            onClick={() => {
              auth.clear();
              setLoggedIn(false);
            }}
          >
            <SignOut size={22} aria-hidden="true" />
            <span>Salir</span>
          </button>
        </div>
      </aside>
      <main className="stage" key={section}>
        <View onNavigate={setSection} />
      </main>
    </div>
  );
}
