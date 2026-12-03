// Cliente de la API REST del backend (Nginx reenvía /api al contenedor backend).

const TOKEN_KEY = "accesolab-token";

export const auth = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

function errorText(detail, status) {
  if (Array.isArray(detail)) return detail.map((d) => d.msg.replace(/^Value error, /, "")).join(". ");
  return detail || `Error ${status}`;
}

export async function api(path, { method = "GET", body } = {}) {
  const token = auth.get();
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && path !== "/login") {
    auth.clear();
    window.dispatchEvent(new Event("accesolab:logout"));
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(errorText(data.detail, res.status));
  }
  return res.status === 204 ? null : res.json();
}
