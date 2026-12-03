import { CheckCircle, XCircle } from "@phosphor-icons/react";
import { REASONS, formatTime, relativeTime } from "../shared";

/** Intentos de acceso como línea de tiempo: hora, resultado, persona y motivo. */
export default function Timeline({ rows, now }) {
  return (
    <ol className="timeline">
      {rows.map((r) => {
        const Icon = r.granted ? CheckCircle : XCircle;
        return (
          <li key={r.id} className={`tl-item ${r.granted ? "tl-ok" : "tl-bad"}`}>
            <time className="tl-time mono" dateTime={r.created_at} title={relativeTime(r.created_at, now)}>
              {formatTime(r.created_at)}
            </time>
            <span className="tl-icon">
              <Icon size={20} weight="fill" aria-hidden="true" />
            </span>
            <div className="tl-body">
              <p className="tl-who">{r.user_name ?? "PIN no registrado"}</p>
              <p className="tl-what">
                {r.granted ? "Entró al laboratorio" : `Denegado: ${REASONS[r.reason]?.toLowerCase() ?? r.reason}`}
                <span className="tl-device"> en {r.device_id}</span>
              </p>
            </div>
            <span className="tl-ago">{relativeTime(r.created_at, now)}</span>
          </li>
        );
      })}
    </ol>
  );
}
