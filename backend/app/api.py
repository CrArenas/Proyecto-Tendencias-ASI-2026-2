"""API REST que consume el dashboard (frontend)."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.access import AccessController, now
from app.db import get_session
from app.models import AccessLog, Alert, Schedule, User
from app.schemas import (
    AccessLogOut,
    AlertOut,
    DeviceStatusOut,
    LoginIn,
    StatusOut,
    TokenOut,
    UserCreate,
    UserOut,
    UserUpdate,
)
from app.security import check_admin, create_token, hash_pin, require_admin

public = APIRouter(prefix="/api")
router = APIRouter(prefix="/api", dependencies=[Depends(require_admin)])


def controller(request: Request) -> AccessController:
    return request.app.state.mqtt.controller


@public.get("/health")
def health():
    return {"status": "ok"}


@public.post("/login", response_model=TokenOut)
def login(body: LoginIn):
    if not check_admin(body.username, body.password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Usuario o contraseña incorrectos")
    return TokenOut(token=create_token(body.username))


# --- Estado en vivo -----------------------------------------------------------------------


@router.get("/status", response_model=StatusOut)
def get_status(session: Session = Depends(get_session), ctrl: AccessController = Depends(controller)):
    moment = now()
    devices = [
        DeviceStatusOut(
            device_id=device_id,
            locked=s.locked,
            door_open=s.door_open,
            door_open_seconds=int((moment - s.door_opened_at).total_seconds()) if s.door_opened_at else None,
            keypad_locked_seconds=(
                int((s.keypad_locked_until - moment).total_seconds())
                if s.keypad_locked_until and s.keypad_locked_until > moment
                else None
            ),
            failed_attempts=s.failed_attempts,
        )
        for device_id, s in sorted(ctrl.snapshot().items())
    ]
    start_of_day = moment.replace(hour=0, minute=0, second=0, microsecond=0)
    counts = dict(
        session.execute(
            select(AccessLog.granted, func.count()).where(AccessLog.created_at >= start_of_day).group_by(AccessLog.granted)
        ).all()
    )
    pending = session.scalar(select(func.count()).select_from(Alert).where(Alert.acknowledged.is_(False)))
    return StatusOut(
        devices=devices,
        granted_today=counts.get(True, 0),
        denied_today=counts.get(False, 0),
        pending_alerts=pending,
    )


# --- Usuarios -------------------------------------------------------------------------------


def _load_user(session: Session, user_id: int) -> User:
    user = session.get(User, user_id, options=[selectinload(User.schedules)])
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usuario no encontrado")
    return user


def _save(session: Session, user: User) -> User:
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe un usuario con ese documento o ese PIN")
    return _load_user(session, user.id)


@router.get("/users", response_model=list[UserOut])
def list_users(session: Session = Depends(get_session)):
    return session.scalars(select(User).options(selectinload(User.schedules)).order_by(User.name)).all()


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(body: UserCreate, session: Session = Depends(get_session)):
    user = User(
        name=body.name,
        document=body.document,
        role=body.role,
        active=body.active,
        pin_hash=hash_pin(body.pin),
        schedules=[Schedule(**s.model_dump()) for s in body.schedules],
    )
    session.add(user)
    return _save(session, user)


@router.put("/users/{user_id}", response_model=UserOut)
def update_user(user_id: int, body: UserUpdate, session: Session = Depends(get_session)):
    user = _load_user(session, user_id)
    user.name, user.document, user.role, user.active = body.name, body.document, body.role, body.active
    if body.pin:
        user.pin_hash = hash_pin(body.pin)
    user.schedules = [Schedule(**s.model_dump()) for s in body.schedules]
    return _save(session, user)


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: int, session: Session = Depends(get_session)):
    session.delete(_load_user(session, user_id))
    session.commit()


# --- Historial y alertas --------------------------------------------------------------------


@router.get("/access-logs", response_model=list[AccessLogOut])
def list_access_logs(limit: int = 100, session: Session = Depends(get_session)):
    return session.scalars(select(AccessLog).order_by(AccessLog.created_at.desc()).limit(min(limit, 500))).all()


@router.get("/alerts", response_model=list[AlertOut])
def list_alerts(limit: int = 100, session: Session = Depends(get_session)):
    query = select(Alert).order_by(Alert.acknowledged, Alert.created_at.desc()).limit(min(limit, 500))
    return session.scalars(query).all()


@router.post("/alerts/{alert_id}/ack", response_model=AlertOut)
def acknowledge_alert(alert_id: int, session: Session = Depends(get_session)):
    alert = session.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Alerta no encontrada")
    alert.acknowledged = True
    session.commit()
    return alert
