import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:home_widget/home_widget.dart';

import '../../data/models/weather.dart';
import '../units/units.dart';

/// Native home-screen widget bridge.
///
/// Pushes the small slice of the current [WeatherResponse] that the iOS
/// WidgetKit / Android Glance tiles render (place, temp, condition, hi/lo,
/// updated-at, units) into the storage shared between the Flutter app and the
/// native widget extensions, then asks both platforms to re-render.
///
/// The actual `package:home_widget` calls are funnelled through a thin
/// [HomeWidgetSink] so the mapping logic is testable on the Dart VM without a
/// platform channel — production wiring uses the real plugin via
/// [PluginHomeWidgetSink]; tests inject a fake.
///
/// EVERYTHING here is best-effort: on a platform without widget support (web,
/// desktop) or when the channel is unavailable, calls quietly no-op. The
/// service never throws into the caller, so weather loading is unaffected.
class HomeWidgetService {
  HomeWidgetService({HomeWidgetSink? sink})
      : _sink = sink ?? const PluginHomeWidgetSink();

  final HomeWidgetSink _sink;

  /// App Group / shared-prefs scope. MUST match:
  ///   • the iOS App Group entitlement on BOTH the Runner and the widget
  ///     extension targets (see native_widgets/README.md), and
  ///   • `BackgroundRefresh._widgetGroup` (the workmanager refresh path writes
  ///     the same keys), so the two writers stay in lockstep.
  static const appGroupId = 'group.com.weatherlyx.widget';

  /// Registered widget names. `iOSName` is the WidgetKit `kind` string; the
  /// Android name is the AppWidgetProvider's simple class name. Mirrors the
  /// names used by `BackgroundRefresh` and the native templates.
  static const iOSWidgetName = 'WeatherlyXWidget';
  static const androidWidgetName = 'WeatherlyXWidgetProvider';

  /// Fully-qualified Android receiver — required by `home_widget` when the
  /// provider lives outside the default `<applicationId>` package (our template
  /// ships it under `com.weatherlyx.widget`). `updateWidget` prefers this over
  /// [androidWidgetName] when both are given.
  static const qualifiedAndroidName =
      'com.weatherlyx.widget.WeatherlyXWidgetProvider';

  /// Builds the flat key/value payload the native widgets consume from a
  /// weather response, honouring the user's [units] for every displayed value.
  ///
  /// Pure + side-effect free so it can be asserted on directly in a unit test.
  /// Values are a mix of:
  ///   • pre-formatted display strings (`tempDisplay`, `highDisplay`, …) so the
  ///     native layer can stay "dumb" and just paint text, and
  ///   • raw numbers (`temp`, `tempHigh`, …) for any native formatting/theming
  ///     that wants the underlying value.
  static Map<String, Object?> buildWidgetPayload(
    WeatherResponse weather, {
    UnitPrefs units = UnitPrefs.metric,
  }) {
    final current = weather.current;
    final today = weather.daily.isNotEmpty ? weather.daily.first : null;
    final unitSymbol = tempUnitSymbol(units); // '°C' | '°F'

    final tempInt = tempValue(current.temperature, units);
    final highInt = today != null ? tempValue(today.temperatureMax, units) : null;
    final lowInt = today != null ? tempValue(today.temperatureMin, units) : null;
    final feelsInt = tempValue(current.feelsLike, units);

    return <String, Object?>{
      // Location.
      'place': weather.place.name,
      'country': weather.place.country,
      // Current conditions.
      'temp': tempInt,
      'tempDisplay': '$tempInt°',
      'tempUnit': unitSymbol,
      'feelsLike': feelsInt,
      'feelsLikeDisplay': '$feelsInt°',
      'condition': current.condition,
      'isDay': current.isDay,
      // Today's range. Display strings collapse to '—' when absent so the
      // native side never has to branch on null.
      'tempHigh': highInt,
      'tempLow': lowInt,
      'highDisplay': highInt != null ? '$highInt°' : '—',
      'lowDisplay': lowInt != null ? '$lowInt°' : '—',
      // Freshness — native renders a relative "updated 5m ago" from this.
      'observedAtMs': current.observedAt.millisecondsSinceEpoch,
      'updatedAtMs': DateTime.now().millisecondsSinceEpoch,
    };
  }

