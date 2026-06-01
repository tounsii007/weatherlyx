import 'package:flutter_test/flutter_test.dart';
import 'package:weatherlyx/core/home_widget/home_widget_service.dart';
import 'package:weatherlyx/core/units/units.dart';
import 'package:weatherlyx/data/models/weather.dart';

import '../helpers/fixtures.dart';

/// Records every call the service makes through the [HomeWidgetSink] seam so we
/// can assert on the exact payload + the cross-platform refresh, all on the pure
/// Dart VM (no platform channel, no Flutter binding needed).
class _FakeSink implements HomeWidgetSink {
  final Map<String, Object?> saved = {};
  final List<String> appGroupIds = [];
  int updateCount = 0;
  String? lastIOSName;
  String? lastAndroidName;
  String? lastQualifiedAndroidName;

  @override
  Future<void> setAppGroupId(String groupId) async => appGroupIds.add(groupId);

  @override
  Future<void> saveWidgetData(String key, Object? value) async =>
      saved[key] = value;

  @override
  Future<void> updateWidget({
    String? iOSName,
    String? androidName,
    String? qualifiedAndroidName,
  }) async {
    updateCount++;
    lastIOSName = iOSName;
    lastAndroidName = androidName;
    lastQualifiedAndroidName = qualifiedAndroidName;
  }
}

/// A sink that always blows up — proves the service is truly best-effort.
class _ThrowingSink implements HomeWidgetSink {
  @override
  Future<void> setAppGroupId(String groupId) async =>
      throw StateError('no channel');

  @override
  Future<void> saveWidgetData(String key, Object? value) async =>
      throw StateError('no channel');

  @override
  Future<void> updateWidget({
    String? iOSName,
    String? androidName,
    String? qualifiedAndroidName,
  }) async =>
      throw StateError('no channel');
}

void main() {
  group('HomeWidgetService.buildWidgetPayload', () {
    test('maps a WeatherResponse to the metric payload', () {
      final weather = fixtureWeather(
        name: 'Tunis',
        country: 'Tunisia',
        temperature: 24.3, // rounds to 24°C
        condition: 'clear-day',
      );

      final payload = HomeWidgetService.buildWidgetPayload(weather);

      // Location.
      expect(payload['place'], 'Tunis');
      expect(payload['country'], 'Tunisia');
      // Current conditions (metric, whole degrees).
      expect(payload['temp'], 24);
      expect(payload['tempDisplay'], '24°');
      expect(payload['tempUnit'], '°C');
      expect(payload['condition'], 'clear-day');
      expect(payload['isDay'], true);
      // Today's range — fixture daily[0] is 18.0 / 26.0 °C.
      expect(payload['tempHigh'], 26);
      expect(payload['tempLow'], 18);
      expect(payload['highDisplay'], '26°');
      expect(payload['lowDisplay'], '18°');
      // Freshness carries the observation instant in epoch millis.
      expect(
        payload['observedAtMs'],
        weather.current.observedAt.millisecondsSinceEpoch,
      );
      // Every value must be a channel-safe primitive (String/num/bool).
      for (final v in payload.values) {
        expect(
          v is String || v is num || v is bool,
          isTrue,
          reason: 'payload values must be platform-channel primitives',
        );
      }
    });

    test('honours the imperial unit preference for displayed values', () {
      final weather = fixtureWeather(temperature: 24.3);

      final payload = HomeWidgetService.buildWidgetPayload(
        weather,
        units: UnitPrefs.imperial,
      );

      // 24.3°C -> 75.74°F -> 76; 26°C -> 79°F; 18°C -> 64°F.
      expect(payload['temp'], 76);
      expect(payload['tempDisplay'], '76°');
      expect(payload['tempUnit'], '°F');
      expect(payload['tempHigh'], 79);
      expect(payload['tempLow'], 64);
      expect(payload['highDisplay'], '79°');
      expect(payload['lowDisplay'], '64°');
    });

    test('falls back to em-dash when there is no daily range', () {
      final weather = fixtureWeather();
      final noDaily = WeatherResponse(
        locale: weather.locale,
        place: weather.place,
        current: weather.current,
        hourly: weather.hourly,
        daily: const [], // no "today" -> hi/lo unknown
        minutely: weather.minutely,
        airQuality: weather.airQuality,
        alerts: weather.alerts,
        meta: weather.meta,
      );

      final payload = HomeWidgetService.buildWidgetPayload(noDaily);

      expect(payload['tempHigh'], isNull);
      expect(payload['tempLow'], isNull);
      expect(payload['highDisplay'], '—');
      expect(payload['lowDisplay'], '—');
    });
  });

  group('HomeWidgetService.update', () {
    test('writes the whole payload and refreshes both platforms', () async {
      final sink = _FakeSink();
      final service = HomeWidgetService(sink: sink);
      final weather = fixtureWeather(temperature: 24.3);

      final ok = await service.update(weather);

      expect(ok, isTrue);
      // App group is scoped before writing.
      expect(sink.appGroupIds, contains(HomeWidgetService.appGroupId));
      // The saved data matches the pure mapping for every stable key. We drop
      // `updatedAtMs` from the equality (it's a wall-clock `now()` captured per
      // call, so two builds milliseconds apart legitimately differ) and assert
      // its presence/shape separately.
      final expected = HomeWidgetService.buildWidgetPayload(weather)
        ..remove('updatedAtMs');
      final actual = Map<String, Object?>.from(sink.saved)..remove('updatedAtMs');
      expect(actual, expected);
      expect(sink.saved['updatedAtMs'], isA<int>());
      // Both platforms asked to re-render, with the registered widget names.
      expect(sink.updateCount, 1);
      expect(sink.lastIOSName, HomeWidgetService.iOSWidgetName);
      expect(sink.lastAndroidName, HomeWidgetService.androidWidgetName);
      expect(
        sink.lastQualifiedAndroidName,
        HomeWidgetService.qualifiedAndroidName,
      );
    });

    test('passes the unit preference through to the saved values', () async {
      final sink = _FakeSink();
      final service = HomeWidgetService(sink: sink);

      await service.update(
        fixtureWeather(temperature: 24.3),
        units: UnitPrefs.imperial,
      );

      expect(sink.saved['tempUnit'], '°F');
      expect(sink.saved['temp'], 76);
    });

    test('never throws and reports failure when the channel errors', () async {
      final service = HomeWidgetService(sink: _ThrowingSink());

      // Must complete without throwing, returning false.
      expect(await service.update(fixtureWeather()), isFalse);
    });
  });
}
