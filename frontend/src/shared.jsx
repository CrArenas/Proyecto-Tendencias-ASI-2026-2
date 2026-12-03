import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

export const ROLES = {
  admin: "Administrador",
  docente: "Docente",
  monitor: "Monitor",
  estudiante: "Estudiante",
};

export const REASONS = {
  concedido: "Acceso concedido",
  pin_invalido: "PIN incorrecto",
  usuario_inactivo: "Usuario inactivo",
  fuera_de_horario: "Fuera de horario",
  teclado_bloqueado: "Teclado bloqueado",
};

export const ALERT_KINDS = {
  puerta_forzada: { label: "Puerta forzada", tone: "bad" },
  puerta_abierta: { label: "Puerta abierta demasiado tiempo", tone: "warn" },
  teclado_bloqueado: { label: "Teclado bloqueado", tone: "warn" },
};

export const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
export const WEEKDAY_INITIALS = ["L", "M", "X", "J", "V", "S", "D"];

export const hhmm = (t) => t.slice(0, 5);

export const formatTime = (iso) =>
  new Date(iso).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });

export const formatDateTime = (iso) =>
  new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });

export function relativeTime(iso, now) {
  const seconds = Math.max(0, Math.round((now - new Date(iso)) / 1000));
  if (seconds < 5) return "ahora";
  if (seconds < 60) return `hace ${seconds} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return formatDateTime(iso);
}

export function dayLabel(iso, now) {
  const day = new Date(iso);
  const today = new Date(now);
  const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startOf(today) - startOf(day)) / 86400000);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Ayer";
  return day.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
}

export const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

/** Pide `path` al montar y cada `intervalMs`. `updatedAt` permite mostrar si los datos están frescos. */
export function usePolling(path, intervalMs) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);

  const reload = useCallback(async () => {
    try {
      setData(await api(path));
      setError(null);
      setUpdatedAt(Date.now());
    } catch (e) {
      setError(e.message);
    }
  }, [path]);

  useEffect(() => {
    reload();
    const id = setInterval(reload, intervalMs);
    return () => clearInterval(id);
  }, [reload, intervalMs]);

  return { data, error, updatedAt, reload };
}

/** Reloj que avanza cada `intervalMs`: para tiempos relativos y cuentas regresivas. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Marca de Janus: dos medias lunas que miran en sentidos opuestos (afuera y adentro). */
export function JanusMark({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="janus-mark">
      <path d="M14.5 3a13 13 0 0 0 0 26z" fill="currentColor" />
      <path d="M17.5 3a13 13 0 0 1 0 26z" fill="var(--accent)" />
    </svg>
  );
}

export function Chip({ tone = "neutral", icon: Icon, children }) {
  return (
    <span className={`chip chip-${tone}`}>
      {Icon && <Icon size={14} weight="bold" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function LiveIndicator({ updatedAt, error, now }) {
  const stale = error || !updatedAt || now - updatedAt > 6000;
  return (
    <span className={`live ${stale ? "live-stale" : ""}`} role="status">
      <span className="live-dot" aria-hidden="true" />
      {stale ? "Sin conexión con el servidor" : "En vivo"}
    </span>
  );
}

export function ErrorBanner({ message }) {
  return message ? (
    <p className="error-banner" role="alert">
      {message}
    </p>
  ) : null;
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      <Icon size={40} weight="duotone" aria-hidden="true" />
      <p className="empty-title">{title}</p>
      {children && <p className="muted">{children}</p>}
    </div>
  );
}

export function Skeleton({ height = 72, count = 3 }) {
  return (
    <div className="skeleton-stack" aria-busy="true" aria-label="Cargando">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton" style={{ height }} />
      ))}
    </div>
  );
}

export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? "active" : ""}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
