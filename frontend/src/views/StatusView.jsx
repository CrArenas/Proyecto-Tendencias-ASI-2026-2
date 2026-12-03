import { ArrowRight, LockSimple, LockSimpleOpen, Password, PlugsConnected, Siren } from "@phosphor-icons/react";
import { Chip, EmptyState, ErrorBanner, LiveIndicator, REASONS, Skeleton, relativeTime, useNow, usePolling } from "../shared";
import Timeline from "./Timeline";

const MAX_ATTEMPTS = 3; // MAX_FAILED_ATTEMPTS del backend (.env)

function Face({ side, title, children }) {
  return (
    <div className={`face face-${side}`}>
      <h2 className="face-title">{title}</h2>
      <dl className="face-list">{children}</dl>
    </div>
  );
}

function Row({ label, children }) {
  return (
    <div className="face-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function DoorPanel({ device, lastAttempt, pendingAlerts, now, onNavigate }) {
  const keypadLocked = device.keypad_locked_seconds != null;
  return (
    <section className="janus-panel" aria-label={`Puerta del laboratorio ${device.device_id}`}>
      <Face side="out" title="Afuera">
        <Row label="Teclado">
          {keypadLocked ? (
            <Chip tone="bad" icon={Password}>
              Bloqueado {device.keypad_locked_seconds} s
            </Chip>
          ) : (
            <Chip tone="ok" icon={Password}>
              Listo para un PIN
            </Chip>
          )}
        </Row>
        <Row label="PIN fallidos seguidos">
          <span className="attempts" aria-label={`${device.failed_attempts} de ${MAX_ATTEMPTS}`}>
            {Array.from({ length: MAX_ATTEMPTS }, (_, i) => (
              <span key={i} className={i < device.failed_attempts ? "on" : ""} />
            ))}
          </span>
        </Row>
        <Row label="Último intento">
          {lastAttempt ? (
            <span className="last-attempt">
              <strong>{lastAttempt.user_name ?? "PIN no registrado"}</strong>
              <span className={lastAttempt.granted ? "text-ok" : "text-bad"}>
                {REASONS[lastAttempt.reason]}, {relativeTime(lastAttempt.created_at, now)}
              </span>
            </span>
          ) : (
            <span className="muted">Nadie ha marcado todavía</span>
          )}
        </Row>
      </Face>

      <div className="door-col">
        <div className={`door ${device.door_open ? "is-open" : ""}`} aria-hidden="true">
          <div className="door-leaf">
            <span className="door-knob" />
          </div>
        </div>
        <p className="door-caption">
          {device.door_open ? `Abierta hace ${device.door_open_seconds} s` : "Cerrada"}
        </p>
        <span className="door-id mono">{device.device_id}</span>
      </div>

      <Face side="in" title="Adentro">
        <Row label="Cerradura">
          {device.locked ? (
            <Chip tone="neutral" icon={LockSimple}>
              Asegurada
            </Chip>
          ) : (
            <Chip tone="ok" icon={LockSimpleOpen}>
              Liberada
            </Chip>
          )}
        </Row>
        <Row label="Puerta">
          {device.door_open ? <Chip tone="warn">Abierta</Chip> : <Chip tone="neutral">Cerrada</Chip>}
        </Row>
        <Row label="Alertas sin atender">
          {pendingAlerts ? (
            <button className="link-btn text-bad" onClick={() => onNavigate("alerts")}>
              <Siren size={16} weight="fill" aria-hidden="true" />
              {pendingAlerts} {pendingAlerts === 1 ? "alerta" : "alertas"}
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </button>
          ) : (
            <span className="muted">Ninguna</span>
          )}
        </Row>
      </Face>
    </section>
  );
}

export default function StatusView({ onNavigate }) {
  const now = useNow();
  const status = usePolling("/status", 1500);
  const logs = usePolling("/access-logs?limit=6", 1500);
  const s = status.data;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>La puerta</h1>
          <p className="muted">Lo que pasa afuera, en el teclado, y adentro, en la cerradura.</p>
        </div>
        <LiveIndicator updatedAt={status.updatedAt} error={status.error} now={now} />
      </header>
      <ErrorBanner message={status.error} />

      {!s ? (
        <Skeleton height={260} count={1} />
      ) : s.devices.length === 0 ? (
        <EmptyState icon={PlugsConnected} title="Ningún dispositivo ha reportado todavía">
          Arranca el dispositivo del laboratorio y su estado aparecerá aquí.
        </EmptyState>
      ) : (
        s.devices.map((d) => (
          <DoorPanel
            key={d.device_id}
            device={d}
            lastAttempt={logs.data?.find((l) => l.device_id === d.device_id)}
            pendingAlerts={s.pending_alerts}
            now={now}
            onNavigate={onNavigate}
          />
        ))
      )}

      {s && (
        <section className="tally" aria-label="Resumen de hoy">
          <div>
            <span className="tally-num mono">{s.granted_today}</span>
            <span className="tally-label">entradas hoy</span>
          </div>
          <div>
            <span className="tally-num mono">{s.denied_today}</span>
            <span className="tally-label">intentos denegados</span>
          </div>
          <div className={s.pending_alerts ? "tally-alert" : ""}>
            <span className="tally-num mono">{s.pending_alerts}</span>
            <span className="tally-label">alertas por atender</span>
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Movimiento reciente</h2>
          <button className="link-btn" onClick={() => onNavigate("logs")}>
            Ver el historial completo
            <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </button>
        </div>
        {!logs.data ? (
          <Skeleton height={56} />
        ) : logs.data.length === 0 ? (
          <EmptyState icon={Password} title="Sin movimiento todavía">
            Cuando alguien marque un PIN en el teclado, aparecerá aquí.
          </EmptyState>
        ) : (
          <Timeline rows={logs.data} now={now} />
        )}
      </section>
    </>
  );
}
