#!/usr/bin/env bash
# Regenerate the mobile Dart client from openapi.yaml.
# Output goes to apps/mobile/lib/data/generated/openapi/.
#
# Two paths:
#  1) Dart-native via build_runner (uses openapi_generator package)
#  2) Java CLI via openapi-generator-cli (fallback for CI without build_runner)
#
# We default to (1) because it's pure Dart and runs in any Flutter env.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$SCRIPT_DIR/.."
MOBILE="$ROOT/apps/mobile"
SPEC="$ROOT/openapi.yaml"

if [ ! -f "$SPEC" ]; then
  echo "missing $SPEC" >&2
  exit 1
fi

if command -v dart >/dev/null 2>&1 && command -v flutter >/dev/null 2>&1; then
  echo "→ dart codegen via build_runner"
  cd "$MOBILE"
  dart run build_runner build --delete-conflicting-outputs
  exit 0
fi

if command -v openapi-generator-cli >/dev/null 2>&1; then
  echo "→ java cli fallback"
  openapi-generator-cli generate \
    -i "$SPEC" \
    -g dart-dio \
    -o "$MOBILE/lib/data/generated/openapi" \
    --additional-properties=pubName=weatherlyx_openapi,serializationLibrary=json_serializable
  exit 0
fi

echo "neither flutter+dart nor openapi-generator-cli available" >&2
exit 1
