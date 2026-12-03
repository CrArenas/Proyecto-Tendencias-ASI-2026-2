"""Usuarios de demostración, creados solo si la base de datos está vacía."""

from datetime import time

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Role, Schedule, User
from app.security import hash_pin

WEEKDAYS = range(0, 5)  # lunes a viernes


def seed() -> None:
    with SessionLocal() as session:
        if session.scalars(select(User).limit(1)).first():
            return
        session.add_all(
            [
                User(
                    name="Cristian Andrés Arenas Vargas",
                    document="1000000001",
                    role=Role.ADMIN,
                    pin_hash=hash_pin("1111"),
                ),
                User(
                    name="María Angélica Castaño Álvarez",
                    document="1000000002",
                    role=Role.MONITOR,
                    pin_hash=hash_pin("2222"),
                    schedules=[Schedule(weekday=d, start_time=time(7), end_time=time(18)) for d in WEEKDAYS],
                ),
                User(
                    name="Gabriel Eduardo Franco Obando",
                    document="1000000003",
                    role=Role.ESTUDIANTE,
                    pin_hash=hash_pin("3333"),
                    schedules=[Schedule(weekday=5, start_time=time(8), end_time=time(12))],  # solo sábados
                ),
            ]
        )
        session.commit()
