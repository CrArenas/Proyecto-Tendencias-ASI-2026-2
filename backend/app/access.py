"""Reglas de negocio del control de acceso.

Recibe los eventos que llegan por MQTT desde el dispositivo del laboratorio,
decide, guarda el resultado en PostgreSQL y responde con comandos MQTT.
"""

import logging
import threading
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import select

from app import config
from app.db import SessionLocal
from app.models import AccessLog, Alert, DoorEvent, Role, User
from app.security import hash_pin

log = logging.getLogger(__name__)

Publish = Callable[[str, str, dict], None]  # (device_id, subtopic, payload)

MESSAGES = {
    "concedido": "Acceso concedido",
    "pin_invalido": "PIN incorrecto",
    "usuario_inactivo": "Usuario inactivo",
    "fuera_de_horario": "Fuera de horario",
    "teclado_bloqueado": "Teclado bloqueado",
}


@dataclass
class DeviceState:
    """Lo que el backend sabe de un dispositivo, alimentado por sus mensajes MQTT."""

    locked: bool = True
    door_open: bool = False
    door_opened_at: datetime | None = None
    door_alerted: bool = False
    failed_attempts: int = 0
    keypad_locked_until: datetime | None = None


def now() -> datetime:
    return datetime.now(config.TIMEZONE)


def within_schedule(user: User, moment: datetime) -> bool:
    if user.role == Role.ADMIN:
        return True
    current = moment.time()
    return any(
        s.weekday == moment.weekday() and s.start_time <= current <= s.end_time for s in user.schedules
    )


class AccessController:
    def __init__(self, publish: Publish):
        self._publish = publish
        self._devices: dict[str, DeviceState] = {}
        self._lock = threading.Lock()  # los callbacks MQTT y el vigilante de puerta corren en hilos distintos

    def _device(self, device_id: str) -> DeviceState:
        return self._devices.setdefault(device_id, DeviceState())

    def snapshot(self) -> dict[str, DeviceState]:
        with self._lock:
            return {k: DeviceState(**vars(v)) for k, v in self._devices.items()}

    # --- Eventos que llegan del dispositivo -------------------------------------------------

    def handle_access_request(self, device_id: str, pin: str) -> None:
        with self._lock, SessionLocal() as session:
            state = self._device(device_id)
            moment = now()
            user = session.scalars(select(User).where(User.pin_hash == hash_pin(pin))).first()

            if state.keypad_locked_until and moment < state.keypad_locked_until:
                reason = "teclado_bloqueado"
            elif user is None:
                reason = "pin_invalido"
            elif not user.active:
                reason = "usuario_inactivo"
            elif not within_schedule(user, moment):
                reason = "fuera_de_horario"
            else:
                reason = "concedido"

            granted = reason == "concedido"
            session.add(
                AccessLog(
                    device_id=device_id,
                    user_id=user.id if user else None,
                    user_name=user.name if user else None,
                    granted=granted,
                    reason=reason,
                    created_at=moment,
                )
            )

            if granted:
                state.failed_attempts = 0
                self._publish(device_id, "lock/cmd", {"action": "unlock", "seconds": config.UNLOCK_SECONDS})
            elif reason == "pin_invalido":
                state.failed_attempts += 1
                if state.failed_attempts >= config.MAX_FAILED_ATTEMPTS:
                    self._lock_keypad(session, device_id, state, moment)

            session.commit()
            first_name = user.name.split()[0] if user and granted else None
            self._publish(
                device_id,
                "access/response",
                {"granted": granted, "reason": reason, "message": MESSAGES[reason], "name": first_name},
            )
            log.info("Acceso %s en %s: %s", "concedido" if granted else "denegado", device_id, reason)

    def handle_lock_state(self, device_id: str, locked: bool) -> None:
        with self._lock:
            self._device(device_id).locked = locked

    def handle_door_state(self, device_id: str, is_open: bool) -> None:
        with self._lock, SessionLocal() as session:
            state = self._device(device_id)
            if state.door_open == is_open:
                return  # mensaje repetido (p. ej. el retenido al reconectar)
            moment = now()
            state.door_open = is_open
            session.add(DoorEvent(device_id=device_id, open=is_open, created_at=moment))

            if is_open:
                state.door_opened_at = moment
                state.door_alerted = False
                if state.locked:
                    self._alert(session, device_id, "puerta_forzada", "Puerta abierta sin acceso válido", moment)
            else:
                state.door_opened_at = None
            session.commit()

    # --- Vigilancia periódica ---------------------------------------------------------------

    def check_door_timeouts(self) -> None:
        with self._lock, SessionLocal() as session:
            moment = now()
            limit = timedelta(seconds=config.DOOR_OPEN_MAX_SECONDS)
            for device_id, state in self._devices.items():
                if state.door_open and not state.door_alerted and moment - state.door_opened_at > limit:
                    state.door_alerted = True
                    self._alert(
                        session,
                        device_id,
                        "puerta_abierta",
                        f"Puerta abierta más de {config.DOOR_OPEN_MAX_SECONDS} s",
                        moment,
                    )
            session.commit()

    # --- Auxiliares --------------------------------------------------------------------------

    def _lock_keypad(self, session, device_id: str, state: DeviceState, moment: datetime) -> None:
        state.failed_attempts = 0
        state.keypad_locked_until = moment + timedelta(seconds=config.LOCKOUT_SECONDS)
        self._publish(device_id, "keypad/cmd", {"action": "lock", "seconds": config.LOCKOUT_SECONDS})
        self._alert(
            session,
            device_id,
            "teclado_bloqueado",
            f"{config.MAX_FAILED_ATTEMPTS} PIN incorrectos seguidos: teclado bloqueado {config.LOCKOUT_SECONDS} s",
            moment,
        )

    def _alert(self, session, device_id: str, kind: str, message: str, moment: datetime) -> None:
        session.add(Alert(device_id=device_id, kind=kind, message=message, created_at=moment))
        log.warning("Alerta %s en %s: %s", kind, device_id, message)
