"""Configuración leída de variables de entorno (las define docker-compose.yml a partir de .env)."""

import os
from zoneinfo import ZoneInfo

DATABASE_URL = os.environ["DATABASE_URL"]
MQTT_HOST = os.environ.get("MQTT_HOST", "mosquitto")
MQTT_PORT = int(os.environ.get("MQTT_PORT", "1883"))

PIN_PEPPER = os.environ["PIN_PEPPER"]
JWT_SECRET = os.environ["JWT_SECRET"]
ADMIN_USER = os.environ["ADMIN_USER"]
ADMIN_PASSWORD = os.environ["ADMIN_PASSWORD"]

MAX_FAILED_ATTEMPTS = int(os.environ.get("MAX_FAILED_ATTEMPTS", "3"))
LOCKOUT_SECONDS = int(os.environ.get("LOCKOUT_SECONDS", "60"))
UNLOCK_SECONDS = int(os.environ.get("UNLOCK_SECONDS", "5"))
DOOR_OPEN_MAX_SECONDS = int(os.environ.get("DOOR_OPEN_MAX_SECONDS", "30"))

TIMEZONE = ZoneInfo(os.environ.get("TZ", "America/Bogota"))
