from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
from typing import Any, Optional

from .barcode_model import BarcodeWindowModel
from .bubble_model import BubbleFillModel
from .marker_model import MarkerPatchModel


@dataclass(frozen=True)
class LoadedModelRegistry:
    bubble_model: Optional[BubbleFillModel]
    barcode_model: Optional[BarcodeWindowModel]
    marker_model: Optional[MarkerPatchModel]
    model_versions: dict[str, str]
    registry_path: Optional[str]


def resolve_detector_mode(
    configured_mode: str,
    *,
    registry: LoadedModelRegistry,
) -> str:
    normalized = str(configured_mode or "auto").strip().lower()
    if normalized == "classic":
        return "classic"
    if normalized == "hybrid_ml":
        return "hybrid_ml"
    if registry.bubble_model or registry.barcode_model or registry.marker_model:
        return "hybrid_ml"
    return "classic"


def load_model_registry(path: str | Path | None) -> LoadedModelRegistry:
    if path is None:
        return LoadedModelRegistry(
            bubble_model=None,
            barcode_model=None,
            marker_model=None,
            model_versions={},
            registry_path=None,
        )

    registry_path = Path(path).resolve()
    if not registry_path.exists():
        return LoadedModelRegistry(
            bubble_model=None,
            barcode_model=None,
            marker_model=None,
            model_versions={},
            registry_path=str(registry_path),
        )

    raw = json.loads(registry_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("El model_registry.json no tiene un formato válido.")

    active = raw.get("active", {})
    bubble_model, bubble_version = load_registered_model(
        registry_path=registry_path,
        active_entry=active.get("bubble"),
        loader=BubbleFillModel.from_json_file,
    )
    barcode_model, barcode_version = load_registered_model(
        registry_path=registry_path,
        active_entry=active.get("barcode"),
        loader=BarcodeWindowModel.from_json_file,
    )
    marker_model, marker_version = load_registered_model(
        registry_path=registry_path,
        active_entry=active.get("marker"),
        loader=MarkerPatchModel.from_json_file,
    )
    versions = {
        key: value
        for key, value in {
            "bubble": bubble_version,
            "barcode": barcode_version,
            "marker": marker_version,
        }.items()
        if value
    }
    return LoadedModelRegistry(
        bubble_model=bubble_model,
        barcode_model=barcode_model,
        marker_model=marker_model,
        model_versions=versions,
        registry_path=str(registry_path),
    )


def load_registered_model(
    *,
    registry_path: Path,
    active_entry: Any,
    loader: Any,
) -> tuple[Any, Optional[str]]:
    if not isinstance(active_entry, dict):
        return None, None

    model_path_value = active_entry.get("path")
    if not str(model_path_value or "").strip():
        return None, None

    model_path = Path(model_path_value)
    if not model_path.is_absolute():
        model_path = (registry_path.parent / model_path).resolve()
    if not model_path.exists():
        return None, None

    model = loader(model_path)
    version = str(active_entry.get("version", getattr(model, "version", "")) or "")
    return model, version or getattr(model, "version", None)


def register_model(
    *,
    registry_path: str | Path,
    stage: str,
    model_path: str | Path,
    version: str,
    extra: Optional[dict[str, Any]] = None,
) -> None:
    path = Path(registry_path).resolve()
    if path.exists():
        raw = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            raw = {}
    else:
        raw = {}

    active = raw.get("active")
    if not isinstance(active, dict):
        active = {}
    model_path_obj = Path(model_path).resolve()
    try:
        relative_path = model_path_obj.relative_to(path.parent)
        model_path_value = str(relative_path)
    except ValueError:
        model_path_value = str(model_path_obj)

    active[str(stage)] = {
        "path": model_path_value,
        "version": version,
        **(extra or {}),
    }
    raw["version"] = 1
    raw["active"] = active
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(raw, ensure_ascii=False, indent=2), encoding="utf-8")
