import { useMemo, useState } from "react";
import { MagnifyingGlass, PencilSimple, Plus, Trash, UsersThree } from "@phosphor-icons/react";
import { api } from "../api";
import { Chip, EmptyState, ErrorBanner, ROLES, Skeleton, WEEKDAY_INITIALS, WEEKDAYS, hhmm, initials, usePolling } from "../shared";
import UserForm from "./UserForm";

/** Semana de L a D: cada día marcado tiene al menos una franja permitida. */
function WeekStrip({ user }) {
  const always = user.role === "admin";
  const days = new Set(user.schedules.map((s) => s.weekday));
  return (
    <div className="week" aria-label={always ? "Acceso todos los días" : "Días con acceso"}>
      {WEEKDAY_INITIALS.map((d, i) => (
        <span key={i} className={always || days.has(i) ? "on" : ""} title={WEEKDAYS[i]}>
          {d}
        </span>
      ))}
    </div>
  );
}

function hoursSummary(user) {
  if (user.role === "admin") return "Las 24 horas, todos los días";
  if (user.schedules.length === 0) return "Sin franjas: no puede entrar";
  const ranges = [...new Set(user.schedules.map((s) => `${hhmm(s.start_time)} a ${hhmm(s.end_time)}`))];
  return ranges.join(", ");
}

function Credential({ user, onEdit, onDeleted }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(null);

  async function remove() {
    try {
      await api(`/users/${user.id}`, { method: "DELETE" });
      onDeleted();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <article className={`credential ${user.active ? "" : "is-inactive"}`}>
      <div className="cred-top">
        <span className="avatar" aria-hidden="true">
          {initials(user.name)}
        </span>
        <div className="cred-id">
          <h3>{user.name}</h3>
          <p className="mono muted">{user.document}</p>
        </div>
      </div>
      <div className="cred-chips">
        <Chip tone={user.role === "admin" ? "accent" : "neutral"}>{ROLES[user.role]}</Chip>
        {!user.active && <Chip tone="bad">Inactivo</Chip>}
      </div>
      <WeekStrip user={user} />
      <p className="cred-hours">{hoursSummary(user)}</p>
      <ErrorBanner message={error} />
      <div className="cred-actions">
        {confirming ? (
          <>
            <span className="muted">¿Eliminar? El historial se conserva.</span>
            <button className="btn btn-small btn-danger" onClick={remove}>
              Eliminar
            </button>
            <button className="btn btn-small btn-ghost" onClick={() => setConfirming(false)}>
              Cancelar
            </button>
          </>
        ) : (
          <>
            <button className="btn btn-small" onClick={() => onEdit(user)}>
              <PencilSimple size={16} aria-hidden="true" />
              Editar
            </button>
            <button className="icon-btn" onClick={() => setConfirming(true)} aria-label={`Eliminar a ${user.name}`}>
              <Trash size={18} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </article>
  );
}

export default function UsersView() {
  const users = usePolling("/users", 15000);
  const [editing, setEditing] = useState(null); // null = cerrado, {} = nuevo, usuario = editar
  const [query, setQuery] = useState("");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (users.data ?? []).filter((u) => !q || u.name.toLowerCase().includes(q) || u.document.includes(q));
  }, [users.data, query]);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Personas</h1>
          <p className="muted">Quién tiene PIN, con qué rol y en qué horario puede entrar.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing({})}>
          <Plus size={18} weight="bold" aria-hidden="true" />
          Nueva persona
        </button>
      </header>
      <div className="toolbar">
        <label className="search">
          <MagnifyingGlass size={18} aria-hidden="true" />
          <span className="sr-only">Buscar por nombre o documento</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nombre o documento" />
        </label>
      </div>
      <ErrorBanner message={users.error} />
      {!users.data ? (
        <Skeleton height={220} count={3} />
      ) : shown.length === 0 ? (
        <EmptyState icon={UsersThree} title={users.data.length ? "Nadie coincide con la búsqueda" : "Todavía no hay personas"}>
          {users.data.length ? null : "Crea la primera con el botón Nueva persona."}
        </EmptyState>
      ) : (
        <div className="credentials">
          {shown.map((u) => (
            <Credential key={u.id} user={u} onEdit={setEditing} onDeleted={users.reload} />
          ))}
        </div>
      )}
      {editing && (
        <UserForm
          user={editing.id ? editing : null}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            users.reload();
          }}
        />
      )}
    </>
  );
}
