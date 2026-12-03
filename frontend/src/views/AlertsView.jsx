import { useState } from "react";
import { api } from "../api";
import { ALERT_KINDS, Badge, ErrorBanner, formatDate, usePolling } from "../shared";

export default function AlertsView() {
  const alerts = usePolling("/alerts", 3000);
  const [error, setError] = useState(null);

  async function acknowledge(id) {
    try {
      await api(`/alerts/${id}/ack`, { method: "POST" });
      alerts.reload();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <>
      <h1>Alertas</h1>
      <p className="muted">Puerta forzada, puerta abierta demasiado tiempo y bloqueos del teclado.</p>
      <ErrorBanner message={alerts.error ?? error} />
      {alerts.data?.length === 0 && <p className="card muted">No hay alertas.</p>}
      <ul className="alert-list">
        {alerts.data?.map((a) => (
          <li key={a.id} className={`card alert-item ${a.acknowledged ? "done" : ""}`}>
            <div>
              <Badge tone={a.acknowledged ? "neutral" : a.kind === "puerta_forzada" ? "bad" : "warn"}>
                {ALERT_KINDS[a.kind] ?? a.kind}
              </Badge>
              <p className="alert-msg">{a.message}</p>
              <p className="muted small">
                {a.device_id} · {formatDate(a.created_at)}
              </p>
            </div>
            {a.acknowledged ? (
              <span className="muted small">Atendida</span>
            ) : (
              <button className="btn" onClick={() => acknowledge(a.id)}>
                Marcar como atendida
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
