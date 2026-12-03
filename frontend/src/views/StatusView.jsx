import { Badge, ErrorBanner, REASONS, formatDate, usePolling } from "../shared";

function DeviceCard({ device }) {
  const keypadLocked = device.keypad_locked_seconds != null;
  return (
    <section className="card device-card" aria-label={`Dispositivo ${device.device_id}`}>
      <h3>Laboratorio · {device.device_id}</h3>
      <dl className="device-grid">
        <div>
          <dt>Cerradura</dt>
          <dd>
            {device.locked ? <Badge tone="neutral">Cerrada</Badge> : <Badge tone="ok">Abierta</Badge>}
          </dd>
        </div>
        <div>
          <dt>Puerta</dt>
          <dd>
            {device.door_open ? (
              <Badge tone="warn">Abierta · {device.door_open_seconds} s</Badge>
            ) : (
              <Badge tone="neutral">Cerrada</Badge>
            )}
          </dd>
        </div>
        <div>
          <dt>Teclado</dt>
          <dd>
            {keypadLocked ? (
              <Badge tone="bad">Bloqueado · {device.keypad_locked_seconds} s</Badge>
            ) : (
              <Badge tone="ok">Activo</Badge>
            )}
          </dd>
        </div>
        <div>
          <dt>PIN fallidos seguidos</dt>
          <dd className="num">{device.failed_attempts}</dd>
        </div>
      </dl>
    </section>
  );
}

export default function StatusView() {
  const status = usePolling("/status", 1500);
  const logs = usePolling("/access-logs?limit=8", 1500);
  const s = status.data;

  return (
    <>
      <h1>Estado en vivo</h1>
      <ErrorBanner message={status.error} />
      {s && (
        <>
          <div className="kpis">
            <div className="card kpi">
              <span className="kpi-value">{s.granted_today}</span>
              <span className="kpi-label">Accesos concedidos hoy</span>
            </div>
            <div className="card kpi">
              <span className="kpi-value">{s.denied_today}</span>
              <span className="kpi-label">Intentos denegados hoy</span>
            </div>
            <div className={`card kpi ${s.pending_alerts ? "kpi-alert" : ""}`}>
              <span className="kpi-value">{s.pending_alerts}</span>
              <span className="kpi-label">Alertas sin atender</span>
            </div>
          </div>
          {s.devices.length === 0 ? (
            <p className="card muted">Ningún dispositivo ha reportado su estado todavía.</p>
          ) : (
            s.devices.map((d) => <DeviceCard key={d.device_id} device={d} />)
          )}
        </>
      )}
      <h2>Últimos intentos</h2>
      <AccessTable rows={logs.data} />
    </>
  );
}

export function AccessTable({ rows }) {
  if (!rows) return null;
  if (rows.length === 0) return <p className="card muted">Aún no hay intentos de acceso.</p>;
  return (
    <div className="card table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Usuario</th>
            <th scope="col">Dispositivo</th>
            <th scope="col">Resultado</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="num">{formatDate(r.created_at)}</td>
              <td>{r.user_name ?? <span className="muted">Desconocido</span>}</td>
              <td>{r.device_id}</td>
              <td>
                <Badge tone={r.granted ? "ok" : "bad"}>{REASONS[r.reason] ?? r.reason}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
