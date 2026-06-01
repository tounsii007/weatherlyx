# WeatherlyX home-screen widgets

Native iOS WidgetKit + Android home-screen widgets, driven by the Flutter app
via [`home_widget`](https://pub.dev/packages/home_widget). The Dart side
(`lib/core/home_widget/home_widget_service.dart`) writes a small payload to
shared storage whenever fresh weather loads; these native templates render it.

Because `apps/mobile` does **not** commit the generated `android/` and `ios/`
projects (they're produced by `flutter create` + `flutter_flavorizr`), the
native widget code lives here as **tracked templates** and is layered onto the
generated projects by `tools/apply_native_widgets.sh` (run automatically by
`.github/workflows/native-build.yml`).

## Shared contract (keep in lockstep)
| Thing | Value | Defined in |
|---|---|---|
| App Group id | `group.com.weatherlyx.widget` | `HomeWidgetService.appGroupId` |
| iOS widget `kind` | `WeatherlyXWidget` | `HomeWidgetService.iOSWidgetName` |
| Android provider | `com.weatherlyx.widget.WeatherlyXWidgetProvider` | `HomeWidgetService.qualifiedAndroidName` |
| Payload keys | `place, tempDisplay, tempUnit, condition, highDisplay, lowDisplay, …` | `HomeWidgetService.buildWidgetPayload` |

## Android — fully scripted
`tools/apply_native_widgets.sh android` copies the Kotlin provider + res files
into `android/app/src/main/{kotlin,res}` and inserts the `<receiver>` into
`AndroidManifest.xml`. No manual step. Verified by the `android` job in
`native-build.yml` (`flutter build apk --debug`).

## iOS — one manual Xcode step
`tools/apply_native_widgets.sh ios` copies `WeatherlyXWidget.swift` + `Info.plist`
into `ios/WeatherlyXWidget/`. WidgetKit needs a real **extension target**, which
can't be scripted reliably. Once, in Xcode:
1. **File → New → Target → Widget Extension**, name it `WeatherlyXWidget`
   (uncheck "Include Configuration Intent"). Replace its generated sources with
   `ios/WeatherlyXWidget/WeatherlyXWidget.swift` + `Info.plist`.
2. **Signing & Capabilities → + App Groups → `group.com.weatherlyx.widget`** on
   **both** the `Runner` target and the `WeatherlyXWidget` target.
3. Commit the resulting `ios/` target wiring into your native-project pipeline
   (or your `flavorizr`/post-`create` hook) so CI reproduces it.

After that one-time setup, `flutter build ios --no-codesign` (the `ios` job in
`native-build.yml`) compiles the extension on every push.

## Status
- ✅ Dart bridge + payload mapping — unit-tested, ships on every build.
- ✅ Android widget — scripted end-to-end; CI builds it.
- ⚠️ iOS widget — sources ready; needs the one-time Xcode target step above,
  then CI verifies it. (Watch apps / Live Activities are future work on top of
  this same App-Group plumbing.)
