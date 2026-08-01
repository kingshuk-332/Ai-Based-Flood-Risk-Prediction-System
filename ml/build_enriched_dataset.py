"""Build a safe enriched training base without altering any raw source file."""
from __future__ import annotations

import json
import zipfile
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "database_raw" / "assam_flood_training_raw.csv.xls"
STATIC_ZIP = ROOT / "database_raw" / "data improved.zip"
OUTPUT = ROOT / "database_raw" / "assam_flood_training_enriched.csv"
REPORT = ROOT / "database_raw" / "assam_flood_training_enriched_report.json"


def normalise_district(values: pd.Series) -> pd.Series:
    aliases = {
        "kamrup rural": "kamrup", "kamrup (rural)": "kamrup",
        "south salmara mankachar": "south salmara-mankachar",
        "karbi anglong": "karbi anglong east",
    }
    return (values.astype("string").str.strip().str.lower()
            .str.replace(r"\s+", " ", regex=True).replace(aliases))


def read_zip_csv(archive: Path, name: str) -> pd.DataFrame:
    with zipfile.ZipFile(archive) as bundle:
        with bundle.open(name) as stream:
            return pd.read_csv(stream)


def main() -> None:
    # The source's .xls suffix is incorrect; it is a CSV and must stay untouched.
    base = pd.read_csv(RAW, low_memory=False)
    base["district"] = normalise_district(base["district"])
    if base.duplicated(["date", "district"]).any():
        raise ValueError("Base data contains duplicate district-date rows.")

    dem = read_zip_csv(STATIC_ZIP, "data/Assam_Static_DEM_Features.csv")
    river = read_zip_csv(STATIC_ZIP, "data/Assam_River_Features.csv")
    static = dem[["District", "Area_km2", "Mean_Elevation_m", "Mean_Slope_deg"]].merge(
        river[["District", "River_Density", "River_Length_km"]], on="District", validate="one_to_one"
    )
    static["district"] = normalise_district(static["District"])
    static = static.drop(columns="District").rename(columns={
        "Area_km2": "area_km2", "Mean_Elevation_m": "mean_elevation_m",
        "Mean_Slope_deg": "mean_slope_deg", "River_Density": "river_density",
        "River_Length_km": "river_length_km",
    })
    if static.duplicated("district").any():
        raise ValueError("Static source has duplicate district rows after normalisation.")

    merged = base.merge(static, on="district", how="left", validate="many_to_one")
    unmatched = sorted(merged.loc[merged.area_km2.isna(), "district"].unique().tolist())
    if unmatched:
        raise ValueError(f"Static features missing for districts: {unmatched}")
    merged.to_csv(OUTPUT, index=False)

    report = {
        "output": str(OUTPUT.relative_to(ROOT)),
        "rows": len(merged),
        "districts": int(merged.district.nunique()),
        "date_range": [str(merged.date.min()), str(merged.date.max())],
        "added_features": ["area_km2", "mean_elevation_m", "mean_slope_deg", "river_density", "river_length_km"],
        "not_merged": {
            "river_water_level": "Not merged: source covers only three districts and has implausible extreme readings requiring source validation.",
            "prebuilt_labels": "Not merged: the prebuilt ML dataset treats unlabelled days as no-flood and is not safe as a verified target source.",
        },
    }
    REPORT.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
