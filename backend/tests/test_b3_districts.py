"""Tests for B3: district name normalisation across ML pipeline, CWC scraper, and predict APIs."""
from __future__ import annotations

import asyncio
import json
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from backend.database import Base
from backend.main import app
from backend.models.district import District
import backend.routers.predict as predict_router
from backend.scrapers import cwc_scraper
from backend.seed import DISTRICTS_SEED
from ml.api import app as ml_app
from ml.pipeline import DataQualityError, load_model, validate_raw_data


PROJECT_ROOT = Path(__file__).resolve().parents[2]
MAPPING_PATH = PROJECT_ROOT / "ml" / "preprocessed_v2" / "district_label_mapping.json"


def test_normalize_district_maps_all_33_seed_districts_and_aliases():
    from ml.district import normalize_district

    mapping = json.loads(MAPPING_PATH.read_text(encoding="utf-8"))
    canonical_keys = set(mapping.values())
    assert len(canonical_keys) == 33
    assert len(DISTRICTS_SEED) == 33

    resolved_from_seed = set()
    for entry in DISTRICTS_SEED:
        norm_id = normalize_district(entry["id"])
        norm_name = normalize_district(entry["name"])
        assert norm_id == norm_name, f"Mismatch for {entry}: {norm_id} != {norm_name}"
        assert norm_id in canonical_keys, f"{norm_id} not in district_label_mapping.json"
        resolved_from_seed.add(norm_id)

    assert resolved_from_seed == canonical_keys

    # Explicit alias checks from B3 spec
    assert normalize_district("kamrup-metro") == "kamrup metropolitan"
    assert normalize_district("Kamrup Metropolitan") == "kamrup metropolitan"
    assert normalize_district("kamrup metro") == "kamrup metropolitan"
    assert normalize_district("dima-hasao") == "dima hasao"
    assert normalize_district("south-salmara") == "south salmara-mankachar"
    assert normalize_district("South Salmara-Mankachar") == "south salmara-mankachar"
    assert normalize_district("south salmara mankachar") == "south salmara-mankachar"
    assert normalize_district("karbi-anglong-east") == "karbi anglong east"
    assert normalize_district("karbi-anglong-west") == "karbi anglong west"
    assert normalize_district("kamrup rural") == "kamrup"
    assert normalize_district("MARIGAON") == "morigaon"
    assert normalize_district("SIVSAGAR") == "sivasagar"

    with pytest.raises(ValueError):
        normalize_district("atlantis-unknown")
    with pytest.raises(ValueError):
        normalize_district("   ")


def test_all_33_districts_have_valid_encoding_and_zero_nan_static_features():
    from ml.district import normalize_district

    artifact = load_model(predict_router.MODEL_PATH)
    static_lookup = predict_router._district_static_features()

    for entry in DISTRICTS_SEED:
        canonical = normalize_district(entry["id"])
        assert canonical in static_lookup, f"Missing static features for {canonical}"
        for col in ("Mean_Elevation_m", "Mean_Slope_deg", "River_Density"):
            val = static_lookup[canonical].get(col)
            assert val is not None and not pd.isna(val), f"NaN {col} for {canonical}"

        for variant in (entry["id"], entry["name"]):
            req = predict_router.PredictionRequest(
                district=variant,
                rainfall=85.0,
                forecastRainfall=70.0,
                riverLevel=8000.0,
                temperature=28.0,
                humidity=85.0,
                soilMoisture=45.0,
            )
            frame = predict_router._build_feature_row(req, artifact)
            encoded = int(frame["district_encoded"].iloc[0])
            assert encoded != -1, f"District {variant!r} encoded as -1"
            assert 0 <= encoded < 33
            static_slice = frame[["Mean_Elevation_m", "Mean_Slope_deg", "River_Density"]]
            assert int(static_slice.isna().sum().sum()) == 0, f"NaN static features in frame for {variant!r}"


