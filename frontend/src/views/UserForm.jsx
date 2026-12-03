import { useEffect, useRef, useState } from "react";
import { Plus, Trash, X } from "@phosphor-icons/react";
import { api } from "../api";
import { ErrorBanner, ROLES, WEEKDAY_INITIALS, WEEKDAYS, hhmm } from "../shared";

/** El backend guarda una franja por día; el formulario agrupa los días que comparten horas. */
function toGroups(schedules) {
  const groups = new Map();
  for (const s of schedules) {
    const key = `${hhmm(s.start_time)}-${hhmm(s.end_time)}`;
    if (!groups.has(key)) groups.set(key, { days: [], start: hhmm(s.start_time), end: hhmm(s.end_time) });
    groups.get(key).days.push(s.weekday);
  }
  return [...groups.values()];
}

const toSchedules = (groups) =>
  groups.flatMap((g) => g.days.map((weekday) => ({ weekday, start_time: g.start, end_time: g.end })));

const newGroup = () => ({ days: [0, 1, 2, 3, 4], start: "08:00", end: "12:00" });

export default function UserForm({ user, onClose, onSaved }) {
  const isNew = !user;
  const [form, setForm] = useState(() => ({
    name: user?.name ?? "",
    document: user?.document ?? "",
    role: user?.role ?? "estudiante",
    active: user?.active ?? true,
    pin: "",
  }));
  const [groups, setGroups] = useState(() => (user ? toGroups(user.schedules) : [newGroup()]));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const firstField = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Solo al abrir: enfocar el primer campo y cerrar con Escape.
  useEffect(() => {
    firstField.current?.focus();
    const onKey = (e) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const set = (field) => (e) =>
    setForm({ ...form, [field]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const updateGroup = (i, patch) => setGroups(groups.map((g, j) => (j === i ? { ...g, ...patch } : g)));

  const toggleDay = (i, day) => {
    const days = groups[i].days;
    updateGroup(i, { days: days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort() });
  };

  async function submit(e) {
    e.preventDefault();
    if (form.role !== "admin" && groups.some((g) => g.days.length === 0)) {
      setError("Cada franja necesita al menos un día.");
      return;
    }
    setBusy(true);
    setError(null);
    const body = { ...form, pin: form.pin || null, schedules: form.role === "admin" ? [] : toSchedules(groups) };
    try {
      await api(isNew ? "/users" : `/users/${user.id}`, { method: isNew ? "POST" : "PUT", body });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="drawer-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="drawer" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <header className="drawer-head">
          <h2 id="drawer-title">{isNew ? "Nueva persona" : "Editar persona"}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="drawer-body">
          <div className="field">
            <label htmlFor="f-name">Nombre completo</label>
            <input id="f-name" ref={firstField} value={form.name} onChange={set("name")} required minLength={3} />
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="f-doc">Documento</label>
              <input id="f-doc" value={form.document} onChange={set("document")} required minLength={5} inputMode="numeric" />
            </div>
            <div className="field">
              <label htmlFor="f-role">Rol</label>
              <select id="f-role" value={form.role} onChange={set("role")}>
                {Object.entries(ROLES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="f-pin">{isNew ? "PIN" : "PIN nuevo"}</label>
            <input
              id="f-pin"
              type="password"
              value={form.pin}
              onChange={set("pin")}
              required={isNew}
              pattern="\d{4,8}"
              inputMode="numeric"
              autoComplete="new-password"
              aria-describedby="f-pin-help"
            />
            <p id="f-pin-help" className="help">
              {isNew ? "Entre 4 y 8 dígitos. Nadie más puede tener el mismo." : "Déjalo vacío para conservar el PIN actual."}
            </p>
          </div>
          <label className="switch">
            <input type="checkbox" checked={form.active} onChange={set("active")} />
            <span className="switch-track" aria-hidden="true" />
            Puede entrar (persona activa)
          </label>

          <fieldset className="hours">
            <legend>Horario de acceso</legend>
            {form.role === "admin" ? (
              <p className="help">Los administradores entran a cualquier hora.</p>
            ) : (
              <>
                {groups.length === 0 && <p className="help">Sin franjas, esta persona no podrá entrar.</p>}
                {groups.map((g, i) => (
                  <div className="slot" key={i}>
                    <div className="day-picker" role="group" aria-label={`Días de la franja ${i + 1}`}>
                      {WEEKDAY_INITIALS.map((d, day) => (
                        <button
                          type="button"
                          key={day}
                          className={g.days.includes(day) ? "on" : ""}
                          aria-pressed={g.days.includes(day)}
                          aria-label={WEEKDAYS[day]}
                          onClick={() => toggleDay(i, day)}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                    <div className="slot-times">
                      <label>
                        <span className="sr-only">Desde</span>
                        <input type="time" value={g.start} onChange={(e) => updateGroup(i, { start: e.target.value })} required />
                      </label>
                      <span className="muted">a</span>
                      <label>
                        <span className="sr-only">Hasta</span>
                        <input type="time" value={g.end} onChange={(e) => updateGroup(i, { end: e.target.value })} required />
                      </label>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Quitar franja ${i + 1}`}
                        onClick={() => setGroups(groups.filter((_, j) => j !== i))}
                      >
                        <Trash size={18} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
                <button type="button" className="btn btn-small" onClick={() => setGroups([...groups, newGroup()])}>
                  <Plus size={16} weight="bold" aria-hidden="true" />
                  Agregar franja
                </button>
              </>
            )}
          </fieldset>
          <ErrorBanner message={error} />
        </div>

        <footer className="drawer-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Guardando..." : "Guardar"}
          </button>
        </footer>
      </form>
    </div>
  );
}
