"""Canonical ML model artifact loader, validator, SHA-256 integrity verifier, and cache.

Security & Integrity Note
-------------------------
``joblib.load`` uses Python's ``pickle`` protocol internally, which can execute
arbitrary code if pointed at untrusted or corrupted bytes. ``load_artifact``
therefore verifies the ``<artifact>.sha256`` sidecar digest using constant-time
comparison BEFORE invoking ``joblib.load``, and validates the canonical artifact
dictionary schema immediately afterwards.
"""
from __future__ import annotations

from functools import lru_cache
import hashlib
import hmac
import logging
from pathlib import Path
from typing import Any

import joblib
import sklearn


logger = logging.getLogger("ml.artifact")

CANONICAL_SCHEMA_VERSION = "1.0"
CANONICAL_ARTIFACT_NAME = "experimental_baseline.joblib"

REQUIRED_ARTIFACT_KEYS: tuple[str, ...] = (
    "schema_version",
    "sklearn_version",
    "model_name",
    "trained_at",
    "metrics",
    "pipeline",
    "features",
    "scale_columns",
    "scale_means",
    "scale_scales",
    "district_mapping",
    "risk_thresholds",
    "target",
    "status",
    "trained_on",
    "feature_sources",
)


class ArtifactValidationError(RuntimeError):
    """Raised when a model artifact is missing, corrupt, fails SHA-256 check, or violates schema."""


def sidecar_path_for(artifact_path: str | Path) -> Path:
    resolved = Path(artifact_path)
    return Path(f"{resolved}.sha256")


def compute_sha256(path: Path) -> str:
    hasher = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def _parse_expected_sha256(sidecar_path: Path) -> str:
    try:
        raw = sidecar_path.read_text(encoding="utf-8").strip()
    except OSError as exc:
        raise ArtifactValidationError(f"Could not read SHA-256 sidecar {sidecar_path.name}: {exc}") from exc
    if not raw:
        raise ArtifactValidationError(f"SHA-256 sidecar {sidecar_path.name} is empty.")
    token = raw.split()[0].lower()
    if len(token) != 64 or any(ch not in "0123456789abcdef" for ch in token):
        raise ArtifactValidationError(f"Malformed SHA-256 digest in {sidecar_path.name}.")
    return token


def validate_artifact_dict(artifact: Any, source_name: str = "<memory>") -> dict[str, Any]:
    """Validate that an unpickled object conforms to the canonical artifact schema."""
    if not isinstance(artifact, dict):
        raise ArtifactValidationError(f"Artifact {source_name} must be a dict, got {type(artifact).__name__}.")

    missing = [key for key in REQUIRED_ARTIFACT_KEYS if key not in artifact]
    if missing:
        raise ArtifactValidationError(
            f"Artifact {source_name} missing required canonical keys: {missing}"
        )

    if str(artifact["schema_version"]) != CANONICAL_SCHEMA_VERSION:
        raise ArtifactValidationError(
            f"Unsupported artifact schema_version {artifact['schema_version']!r}; "
            f"expected {CANONICAL_SCHEMA_VERSION!r}."
        )

    pipeline = artifact["pipeline"]
    if not callable(getattr(pipeline, "predict_proba", None)):
        raise ArtifactValidationError(f"Artifact {source_name} pipeline does not implement predict_proba.")

    features = artifact["features"]
    if not isinstance(features, list) or not features:
        raise ArtifactValidationError(f"Artifact {source_name} features must be a non-empty list.")

    scale_cols = artifact["scale_columns"]
    scale_means = artifact["scale_means"]
    scale_scales = artifact["scale_scales"]
    if not (len(scale_cols) == len(scale_means) == len(scale_scales)):
        raise ArtifactValidationError(
            f"Artifact {source_name} scaler dimension mismatch across scale_columns/scale_means/scale_scales."
        )

    thresholds = artifact["risk_thresholds"]
    if not isinstance(thresholds, dict) or not {"moderate", "high", "extreme"}.issubset(thresholds.keys()):
        raise ArtifactValidationError(
            f"Artifact {source_name} risk_thresholds must contain moderate, high, and extreme."
        )

    if not isinstance(artifact["district_mapping"], dict) or not artifact["district_mapping"]:
        raise ArtifactValidationError(f"Artifact {source_name} district_mapping must be a non-empty dict.")

    if not isinstance(artifact["metrics"], dict):
        raise ArtifactValidationError(f"Artifact {source_name} metrics must be a dict.")

    return artifact


@lru_cache(maxsize=8)
def _load_artifact_cached(resolved_path: str, mtime_ns: int) -> dict[str, Any]:
    del mtime_ns  # part of the lru_cache key so file edits invalidate the cached entry
    target = Path(resolved_path)
    sidecar = sidecar_path_for(target)

    expected_digest = _parse_expected_sha256(sidecar)
    actual_digest = compute_sha256(target)
    if not hmac.compare_digest(actual_digest, expected_digest):
        raise ArtifactValidationError(
            f"SHA-256 mismatch for {target.name}: expected {expected_digest[:12]}..., "
            f"got {actual_digest[:12]}..."
        )

    # Safe to unpickle via joblib.load ONLY after SHA-256 verification passed above.
    try:
        loaded = joblib.load(target)
    except Exception as exc:
        raise ArtifactValidationError(f"Failed to deserialise artifact {target.name}: {exc}") from exc

    validated = validate_artifact_dict(loaded, source_name=target.name)

    artifact_sklearn = str(validated["sklearn_version"])
    if sklearn.__version__ != artifact_sklearn:
        logger.warning(
            "scikit-learn version mismatch for %s: artifact trained with %s, runtime has %s",
            target.name,
            artifact_sklearn,
            sklearn.__version__,
        )

    return validated


def load_artifact(path: str | Path) -> dict[str, Any]:
    """Verify SHA-256 sidecar, load pickle/joblib artifact, validate canonical schema, and cache."""
    try:
        resolved = Path(path).resolve()
    except OSError as exc:
        raise ArtifactValidationError(f"Invalid artifact path {path!r}: {exc}") from exc

    if not resolved.is_file():
        raise ArtifactValidationError(f"Model artifact not found: {resolved.name}")

    sidecar = sidecar_path_for(resolved)
    if not sidecar.is_file():
        raise ArtifactValidationError(f"Missing SHA-256 sidecar for {resolved.name}: {sidecar.name}")

    combined_mtime_ns = resolved.stat().st_mtime_ns ^ (sidecar.stat().st_mtime_ns << 1)
    return _load_artifact_cached(str(resolved), combined_mtime_ns)


load_artifact.cache_clear = _load_artifact_cached.cache_clear  # type: ignore[attr-defined]
load_artifact.cache_info = _load_artifact_cached.cache_info  # type: ignore[attr-defined]


def save_canonical_artifact(payload: dict[str, Any], path: str | Path) -> Path:
    """Validate canonical schema, persist ``.joblib``, and write its ``.sha256`` sidecar."""
    resolved = Path(path).resolve()
    validate_artifact_dict(payload, source_name=resolved.name)
    resolved.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(payload, resolved)
    digest = compute_sha256(resolved)
    sidecar = sidecar_path_for(resolved)
    sidecar.write_text(f"{digest}  {resolved.name}\n", encoding="utf-8")
    _load_artifact_cached.cache_clear()
    return sidecar
