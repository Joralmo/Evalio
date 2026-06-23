from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    cors_origins: tuple[str, ...] = ("*",)
    omr_detector_mode: str = "auto"
    omr_model_registry_path: str = ""
    omr_debug_dump_enabled: bool = False
    omr_debug_dump_dir: str = ""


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
        omr_detector_mode=str(merged_values.get("OMR_DETECTOR_MODE", "auto")).strip(),
        omr_model_registry_path=str(
            merged_values.get(
                "OMR_MODEL_REGISTRY_PATH",
                Path(__file__).resolve().parents[1] / "models" / "model_registry.json",
            )
        ).strip(),
        omr_debug_dump_enabled=_parse_bool(merged_values.get("OMR_DEBUG_DUMP_ENABLED")),
        omr_debug_dump_dir=str(
            merged_values.get(
                "OMR_DEBUG_DUMP_DIR",
                Path(__file__).resolve().parents[1] / "debug" / "omr-dumps",
            )
        ).strip(),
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


def _parse_bool(raw: object) -> bool:
    value = str(raw or "").strip().lower()
    return value in {"1", "true", "yes", "si", "sí", "on"}
