"""Punto de entrada del backend: API REST + suscriptor MQTT + vigilante de la puerta."""

import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app import config
from app.api import public, router
from app.db import Base, engine
from app.mqtt import MqttBridge
from app.seed import seed

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger(__name__)

DOOR_CHECK_INTERVAL = 2  # segundos


def watch_door(bridge: MqttBridge, stop: threading.Event) -> None:
    while not stop.wait(DOOR_CHECK_INTERVAL):
        try:
            bridge.controller.check_door_timeouts()
        except Exception:
            log.exception("Error vigilando la puerta")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    seed()
    bridge = MqttBridge(config.MQTT_HOST, config.MQTT_PORT)
    bridge.start()
    app.state.mqtt = bridge
    stop = threading.Event()
    threading.Thread(target=watch_door, args=(bridge, stop), daemon=True).start()
    yield
    stop.set()
    bridge.stop()


app = FastAPI(title="AccesoLab", lifespan=lifespan)
app.include_router(public)
app.include_router(router)
