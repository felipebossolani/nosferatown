#!/bin/sh
# Builds nosferatown.wasm at the repo root from the Blood engine.
set -eu
cd "$(dirname "$0")/../engine"
BLOOD="${BLOOD:-$(command -v blood || echo "$HOME/.blood/bin/blood")}"
"$BLOOD" --version | grep -q "0\.0\.28" || { echo "Blood 0.0.28 is required" >&2; exit 1; }
"$BLOOD" build nosferatown --target wasm32-unknown-unknown --emit cdylib --release -o ../nosferatown.wasm
printf 'wasm: %s bytes, %s gzipped\n' "$(wc -c < ../nosferatown.wasm | tr -d ' ')" "$(gzip -9c ../nosferatown.wasm | wc -c | tr -d ' ')"
