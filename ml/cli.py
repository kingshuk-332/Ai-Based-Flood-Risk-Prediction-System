"""Command-line interface for repeatable preparation and training."""
from __future__ import annotations
import argparse
import json
import pandas as pd
from ml.pipeline import add_features, train

parser = argparse.ArgumentParser()
sub = parser.add_subparsers(dest="command", required=True)
for command in ("prepare", "train"):
    p = sub.add_parser(command)
    p.add_argument("input")
    if command == "prepare": p.add_argument("--output", required=True)
    if command == "train": p.add_argument("--model", default="ml/artifacts/flood_model.joblib")
args = parser.parse_args()
prepared = add_features(pd.read_csv(args.input))
if args.command == "prepare":
    prepared.to_csv(args.output, index=False)
    print(f"Wrote {len(prepared)} rows to {args.output}")
else:
    metrics = train(prepared, args.model)
    print(json.dumps(metrics, indent=2))
