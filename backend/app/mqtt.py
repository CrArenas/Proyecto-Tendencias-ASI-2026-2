"""Puente entre el broker MQTT y las reglas de acceso.

Tópicos (DEVICE = identificador del laboratorio, p. ej. lab1):
  accesolab/DEVICE/access/request   dispositivo -> backend   {"pin": "1234"}
  accesolab/DEVICE/door/state       dispositivo -> backend   {"open": true}     (retenido)
  accesolab/DEVICE/lock/state       dispositivo -> backend   {"locked": false}  (retenido)
  accesolab/DEVICE/access/response  backend -> dispositivo   {"granted": true, "message": "...", ...}
  accesolab/DEVICE/lock/cmd         backend -> dispositivo   {"action": "unlock", "seconds": 5}
  accesolab/DEVICE/keypad/cmd       backend -> dispositivo   {"action": "lock", "seconds": 60}
"""

import json
import logging

import paho.mqtt.client as mqtt

from app.access import AccessController

log = logging.getLogger(__name__)
PREFIX = "accesolab"


class MqttBridge:
    def __init__(self, host: str, port: int):
        self._host = host
        self._port = port
        self._client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="accesolab-backend")
        self._client.on_connect = self._on_connect
        self._client.on_message = self._on_message
        self.controller = AccessController(self.publish)

    def start(self) -> None:
        # connect_async + loop_start: paho reintenta solo si el broker se cae.
        self._client.connect_async(self._host, self._port)
        self._client.loop_start()

    def stop(self) -> None:
        self._client.loop_stop()
        self._client.disconnect()

    def publish(self, device_id: str, subtopic: str, payload: dict) -> None:
        self._client.publish(f"{PREFIX}/{device_id}/{subtopic}", json.dumps(payload), qos=1)

    def _on_connect(self, client, userdata, flags, reason_code, properties) -> None:
        log.info("Conectado a MQTT (%s)", reason_code)
        for sub in ("access/request", "door/state", "lock/state"):
            client.subscribe(f"{PREFIX}/+/{sub}", qos=1)

    def _on_message(self, client, userdata, message) -> None:
        try:
            _, device_id, *rest = message.topic.split("/")
            subtopic = "/".join(rest)
            data = json.loads(message.payload)
            if subtopic == "access/request":
                self.controller.handle_access_request(device_id, str(data["pin"]))
            elif subtopic == "door/state":
                self.controller.handle_door_state(device_id, bool(data["open"]))
            elif subtopic == "lock/state":
                self.controller.handle_lock_state(device_id, bool(data["locked"]))
        except Exception:
            # Un mensaje mal formado no debe tumbar el hilo de MQTT.
            log.exception("Error procesando %s: %r", message.topic, message.payload)
