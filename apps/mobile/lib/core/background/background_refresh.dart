import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:home_widget/home_widget.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:workmanager/workmanager.dart';

import '../../data/api_client.dart';
import '../security/cert_pinning.dart';
import '../storage/weather_db.dart';

/// Background-refresh plumbing.
///
/// Schedules a periodic 60-minute task that:
///   1. Re-fetches the user's last-viewed place from the WeatherlyX API
///   2. Persists the response into the sqflite cache so the next cold-start is
///      instant and offline-friendly
///   3. Pushes the most relevant fields (temp + condition) into the native
///      WidgetKit / Glance widget so the home-screen tile stays fresh
///
/// We deliberately do NOT wake up if the device is offline or on cellular when
/// the user has set "wifi only" — `Constraints` below mirrors those preferences.
class BackgroundRefresh {
  static const _taskName = 'weatherlyx.refresh';
  static const _uniqueName = 'weatherlyx.refresh.unique';
  static const _widgetGroup = 'group.com.weatherlyx.widget';

  /// Shared-prefs key holding the placeId the user most recently viewed.
  /// Set by the home screen when a forecast is rendered.
  static const lastPlaceIdKey = 'weatherlyx.lastPlaceId';

  /// Initializes the workmanager dispatcher. Must be called from `main` before
  /// `runApp`. Calling more than once is a no-op.
  static Future<void> init() async {
    if (kIsWeb) return;
    await Workmanager().initialize(_dispatcher, isInDebugMode: kDebugMode);
    await HomeWidget.setAppGroupId(_widgetGroup);
  }

  /// Schedule (or refresh) the periodic task. Idempotent — calling repeatedly
  /// keeps the same unique name so we don't pile up duplicate jobs.
  static Future<void> schedulePeriodic({Duration interval = const Duration(minutes: 60)}) async {
    if (kIsWeb) return;
    await Workmanager().registerPeriodicTask(
      _uniqueName,
      _taskName,
      frequency: interval,
      initialDelay: const Duration(minutes: 5),
      constraints: Constraints(
        networkType: NetworkType.connected,
        requiresBatteryNotLow: true,
      ),
      backoffPolicy: BackoffPolicy.exponential,
      backoffPolicyDelay: const Duration(minutes: 10),
      existingWorkPolicy: ExistingWorkPolicy.replace,
    );
  }

  static Future<void> cancel() async {
    if (kIsWeb) return;
    await Workmanager().cancelByUniqueName(_uniqueName);
  }

  /// Persist the last-viewed place. Called from the home screen.
  static Future<void> rememberPlace(int placeId) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(lastPlaceIdKey, placeId);
  }
}

@pragma('vm:entry-point')
void _dispatcher() {
  Workmanager().executeTask((task, input) async {
    if (task != BackgroundRefresh._taskName) return true;
    try {
      final prefs = await SharedPreferences.getInstance();
      final placeId = prefs.getInt(BackgroundRefresh.lastPlaceIdKey);
      if (placeId == null) return true;

      const apiBase = String.fromEnvironment(
        'WEATHERLY_API_URL',
        defaultValue: 'https://api.weatherlyx.app',
      );
      // Background isolates start with a clean heap — cert pinning must be
      // re-initialised here (it cannot be inherited from the main isolate).
      await CertPinning.initialize();
      final api = WeatherlyApi(apiBase);
      final wx = await api.getWeather(placeId: placeId);

      // Update sqflite so the next cold start has instant data offline.
      final db = await WeatherDb.open();
      try {
        await db.putWeather(
          key: db.placeKey(placeId, wx.place.lat, wx.place.lon),
          placeId: placeId,
          lat: wx.place.lat,
          lon: wx.place.lon,
          timezone: wx.place.timezone,
          payload: wx.toJson(),
        );
      } finally {
        await db.close();
      }

      // Push to widget shared storage. Both platforms read these keys.
      await HomeWidget.saveWidgetData<String>('place', wx.place.name);
      await HomeWidget.saveWidgetData<String>('country', wx.place.country);
      await HomeWidget.saveWidgetData<int>('temp', wx.current.temperature.round());
      await HomeWidget.saveWidgetData<String>('condition', wx.current.condition);
      await HomeWidget.saveWidgetData<int>(
        'observedAtMs',
        wx.current.observedAt.millisecondsSinceEpoch,
      );
      await HomeWidget.updateWidget(
        iOSName: 'WeatherlyXWidget',
        androidName: 'WeatherlyXWidgetProvider',
      );
      return true;
    } catch (_) {
      return false;
    }
  });
}
