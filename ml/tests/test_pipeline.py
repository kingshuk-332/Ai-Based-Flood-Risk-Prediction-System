import pandas as pd
import pytest
from ml.pipeline import DataQualityError, add_features, validate_raw_data

def test_features_use_prior_days_and_future_label():
    days = pd.date_range("2024-06-01", periods=8, freq="D")
    raw = pd.DataFrame({"date": days, "district": "Dhemaji", "rainfall_1d_mm": [1,2,3,4,5,6,7,8], "flood_event_today": [0,0,0,1,0,0,0,0], "label_coverage_today": 1})
    data = add_features(raw)
    assert data.loc[2, "rainfall_3d_mm"] == 6
    assert data.loc[0, "flood_next_72h"] == 1
    assert pd.isna(data.loc[5, "flood_next_72h"])

def test_duplicate_district_day_is_rejected():
    raw = pd.DataFrame({"date": ["2024-01-01", "2024-01-01"], "district": ["Kamrup", "Kamrup"], "rainfall_1d_mm": [1, 1]})
    with pytest.raises(DataQualityError):
        validate_raw_data(raw)
