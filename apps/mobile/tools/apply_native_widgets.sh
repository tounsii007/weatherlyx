#!/usr/bin/env bash
# Copies the tracked home-widget templates (native_widgets/) into the freshly
# `flutter create`d, uncommitted native projects and patches what can be
# patched. Called by .github/workflows/native-build.yml after scaffolding.
#
#   bash tools/apply_native_widgets.sh android
#   bash tools/apply_native_widgets.sh ios
#
# Idempotent. The one thing it CANNOT do is add the iOS WidgetKit *target* to
# the .xcodeproj (pbxproj surgery is too brittle) — that's a one-time manual
# Xcode step documented in native_widgets/README.md.
set -euo pipefail

PLATFORM="${1:-}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"   # apps/mobile
TPL="$ROOT/native_widgets"

case "$PLATFORM" in
  android)
    KOT="$ROOT/android/app/src/main/kotlin/com/weatherlyx/widget"
    RES="$ROOT/android/app/src/main/res"
    mkdir -p "$KOT" "$RES/layout" "$RES/xml" "$RES/drawable"
    cp "$TPL/android/WeatherlyXWidgetProvider.kt" "$KOT/"
    cp "$TPL/android/res/layout/weatherlyx_widget.xml"    "$RES/layout/"
    cp "$TPL/android/res/xml/weatherlyx_widget_info.xml"  "$RES/xml/"
    cp "$TPL/android/res/drawable/weatherlyx_widget_bg.xml" "$RES/drawable/"

    MAN="$ROOT/android/app/src/main/AndroidManifest.xml"
    if grep -q "WeatherlyXWidgetProvider" "$MAN"; then
      echo "  AndroidManifest already references the widget receiver"
    else
      python3 - "$MAN" "$TPL/android/AndroidManifest-receiver.xml" <<'PY'
import sys
man, recv = sys.argv[1], sys.argv[2]
src = open(man, encoding='utf-8').read()
receiver = open(recv, encoding='utf-8').read().strip()
assert '</application>' in src, 'no </application> in AndroidManifest'
open(man, 'w', encoding='utf-8').write(
    src.replace('</application>', '    ' + receiver + '\n    </application>', 1)
)
PY
      echo "  patched AndroidManifest.xml (<receiver> inserted)"
    fi
    echo "OK android widget templates applied"
    ;;

  ios)
    DST="$ROOT/ios/WeatherlyXWidget"
    mkdir -p "$DST"
    cp "$TPL/ios/WeatherlyXWidget.swift" "$DST/"
    cp "$TPL/ios/Info.plist" "$DST/"
    echo "OK ios widget sources copied to ios/WeatherlyXWidget/"
    echo "MANUAL Xcode step (cannot be scripted): add a 'Widget Extension' target"
    echo "named WeatherlyXWidget, include ios/WeatherlyXWidget/*, and enable the"
    echo "App Group 'group.com.weatherlyx.widget' on BOTH Runner and the extension."
    echo "See native_widgets/README.md."
    ;;

  *)
    echo "usage: apply_native_widgets.sh [android|ios]" >&2
    exit 2
    ;;
esac