def test_predict_api_slug_vs_display_name_identical_and_unknown_422():
    client = TestClient(app)

    for entry in DISTRICTS_SEED:
        base_payload = {
            "rainfall": 110.0,
            "forecastRainfall": 95.0,
            "riverLevel": 14000.0,
            "temperature": 28.0,
            "humidity": 85.0,
            "soilMoisture": 45.0,
        }
        res_slug = client.post("/api/predict", json={**base_payload, "district": entry["id"]})
        res_name = client.post("/api/predict", json={**base_payload, "district": entry["name"]})
        assert res_slug.status_code == 200, f"Slug {entry['id']} failed: {res_slug.text}"
        assert res_name.status_code == 200, f"Name {entry['name']} failed: {res_name.text}"
        slug_body = res_slug.json()
        name_body = res_name.json()
        assert slug_body["rawModelProbability"] is not None
        assert slug_body["rawModelProbability"] == name_body["rawModelProbability"], (
            f"Probability mismatch for {entry['id']} vs {entry['name']}: "
            f"{slug_body['rawModelProbability']} != {name_body['rawModelProbability']}"
        )
        assert slug_body["floodProbability"] == name_body["floodProbability"]

    # Unknown district must return HTTP 422 with a clear message (never encode -1)
    bad = client.post(
        "/api/predict",
        json={"district": "unknown-district-xyz", "rainfall": 50.0, "forecastRainfall": 40.0},
    )
    assert bad.status_code == 422
    assert "district" in bad.text.lower() or "unknown" in bad.text.lower()


def test_pipeline_ml_api_and_cwc_scraper_use_district_normalizer(tmp_path):
    # 1. ml/pipeline.py validate_raw_data normalizes slugs/aliases and rejects unknown districts
    raw = pd.DataFrame(
        {
            "date": ["2024-06-01", "2024-06-02", "2024-06-03"],
            "district": ["kamrup-metro", "south-salmara", "dima-hasao"],
            "rainfall_1d_mm": [12.0, 25.0, 8.0],
        }
    )
    checked = validate_raw_data(raw)
    assert set(checked["district"].tolist()) == {
        "kamrup metropolitan",
        "south salmara-mankachar",
        "dima hasao",
    }

    with pytest.raises(DataQualityError):
        validate_raw_data(
            pd.DataFrame(
                {
                    "date": ["2024-06-01"],
                    "district": ["non-existent-district"],
                    "rainfall_1d_mm": [10.0],
                }
            )
        )

    # 2. ml/api.py rejects unknown districts with 422
    ml_client = TestClient(ml_app)
    ml_bad = ml_client.post(
        "/predict",
        json={"district": "non-existent-district", "rainfall": 25.0, "forecastRainfall": 30.0},
    )
    assert ml_bad.status_code == 422

    # 3. backend/scrapers/cwc_scraper.py resolves CWC names via normalize_district
    db_file = tmp_path / "cwc_b3_test.db"

    async def _check_cwc():
        eng = create_async_engine(f"sqlite+aiosqlite:///{db_file}")
        session_factory = async_sessionmaker(eng, expire_on_commit=False)
        try:
            async with eng.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
            async with session_factory() as session:
                for d in DISTRICTS_SEED:
                    session.add(
                        District(
                            id=d["id"],
                            name=d["name"],
                            lat=d["lat"],
                            lng=d["lng"],
                            river=d["river"],
                            population=d["population"],
                            elevation=d["elevation"],
                        )
                    )
                await session.commit()

                assert await cwc_scraper._resolve_district_id(session, "KAMRUP METROPOLITAN") == "kamrup-metro"
                assert await cwc_scraper._resolve_district_id(session, "MARIGAON") == "morigaon"
                assert await cwc_scraper._resolve_district_id(session, "SIVSAGAR") == "sivasagar"
                assert await cwc_scraper._resolve_district_id(session, "South Salmara-Mankachar") == "south-salmara"
                assert await cwc_scraper._resolve_district_id(session, "Dima Hasao") == "dima-hasao"
                assert await cwc_scraper._resolve_district_id(session, "UNKNOWN PLACE") is None
        finally:
            await eng.dispose()

    asyncio.run(_check_cwc())
