from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    cors_origins: tuple[str, ...] = ("*",)


def load_settings() -> Settings:
    env_values = _load_env_file()
    merged_values = {
        **env_values,
        **os.environ,
    }

    raw_cors_origins = merged_values.get("CORS_ORIGIN", "*")
    parsed_cors_origins = tuple(
        origin.strip()
        for origin in raw_cors_origins.split(",")
        if origin.strip()
    ) or ("*",)

    return Settings(
        jwt_secret=str(merged_values.get("JWT_SECRET", "")).strip(),
        cors_origins=parsed_cors_origins,
    )


def _load_env_file() -> dict[str, str]:
    env_path = Path(__file__).resolve().parents[1] / ".env"
    if not env_path.exists():
        return {}

    values: dict[str, str] = {}
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue

        key, value = line.split("=", 1)
        normalized_key = key.strip()
        if not normalized_key:
            continue

        normalized_value = value.strip().strip('"').strip("'")
        values[normalized_key] = normalized_value

    return values
