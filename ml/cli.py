"""Command-line interface for repeatable raw-CSV preparation and exploratory training.

WARNING: This CLI writes exploratory RandomForest artifacts to
``ml/artifacts/flood_model.joblib`` by default and refuses to overwrite the
canonical served artifact ``ml/artifacts/experimental_baseline.joblib`` (owned
exclusively by ``ml/train_from_preprocessed.py``).
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import pandas as pd

from ml.artifact import CANONICAL_ARTIFACT_NAME
from ml.pipeline import add_features, train


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    for command in ("prepare", "train"):
        p = sub.add_parser(command)
        p.add_argument("input")
        if command == "prepare":
            p.add_argument("--output", required=True)
        if command == "train":
            p.add_argument("--model", default="ml/artifacts/flood_model.joblib")
    return parser


def main(argv: list[str] | None = None) -> None:
    args = build_parser().parse_args(argv)
    if args.command == "train" and Path(args.model).name == CANONICAL_ARTIFACT_NAME:
        raise ValueError(
            f"ml/cli.py cannot overwrite canonical {CANONICAL_ARTIFACT_NAME}; "
            "run python -m ml.train_from_preprocessed instead."
        )
    prepared = add_features(pd.read_csv(args.input))
    if args.command == "prepare":
        prepared.to_csv(args.output, index=False)
        print(f"Wrote {len(prepared)} rows to {args.output}")
    else:
        metrics = train(prepared, args.model)
        print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
