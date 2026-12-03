import { useMemo, useState } from "react";
import { ClockCounterClockwise, MagnifyingGlass } from "@phosphor-icons/react";
import { EmptyState, ErrorBanner, Segmented, Skeleton, dayLabel, useNow, usePolling } from "../shared";
import Timeline from "./Timeline";

const FILTERS = [
  { value: "all", label: "Todos" },
  { value: "granted", label: "Entradas" },
  { value: "denied", label: "Denegados" },
];

export default function LogsView() {
  const now = useNow(5000);
  const logs = usePolling("/access-logs?limit=300", 3000);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = (logs.data ?? []).filter(
      (r) =>
        (filter === "all" || (filter === "granted") === r.granted) &&
        (!q || (r.user_name ?? "pin no registrado").toLowerCase().includes(q)),
    );
    const byDay = new Map();
    for (const r of rows) {
      const label = dayLabel(r.created_at, now);
      if (!byDay.has(label)) byDay.set(label, []);
      byDay.get(label).push(r);
    }
    return [...byDay.entries()];
  }, [logs.data, filter, query, now]);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Historial</h1>
          <p className="muted">Cada intento en el teclado, con quién fue y qué decidió el sistema.</p>
        </div>
      </header>
      <div className="toolbar">
        <Segmented options={FILTERS} value={filter} onChange={setFilter} label="Filtrar por resultado" />
        <label className="search">
          <MagnifyingGlass size={18} aria-hidden="true" />
          <span className="sr-only">Buscar por nombre</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nombre" />
        </label>
      </div>
      <ErrorBanner message={logs.error} />
      {!logs.data ? (
        <Skeleton height={56} count={5} />
      ) : groups.length === 0 ? (
        <EmptyState icon={ClockCounterClockwise} title="Nada que mostrar">
          {logs.data.length === 0 ? "Todavía nadie ha marcado un PIN." : "Ningún intento coincide con el filtro."}
        </EmptyState>
      ) : (
        groups.map(([label, rows]) => (
          <section key={label} className="day-group">
            <h2 className="day-label">
              {label}
              <span className="muted"> {rows.length}</span>
            </h2>
            <Timeline rows={rows} now={now} />
          </section>
        ))
      )}
    </>
  );
}
