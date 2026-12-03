import { ErrorBanner, usePolling } from "../shared";
import { AccessTable } from "./StatusView";

export default function LogsView() {
  const logs = usePolling("/access-logs?limit=200", 3000);
  return (
    <>
      <h1>Historial de accesos</h1>
      <p className="muted">Los 200 intentos más recientes, concedidos y denegados.</p>
      <ErrorBanner message={logs.error} />
      <AccessTable rows={logs.data} />
    </>
  );
}
