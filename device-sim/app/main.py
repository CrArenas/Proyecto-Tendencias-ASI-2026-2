"""Panel web del dispositivo simulado: hace las veces de las manos que pulsan el teclado y abren la puerta."""

import logging
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.firmware import Firmware

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

STATIC = Path(__file__).resolve().parent.parent / "static"
KEYS = set("0123456789*#")

firmware = Firmware(device_id=os.environ.get("DEVICE_ID", "lab1"), host=os.environ.get("MQTT_HOST", "mosquitto"))
firmware.setup()

app = FastAPI(title="AccesoLab - dispositivo simulado")


class KeyIn(BaseModel):
    key: str


class DoorIn(BaseModel):
    open: bool


@app.get("/")
def panel():
    return FileResponse(STATIC / "index.html")


@app.get("/api/state")
def get_state():
    return firmware.state()


@app.post("/api/key")
def press_key(body: KeyIn):
    if body.key not in KEYS:
        raise HTTPException(422, "Tecla no válida")
    firmware.press(body.key)
    return firmware.state()


@app.post("/api/door")
def set_door(body: DoorIn):
    firmware.set_door(body.open)
    return firmware.state()
