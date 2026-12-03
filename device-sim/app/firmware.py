"""Firmware simulado del dispositivo de acceso (equivalente a un ESP32).

Cada clase de componente corresponde a una pieza física del montaje real:
  Keypad      -> teclado matricial 4x3 (pines GPIO en filas/columnas)
  Lcd         -> pantalla LCD 16x2 por I2C
  LockRelay   -> módulo relé que acciona la cerradura electromagnética
  DoorSensor  -> sensor magnético (reed switch) en el marco de la puerta
La clase Firmware reproduce la estructura setup()/loop() de Arduino y habla con el
backend por MQTT exactamente con los mismos tópicos que usaría la placa.
"""

import json
import logging
import threading
import time
from dataclasses import dataclass, field

import paho.mqtt.client as mqtt

log = logging.getLogger(__name__)

PREFIX = "accesolab"
RESPONSE_TIMEOUT = 5.0  # s esperando la respuesta del backend
MESSAGE_SECONDS = 3.0  # s que dura un mensaje temporal en la LCD
PIN_MIN, PIN_MAX = 4, 8


@dataclass
class Keypad:
    buffer: str = ""
    locked_until: float | None = None


@dataclass
class Lcd:
    lines: tuple[str, str] = ("", "")
    message_until: float | None = None


@dataclass
class LockRelay:
    locked: bool = True
    unlock_until: float | None = None


@dataclass
class DoorSensor:
    open: bool = False


@dataclass
class Firmware:
    device_id: str
    host: str
    port: int = 1883
    keypad: Keypad = field(default_factory=Keypad)
    lcd: Lcd = field(default_factory=Lcd)
    relay: LockRelay = field(default_factory=LockRelay)
    door: DoorSensor = field(default_factory=DoorSensor)
    connected: bool = False
    waiting_since: float | None = None

    def __post_init__(self):
        self._lock = threading.Lock()
        self._client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"accesolab-{self.device_id}")
        self._client.on_connect = self._on_connect
        self._client.on_disconnect = self._on_disconnect
        self._client.on_message = self._on_message

    # --- setup() / loop() ---------------------------------------------------------------------

    def setup(self) -> None:
        self._client.connect_async(self.host, self.port)
        self._client.loop_start()
        threading.Thread(target=self._run_loop, daemon=True).start()

    def _run_loop(self) -> None:
        while True:
            self.loop()
            time.sleep(0.1)

    def loop(self) -> None:
        with self._lock:
            t = time.monotonic()
            # La cerradura vuelve a cerrar al terminar la ventana, pero solo con la puerta cerrada.
            if not self.relay.locked and self.relay.unlock_until and t >= self.relay.unlock_until and not self.door.open:
                self._set_locked(True)
            if self.keypad.locked_until and t >= self.keypad.locked_until:
                self.keypad.locked_until = None
            if self.waiting_since and t - self.waiting_since > RESPONSE_TIMEOUT:
                self.waiting_since = None
                self._message("Sin respuesta", "Intente de nuevo")
            if self.lcd.message_until and t >= self.lcd.message_until:
                self.lcd.message_until = None

    # --- Entradas físicas (las dispara el panel web) -------------------------------------------

    def press(self, key: str) -> None:
        with self._lock:
            if self.waiting_since or self.keypad.locked_until:
                return
            if key == "*":
                self.keypad.buffer = ""
            elif key == "#":
                if len(self.keypad.buffer) >= PIN_MIN:
                    self._publish("access/request", {"pin": self.keypad.buffer})
                    self.keypad.buffer = ""
                    self.waiting_since = time.monotonic()
                    self._message("Validando...", "")
            elif key.isdigit() and len(self.keypad.buffer) < PIN_MAX:
                self.keypad.buffer += key
                self.lcd.message_until = None

    def set_door(self, is_open: bool) -> None:
        with self._lock:
            if self.door.open == is_open:
                return
            self.door.open = is_open
            self._publish("door/state", {"open": is_open}, retain=True)

    def state(self) -> dict:
        with self._lock:
            t = time.monotonic()
            return {
                "device_id": self.device_id,
                "lcd": self._lcd_lines(t),
                "locked": self.relay.locked,
                "door_open": self.door.open,
                "connected": self.connected,
            }

    # --- MQTT ------------------------------------------------------------------------------------

    def _on_connect(self, client, userdata, flags, reason_code, properties) -> None:
        with self._lock:
            self.connected = True
            for sub in ("access/response", "lock/cmd", "keypad/cmd"):
                client.subscribe(f"{PREFIX}/{self.device_id}/{sub}", qos=1)
            # Estado retenido: el backend lo recibe aunque arranque después que el dispositivo.
            self._publish("lock/state", {"locked": self.relay.locked}, retain=True)
            self._publish("door/state", {"open": self.door.open}, retain=True)
        log.info("Conectado a MQTT (%s)", reason_code)

    def _on_disconnect(self, client, userdata, flags, reason_code, properties) -> None:
        with self._lock:
            self.connected = False

    def _on_message(self, client, userdata, message) -> None:
        try:
            subtopic = message.topic.split("/", 2)[2]
            data = json.loads(message.payload)
        except (IndexError, ValueError):
            log.warning("Mensaje ignorado en %s", message.topic)
            return
        with self._lock:
            t = time.monotonic()
            if subtopic == "access/response":
                self.waiting_since = None
                if data.get("granted"):
                    self._message("Bienvenido/a", data.get("name") or "")
                else:
                    self._message("Acceso denegado", data.get("message", ""))
            elif subtopic == "lock/cmd" and data.get("action") == "unlock":
                self.relay.unlock_until = t + float(data.get("seconds", 5))
                self._set_locked(False)
            elif subtopic == "keypad/cmd" and data.get("action") == "lock":
                self.keypad.buffer = ""
                self.keypad.locked_until = t + float(data.get("seconds", 60))

    # --- Auxiliares (se llaman con el candado tomado) ----------------------------------------------

    def _publish(self, subtopic: str, payload: dict, retain: bool = False) -> None:
        self._client.publish(f"{PREFIX}/{self.device_id}/{subtopic}", json.dumps(payload), qos=1, retain=retain)

    def _set_locked(self, locked: bool) -> None:
        self.relay.locked = locked
        if locked:
            self.relay.unlock_until = None
        self._publish("lock/state", {"locked": locked}, retain=True)

    def _message(self, line1: str, line2: str) -> None:
        self.lcd.lines = (line1[:16], line2[:16])
        self.lcd.message_until = time.monotonic() + MESSAGE_SECONDS

    def _lcd_lines(self, t: float) -> tuple[str, str]:
        if self.lcd.message_until or self.waiting_since:
            return self.lcd.lines
        if self.keypad.locked_until:
            return ("Bloqueado", f"Espere {int(self.keypad.locked_until - t) + 1} s")
        if not self.connected:
            return ("Sin conexion", "Reintentando...")
        return ("Ingrese su PIN", "*" * len(self.keypad.buffer))
