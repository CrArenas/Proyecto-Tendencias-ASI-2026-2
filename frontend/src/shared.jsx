import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

export const ROLES = {
  admin: "Administrador",
  docente: "Docente",
  monitor: "Monitor",
  estudiante: "Estudiante",
};

export const REASONS = {
  concedido: "Concedido",
  pin_invalido: "PIN incorrecto",
  usuario_inactivo: "Usuario inactivo",
  fuera_de_horario: "Fuera de horario",
  teclado_bloqueado: "Teclado bloqueado",
};

export const ALERT_KINDS = {
  puerta_forzada: "Puerta forzada",
  puerta_abierta: "Puerta abierta demasiado tiempo",
  teclado_bloqueado: "Teclado bloqueado",
};

export const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export const formatDate = (iso) =>
  new Date(iso).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "medium" });

/** Pide `path` al montar y luego cada `intervalMs`; `reload` fuerza una recarga. */
export function usePolling(path, intervalMs) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    try {
      setData(await api(path));
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, [path]);

  useEffect(() => {
    reload();
    const id = setInterval(reload, intervalMs);
    return () => clearInterval(id);
  }, [reload, intervalMs]);

  return { data, error, reload };
}

export function Badge({ tone, children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function ErrorBanner({ message }) {
  return message ? (
    <p className="error-banner" role="alert">
      {message}
    </p>
  ) : null;
}
