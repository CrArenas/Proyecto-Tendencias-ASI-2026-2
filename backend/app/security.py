"""Hash de PINs y autenticación del administrador del dashboard."""

import hashlib
import hmac
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import ADMIN_PASSWORD, ADMIN_USER, JWT_SECRET, PIN_PEPPER

TOKEN_HOURS = 8
_bearer = HTTPBearer(auto_error=False)


def hash_pin(pin: str) -> str:
    """HMAC determinista: permite buscar al usuario por su PIN sin guardarlo en claro.

    Un PIN de 4 dígitos solo tiene 10 000 combinaciones, así que un hash sin secreto
    se rompe al instante; el pepper (fuera de la base de datos) lo evita si se filtra la BD.
    """
    return hmac.new(PIN_PEPPER.encode(), pin.encode(), hashlib.sha256).hexdigest()


def check_admin(username: str, password: str) -> bool:
    return hmac.compare_digest(username, ADMIN_USER) and hmac.compare_digest(password, ADMIN_PASSWORD)


def create_token(username: str) -> str:
    expires = datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS)
    return jwt.encode({"sub": username, "exp": expires}, JWT_SECRET, algorithm="HS256")


def require_admin(credentials: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> str:
    if credentials is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Falta el token")
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token inválido o vencido")
    return payload["sub"]
