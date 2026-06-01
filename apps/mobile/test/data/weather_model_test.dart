import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:weatherlyx/data/models/weather.dart';

import '../helpers/fixtures.dart';

void main() {
  group('WeatherResponse', () {
    test('round-trips through toJson / fromJson without loss', () {
      final original = fixtureWeather();
      final encoded = jsonEncode(original.toJson());
      final decoded = WeatherResponse.fromJson(jsonDecode(encoded) as Map<String, dynamic>);

      expect(decoded.place.name, original.place.name);
      expect(decoded.place.timezone, original.place.timezone);
      expect(decoded.current.temperature, original.current.temperature);
      expect(decoded.hourly.length, original.hourly.length);
      expect(decoded.daily.length, original.daily.length);
      expect(decoded.meta.source, original.meta.source);
    });

    test('HourlyPoint carries pressure through fromJson / toJson', () {
      final original = fixtureWeather();
      final encoded = jsonEncode(original.toJson());
      final decoded =
          WeatherResponse.fromJson(jsonDecode(encoded) as Map<String, dynamic>);
      // Fixture seeds a rising pressure series; the field must survive the
      // round-trip (parsed from j['pressure'], emitted in toJson).
      expect(decoded.hourly.first.pressure, original.hourly.first.pressure);
      expect(decoded.hourly.first.pressure, isNotNull);
    });

    test('HourlyPoint.pressure tolerates an absent field', () {
      final json = {
        'time': '2026-01-01T00:00:00Z',
        'temperature': 10.0,
        'condition': 'clear-day',
        'icon': 'sun',
        'isDay': true,
      };
      final h = HourlyPoint.fromJson(json);
      expect(h.pressure, isNull);
    });

    test('copyWith on meta preserves rest of payload', () {
      final w = fixtureWeather();
      final aged = w.copyWith(meta: w.meta.copyWith(ageSeconds: 9999, stale: true));
      expect(aged.meta.ageSeconds, 9999);
      expect(aged.meta.stale, true);
      expect(aged.current.temperature, w.current.temperature);
    });

    test('handles nullable fields gracefully', () {
      final json = {
        'locale': 'en',
        'place': {
          'id': 1, 'name': 'X', 'country': 'X', 'countryCode': 'XX',
          'admin1': null, 'timezone': 'UTC', 'lat': 0.0, 'lon': 0.0,
        },
        'current': {
          'observedAt': '2026-01-01T00:00:00Z',
          'temperature': 0.0, 'feelsLike': 0.0, 'humidity': 50.0,
          'pressure': null, 'dewPoint': null, 'visibilityKm': null,
          'uvIndex': null, 'cloudCover': null, 'windSpeed': null,
          'windGust': null, 'windDirection': null,
          'precipitationMm': null, 'snowMm': null,
          'condition': 'unknown', 'icon': 'circle-help', 'isDay': true,
        },
        'hourly': <Map<String, dynamic>>[],
        'daily': <Map<String, dynamic>>[],
        'meta': {'source': 'x', 'ageSeconds': 0, 'stale': false, 'fallbackChain': <String>[]},
      };
      final w = WeatherResponse.fromJson(json);
      expect(w.current.pressure, isNull);
      expect(w.current.windDirection, isNull);
    });
  });
}
