import { useState } from "react";
import { api } from "../api";
import { ErrorBanner, ROLES, WEEKDAYS } from "../shared";

const hhmm = (t) => t.slice(0, 5);
const emptySlot = () => ({ weekday: 0, start_time: "08:00", end_time: "12:00" });

export default function UserForm({ user, onCancel, onSaved }) {
  const isNew = !user;
  const [form, setForm] = useState(() => ({
    name: user?.name ?? "",
    document: user?.document ?? "",
    role: user?.role ?? "estudiante",
    active: user?.active ?? true,
    pin: "",
    schedules: (user?.schedules ?? []).map((s) => ({
      weekday: s.weekday,
      start_time: hhmm(s.start_time),
      end_time: hhmm(s.end_time),
    })),
  }));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (field) => (e) =>
    setForm({ ...form, [field]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const setSlot = (i, field, value) =>
    setForm({ ...form, schedules: form.schedules.map((s, j) => (j === i ? { ...s, [field]: value } : s)) });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      ...form,
      pin: form.pin || null,
      schedules: form.role === "admin" ? [] : form.schedules.map((s) => ({ ...s, weekday: Number(s.weekday) })),
    };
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
    <form className="card user-form" onSubmit={submit}>
      <h2>{isNew ? "Nuevo usuario" : `Editar a ${user.name}`}</h2>
      <div className="form-grid">
        <label>
          Nombre completo
          <input value={form.name} onChange={set("name")} required minLength={3} />
        </label>
        <label>
          Documento
          <input value={form.document} onChange={set("document")} required minLength={5} inputMode="numeric" />
        </label>
        <label>
          Rol
          <select value={form.role} onChange={set("role")}>
            {Object.entries(ROLES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          PIN {isNew ? "(4 a 8 dígitos)" : "nuevo (vacío = conservar el actual)"}
          <input
            type="password"
            value={form.pin}
            onChange={set("pin")}
            required={isNew}
            pattern="\d{4,8}"
            inputMode="numeric"
            autoComplete="new-password"
            title="Entre 4 y 8 dígitos"
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={form.active} onChange={set("active")} />
          Usuario activo
        </label>
      </div>

      <fieldset className="schedules">
        <legend>Horario permitido</legend>
        {form.role === "admin" ? (
          <p className="muted">Los administradores tienen acceso las 24 horas.</p>
        ) : (
          <>
            {form.schedules.length === 0 && <p className="muted">Sin franjas: este usuario no podrá entrar.</p>}
            {form.schedules.map((s, i) => (
              <div className="slot" key={i}>
                <label>
                  Día
                  <select value={s.weekday} onChange={(e) => setSlot(i, "weekday", e.target.value)}>
                    {WEEKDAYS.map((d, n) => (
                      <option key={d} value={n}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Desde
                  <input type="time" value={s.start_time} onChange={(e) => setSlot(i, "start_time", e.target.value)} required />
                </label>
                <label>
                  Hasta
                  <input type="time" value={s.end_time} onChange={(e) => setSlot(i, "end_time", e.target.value)} required />
                </label>
                <button
                  type="button"
                  className="btn btn-small btn-danger"
                  onClick={() => setForm({ ...form, schedules: form.schedules.filter((_, j) => j !== i) })}
                >
                  Quitar
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-small"
              onClick={() => setForm({ ...form, schedules: [...form.schedules, emptySlot()] })}
            >
              Agregar franja
            </button>
          </>
        )}
      </fieldset>

      <ErrorBanner message={error} />
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancelar
        </button>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}
