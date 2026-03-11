from __future__ import annotations

from typing import Any

import jwt
from fastapi import Depends, HTTPException, Request, status

from .settings import Settings, load_settings


def get_settings() -> Settings:
    settings = load_settings()
    if not settings.jwt_secret:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="JWT_SECRET no está configurado en el servicio OMR.",
        )
    return settings


def require_authenticated_user(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    authorization = request.headers.get("Authorization", "").strip()
    if not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Debes iniciar sesión para usar el servicio OMR.",
        )

    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="El token enviado no es válido.",
        )

    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.PyJWTError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No fue posible validar tu sesión en el servicio OMR.",
        ) from error

    return payload
