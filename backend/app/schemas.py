"""Contratos de entrada y salida de la API REST."""

from datetime import datetime, time

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models import Role

PIN_PATTERN = r"^\d{4,8}$"


class LoginIn(BaseModel):
    username: str
    password: str


class TokenOut(BaseModel):
    token: str


class ScheduleIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start_time: time
    end_time: time

    @model_validator(mode="after")
    def check_range(self):
        if self.end_time <= self.start_time:
            raise ValueError("La hora de fin debe ser posterior a la de inicio")
        return self


class ScheduleOut(ScheduleIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


class UserBase(BaseModel):
    name: str = Field(min_length=3, max_length=120)
    document: str = Field(min_length=5, max_length=20)
    role: Role
    active: bool = True
    schedules: list[ScheduleIn] = []


class UserCreate(UserBase):
    pin: str = Field(pattern=PIN_PATTERN)


class UserUpdate(UserBase):
    pin: str | None = Field(default=None, pattern=PIN_PATTERN)  # vacío = conservar el PIN


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    document: str
    role: Role
    active: bool
    created_at: datetime
    schedules: list[ScheduleOut]


class AccessLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    device_id: str
    user_name: str | None
    granted: bool
    reason: str
    created_at: datetime


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    device_id: str
    kind: str
    message: str
    acknowledged: bool
    created_at: datetime


class DeviceStatusOut(BaseModel):
    device_id: str
    locked: bool
    door_open: bool
    door_open_seconds: int | None
    keypad_locked_seconds: int | None
    failed_attempts: int


class StatusOut(BaseModel):
    devices: list[DeviceStatusOut]
    granted_today: int
    denied_today: int
    pending_alerts: int