  /// Writes [weather] into widget storage and refreshes both platforms.
  ///
  /// Best-effort: returns `true` when the update pipeline ran to completion,
  /// `false` if anything went wrong (no widget support, channel error, …). Never
  /// throws — safe to fire-and-forget from the weather load path.
  Future<bool> update(
    WeatherResponse weather, {
    UnitPrefs units = UnitPrefs.metric,
  }) async {
    if (kIsWeb) return false; // No home-screen widgets on web.
    try {
      await _sink.setAppGroupId(appGroupId);
      final payload = buildWidgetPayload(weather, units: units);
      for (final entry in payload.entries) {
        await _sink.saveWidgetData(entry.key, entry.value);
      }
      await _sink.updateWidget(
        iOSName: iOSWidgetName,
        androidName: androidWidgetName,
        qualifiedAndroidName: qualifiedAndroidName,
      );
      return true;
    } catch (_) {
      // Best-effort — a failed widget refresh must never disturb the app.
      return false;
    }
  }
}

/// Seam over the static `package:home_widget` API.
///
/// Lets [HomeWidgetService] be exercised without a platform channel: production
/// uses [PluginHomeWidgetSink]; tests inject a fake recording the calls.
abstract class HomeWidgetSink {
  Future<void> setAppGroupId(String groupId);
  Future<void> saveWidgetData(String key, Object? value);
  Future<void> updateWidget({
    String? iOSName,
    String? androidName,
    String? qualifiedAndroidName,
  });
}

/// Default [HomeWidgetSink] delegating to the real plugin.
class PluginHomeWidgetSink implements HomeWidgetSink {
  const PluginHomeWidgetSink();

  @override
  Future<void> setAppGroupId(String groupId) =>
      HomeWidget.setAppGroupId(groupId);

  @override
  Future<void> saveWidgetData(String key, Object? value) =>
      HomeWidget.saveWidgetData<Object?>(key, value);

  @override
  Future<void> updateWidget({
    String? iOSName,
    String? androidName,
    String? qualifiedAndroidName,
  }) =>
      HomeWidget.updateWidget(
        iOSName: iOSName,
        androidName: androidName,
        qualifiedAndroidName: qualifiedAndroidName,
      );
}

/// Registers the interactivity / background-refresh callback with the plugin.
///
/// Call once from app bootstrap (before `runApp`). When the user taps an
/// interactive element on the widget — or the OS asks the widget to refresh —
/// the plugin spins up a background isolate and invokes
/// [homeWidgetBackgroundCallback]. No-op on web / unsupported platforms.
Future<void> registerHomeWidget() async {
  if (kIsWeb) return;
  try {
    await HomeWidget.setAppGroupId(HomeWidgetService.appGroupId);
    await HomeWidget.registerInteractivityCallback(homeWidgetBackgroundCallback);
  } catch (_) {
    // Plugin unavailable on this platform — widgets simply won't update.
  }
}

/// Background entry-point invoked by the OS / plugin for interactive widget
/// actions and refresh requests.
///
/// Runs in a fresh isolate, so it must be a top-level (or static) function and
/// annotated `vm:entry-point` to survive tree-shaking in release builds. We keep
/// it deliberately tiny — the heavy "fetch + persist + repaint" refresh lives in
/// `BackgroundRefresh` (workmanager). Here we just nudge the tiles to re-read
/// whatever is already in shared storage (e.g. after a "refresh" tap), which is
/// cheap and never touches the network.
@pragma('vm:entry-point')
Future<void> homeWidgetBackgroundCallback(Uri? uri) async {
  try {
    await HomeWidget.setAppGroupId(HomeWidgetService.appGroupId);
    await HomeWidget.updateWidget(
      iOSName: HomeWidgetService.iOSWidgetName,
      androidName: HomeWidgetService.androidWidgetName,
      qualifiedAndroidName: HomeWidgetService.qualifiedAndroidName,
    );
  } catch (_) {
    // Best-effort background refresh.
  }
}
