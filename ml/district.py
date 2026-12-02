"""Canonical Assam district normalisation shared across ML pipelines, scrapers, and APIs."""
from __future__ import annotations

from functools import lru_cache
import json
from pathlib import Path
import re

import pandas as pd


ROOT = Path(__file__).resolve().parent
DISTRICT_MAPPING_PATH = ROOT / "preprocessed_v2" / "district_label_mapping.json"


class UnknownDistrictError(ValueError):
    """Raised when an input string cannot be resolved to one of Assam's 33 model districts."""


# Explicit aliases mapping slugs, historical/CWC spellings, and display variants
# to the exact keys in ml/preprocessed_v2/district_label_mapping.json.
#
# Note on "karbi anglong" / "karbi-anglong":
# Assam split the undivided Karbi Anglong district in 2016 into West Karbi Anglong
# ("karbi anglong west", HQ Hamren) and the parent district East Karbi Anglong
# ("karbi anglong east", HQ Diphu), which CWC gauges (e.g. Bokajan, Garampani on
# Dhansiri South) and legacy tables still label simply as "KARBI ANGLONG". We map
# the unqualified legacy name to "karbi anglong east" for CWC/historical compatibility;
# callers with disambiguated data should pass "karbi-anglong-east" or "karbi-anglong-west".
DISTRICT_ALIASES: dict[str, str] = {
    "kamrup-metro": "kamrup metropolitan",
    "kamrup metro": "kamrup metropolitan",
    "kamrup-metropolitan": "kamrup metropolitan",
    "kamrup (metro)": "kamrup metropolitan",
    "kamrup (metropolitan)": "kamrup metropolitan",
    "kamrup rural": "kamrup",
    "kamrup-rural": "kamrup",
    "kamrup (rural)": "kamrup",
    "dima-hasao": "dima hasao",
    "north cachar hills": "dima hasao",
    "north-cachar-hills": "dima hasao",
    "n.c. hills": "dima hasao",
    "nc hills": "dima hasao",
    "south-salmara": "south salmara-mankachar",
    "south salmara": "south salmara-mankachar",
    "south salmara mankachar": "south salmara-mankachar",
    "south-salmara-mankachar": "south salmara-mankachar",
    "karbi-anglong-east": "karbi anglong east",
    "east karbi anglong": "karbi anglong east",
    "east-karbi-anglong": "karbi anglong east",
    "karbi anglong": "karbi anglong east",
    "karbi-anglong": "karbi anglong east",
    "karbi-anglong-west": "karbi anglong west",
    "west karbi anglong": "karbi anglong west",
    "west-karbi-anglong": "karbi anglong west",
    "marigaon": "morigaon",
    "sivsagar": "sivasagar",
    "sibsagar": "sivasagar",
    "north lakhimpur": "lakhimpur",
    "north-lakhimpur": "lakhimpur",
}


@lru_cache(maxsize=1)
def canonical_district_to_code() -> dict[str, int]:
    """Return {canonical_district_name: int_code} from district_label_mapping.json."""
    raw = json.loads(DISTRICT_MAPPING_PATH.read_text(encoding="utf-8"))
    return {str(name).strip().lower(): int(code) for code, name in raw.items()}


@lru_cache(maxsize=1)
def canonical_districts() -> frozenset[str]:
    """Return the exact set of 33 canonical district names."""
    return frozenset(canonical_district_to_code().keys())


def normalize_district(value: str) -> str:
    """Resolve a district slug, display name, or known alias to its canonical key.

    Raises ``UnknownDistrictError`` (a ``ValueError`` subclass) when ``value`` is
    blank or does not match any of the 33 canonical Assam districts.
    """
    if not isinstance(value, str):
        raise UnknownDistrictError(f"District must be a string, got {type(value).__name__}.")

    cleaned = re.sub(r"\s+", " ", value.strip().lower())
    if not cleaned:
        raise UnknownDistrictError("District name must not be blank.")

    valid = canonical_districts()
    if cleaned in valid:
        return cleaned
    if cleaned in DISTRICT_ALIASES:
        return DISTRICT_ALIASES[cleaned]

    space_cleaned = re.sub(r"\s+", " ", re.sub(r"[-_]+", " ", cleaned)).strip()
    if space_cleaned in valid:
        return space_cleaned
    if space_cleaned in DISTRICT_ALIASES:
        return DISTRICT_ALIASES[space_cleaned]

    raise UnknownDistrictError(
        f"Unknown Assam district {value!r}. Must resolve to one of the 33 canonical Assam districts."
    )


def normalize_district_series(series: pd.Series) -> pd.Series:
    """Normalise a pandas Series of district names, raising ``UnknownDistrictError`` on invalid entries."""
    if series.isna().any():
        raise UnknownDistrictError("Blank district names found.")
    values = series.astype(str).tolist()
    normalized = [normalize_district(v) for v in values]
    return pd.Series(normalized, index=series.index, dtype="object")
