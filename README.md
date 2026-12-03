# Janus: control de acceso IoT para laboratorios

> Jano (*Janus*) es el dios romano de las puertas: tiene una cara que mira hacia afuera y otra hacia adentro. Este sistema también: el dispositivo en la puerta y el dashboard del administrador.

Proyecto final de **Tendencias en Administración de Sistemas Informáticos** (UNAL Manizales, 2026-2).

Integrantes: Gabriel Eduardo Franco Obando, María Angélica Castaño Álvarez y Cristian Andrés Arenas Vargas.

## Problema

Los laboratorios de la universidad se abren con llave física. No queda registro de quién entró ni a qué hora, una llave prestada da acceso a cualquier hora y nadie se entera si la puerta se fuerza o se deja abierta. Janus reemplaza la llave por un teclado con PIN conectado por MQTT a un backend. El backend decide quién entra según su rol y su horario, guarda cada intento y genera alertas de seguridad.

## Arquitectura

```
┌───────────────────────────┐   MQTT    ┌────────────┐   MQTT   ┌──────────────────────────┐   SQL   ┌────────────┐
│ Dispositivo (ESP32 sim.)  │ ────────► │ Mosquitto  │ ───────► │ Backend (FastAPI)        │ ──────► │ PostgreSQL │
│ teclado · LCD · relé ·    │ ◄──────── │  (broker)  │ ◄─────── │ reglas de acceso, alertas│         └────────────┘
│ sensor de puerta          │           └────────────┘          │ API REST + JWT           │
└───────────────────────────┘                                   └────────────▲─────────────┘
      ▲ panel web :8081                                                      │ REST /api
      │                                                     ┌────────────────┴─────────────┐
   operador / demo                                          │ Frontend (React + Nginx) :8080│ ◄── administrador
                                                            └──────────────────────────────┘
                          Todos los servicios corren en contenedores con Docker Compose
```

| Servicio | Tecnología | Responsabilidad |
|---|---|---|
| `mosquitto` | Eclipse Mosquitto 2 | Broker MQTT entre el dispositivo y el backend |
| `device-sim` | Python, paho-mqtt, FastAPI | Firmware simulado del ESP32 (`device-sim/app/firmware.py`) y un panel web para pulsar el teclado y abrir la puerta |
| `backend` | Python, FastAPI, SQLAlchemy, paho-mqtt | Reglas de acceso (`backend/app/access.py`), puente MQTT, API REST con login JWT |
| `db` | PostgreSQL 16 | Usuarios, horarios, historial de accesos, eventos de puerta y alertas |
| `frontend` | React 18, Vite, Nginx | Dashboard del administrador; Nginx reenvía `/api` al backend |

### Tópicos MQTT

`DEVICE` es el identificador del laboratorio (`lab1`).

| Tópico | Sentido | Contenido |
|---|---|---|
| `janus/DEVICE/access/request` | dispositivo → backend | `{"pin": "1234"}` |
| `janus/DEVICE/access/response` | backend → dispositivo | `{"granted": true, "reason": "concedido", "message": "...", "name": "..."}` |
| `janus/DEVICE/lock/cmd` | backend → dispositivo | `{"action": "unlock", "seconds": 5}` |
| `janus/DEVICE/keypad/cmd` | backend → dispositivo | `{"action": "lock", "seconds": 60}` |
| `janus/DEVICE/lock/state` | dispositivo → backend (retenido) | `{"locked": false}` |
| `janus/DEVICE/door/state` | dispositivo → backend (retenido) | `{"open": true}` |

### Flujo de un acceso

1. El usuario digita su PIN y pulsa `#`. El dispositivo publica `access/request`.
2. El backend calcula el HMAC-SHA256 del PIN y busca al usuario. Luego revisa en orden: bloqueo del teclado, PIN, usuario activo y horario. Los administradores tienen acceso 24/7.
3. El backend guarda el intento en `access_logs` y responde con `access/response`. Si el acceso se concede, también envía `lock/cmd` para abrir la cerradura durante `UNLOCK_SECONDS`.
4. El dispositivo activa el relé y publica `lock/state`. Cuando la puerta se abre y se cierra, publica `door/state`.
5. El backend vigila los eventos y crea alertas en tres casos:
   - **Puerta forzada:** la puerta se abre con la cerradura cerrada.
   - **Puerta abierta:** sigue abierta más de `DOOR_OPEN_MAX_SECONDS`.
   - **Teclado bloqueado:** llegan `MAX_FAILED_ATTEMPTS` PIN incorrectos seguidos. El backend envía `keypad/cmd` y el teclado queda bloqueado `LOCKOUT_SECONDS`.

### Seguridad

- Los PIN nunca se guardan en claro. Se guarda el HMAC-SHA256 con un *pepper* secreto que no está en la base de datos. Así se puede buscar al usuario por su PIN, y una copia filtrada de la base de datos no sirve para descifrarlos.
- La API de administración exige un token JWT. Solo `/api/health` y `/api/login` son públicos.
- El bloqueo por intentos se aplica en el dispositivo y también en el backend: aunque el dispositivo siga enviando intentos, el backend los rechaza.

### Del simulador a la placa real

Cada componente de `firmware.py` corresponde a una pieza física:

| Componente | Pieza física |
|---|---|
| `Keypad` | Teclado matricial 4x3 |
| `Lcd` | LCD 16x2 por I2C |
| `LockRelay` | Relé y cerradura electromagnética |
| `DoorSensor` | Sensor magnético (*reed switch*) |

El firmware sigue la estructura `setup()`/`loop()` de Arduino y usa los mismos tópicos MQTT que usaría la placa. Pasar a un ESP32 real consiste en portar `firmware.py` a C++ con `PubSubClient` y cambiar el panel web por los GPIO. El backend no cambia.

## Ejecución

Requisitos: Docker Desktop.

```bash
cp .env.example .env      # en Windows: copy .env.example .env
docker compose up -d --build
```

| URL | Qué es |
|---|---|
| http://localhost:8080 | Dashboard del administrador (usuario `admin`, contraseña `admin123`, definidos en `.env`) |
| http://localhost:8081 | Panel del dispositivo simulado: teclado y puerta |
| http://localhost:8000/docs | Documentación interactiva de la API (Swagger) |

Para ver los mensajes MQTT en vivo:

```bash
docker compose exec mosquitto mosquitto_sub -t 'janus/#' -v
```

### Usuarios de demostración

Se crean solos si la base de datos está vacía.

| Usuario | Rol | PIN | Horario |
|---|---|---|---|
| Cristian Andrés Arenas Vargas | Administrador | 1111 | 24/7 |
| María Angélica Castaño Álvarez | Monitor | 2222 | Lunes a viernes, 07:00–18:00 |
| Gabriel Eduardo Franco Obando | Estudiante | 3333 | Sábados, 08:00–12:00 |

### Guion de demostración

1. Digitar `1111#`: se concede el acceso, la cerradura se abre 5 s y en el dashboard aparece el acceso.
2. Digitar `3333#` un día distinto de sábado: se deniega por estar fuera de horario.
3. Digitar tres veces un PIN inexistente: el teclado se bloquea 60 s y aparece la alerta.
4. Con la cerradura cerrada, pulsar «Abrir puerta»: aparece la alerta de puerta forzada.
5. Dejar la puerta abierta más de 30 s: aparece la alerta de puerta abierta.
6. Crear un usuario con su horario en el dashboard y probar su PIN.

Para reiniciar con la base de datos vacía: `docker compose down -v`.
