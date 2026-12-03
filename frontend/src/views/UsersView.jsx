import { useState } from "react";
import { api } from "../api";
import { Badge, ErrorBanner, ROLES, WEEKDAYS, usePolling } from "../shared";
import UserForm from "./UserForm";

const hhmm = (t) => t.slice(0, 5);

function scheduleSummary(user) {
  if (user.role === "admin") return "24/7";
  if (user.schedules.length === 0) return <span className="muted">Sin horario</span>;
  return user.schedules.map((s) => `${WEEKDAYS[s.weekday].slice(0, 3)} ${hhmm(s.start_time)}–${hhmm(s.end_time)}`).join(", ");
}

export default function UsersView() {
  const users = usePolling("/users", 10000);
  const [editing, setEditing] = useState(null); // null = cerrado, {} = nuevo, user = editar
  const [error, setError] = useState(null);

  async function remove(user) {
    if (!confirm(`¿Eliminar a ${user.name}? Su historial de accesos se conserva.`)) return;
    try {
      await api(`/users/${user.id}`, { method: "DELETE" });
      users.reload();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Usuarios</h1>
        {!editing && (
          <button className="btn btn-primary" onClick={() => setEditing({})}>
            Nuevo usuario
          </button>
        )}
      </div>
      <ErrorBanner message={users.error ?? error} />
      {editing && (
        <UserForm
          user={editing.id ? editing : null}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            users.reload();
          }}
        />
      )}
      {users.data && (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Documento</th>
                <th scope="col">Rol</th>
                <th scope="col">Horario permitido</th>
                <th scope="col">Estado</th>
                <th scope="col">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.data.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td className="num">{u.document}</td>
                  <td>{ROLES[u.role]}</td>
                  <td className="schedule-cell">{scheduleSummary(u)}</td>
                  <td>{u.active ? <Badge tone="ok">Activo</Badge> : <Badge tone="neutral">Inactivo</Badge>}</td>
                  <td className="row-actions">
                    <button className="btn btn-small" onClick={() => setEditing(u)}>
                      Editar
                    </button>
                    <button className="btn btn-small btn-danger" onClick={() => remove(u)}>
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
