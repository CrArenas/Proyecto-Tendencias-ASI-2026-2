import { useState } from "react";
import { Check, DoorOpen, Password, ShieldCheck, Warning } from "@phosphor-icons/react";
import { api } from "../api";
import { ALERT_KINDS, EmptyState, ErrorBanner, Segmented, Skeleton, formatDateTime, relativeTime, useNow, usePolling } from "../shared";

const ICONS = { puerta_forzada: Warning, puerta_abierta: DoorOpen, teclado_bloqueado: Password };

export default function AlertsView() {
  const now = useNow(5000);
  const alerts = usePolling("/alerts?limit=200", 3000);
  const [view, setView] = useState("pending");
  const [error, setError] = useState(null);

  const pending = alerts.data?.filter((a) => !a.acknowledged) ?? [];
  const done = alerts.data?.filter((a) => a.acknowledged) ?? [];
  const shown = view === "pending" ? pending : done;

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
      <header className="page-head">
        <div>
          <h1>Alertas</h1>
          <p className="muted">Puertas forzadas, puertas que se quedan abiertas y teclados bloqueados.</p>
        </div>
      </header>
      <div className="toolbar">
        <Segmented
          label="Estado de las alertas"
          value={view}
          onChange={setView}
          options={[
            { value: "pending", label: `Por atender (${pending.length})` },
            { value: "done", label: `Atendidas (${done.length})` },
          ]}
        />
      </div>
      <ErrorBanner message={alerts.error ?? error} />
      {!alerts.data ? (
        <Skeleton height={96} />
      ) : shown.length === 0 ? (
        <EmptyState icon={ShieldCheck} title={view === "pending" ? "Todo en orden" : "Aún no hay alertas atendidas"}>
          {view === "pending" ? "No hay alertas por atender." : null}
        </EmptyState>
      ) : (
        <ul className="alerts">
          {shown.map((a) => {
            const kind = ALERT_KINDS[a.kind] ?? { label: a.kind, tone: "warn" };
            const Icon = ICONS[a.kind] ?? Warning;
            return (
              <li key={a.id} className={`alert alert-${a.acknowledged ? "done" : kind.tone}`}>
                <span className="alert-icon">
                  <Icon size={22} weight="fill" aria-hidden="true" />
                </span>
                <div className="alert-body">
                  <p className="alert-title">{kind.label}</p>
                  <p className="alert-msg">{a.message}</p>
                  <p className="alert-meta">
                    <time dateTime={a.created_at} title={formatDateTime(a.created_at)}>
                      {relativeTime(a.created_at, now)}
                    </time>{" "}
                    en <span className="mono">{a.device_id}</span>
                  </p>
                </div>
                {!a.acknowledged && (
                  <button className="btn" onClick={() => acknowledge(a.id)}>
                    <Check size={16} weight="bold" aria-hidden="true" />
                    Marcar como atendida
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
