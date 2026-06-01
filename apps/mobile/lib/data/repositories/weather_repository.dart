import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/storage/weather_db.dart';
import '../api_client.dart';
import '../models/weather.dart';

/// Network + cache aware weather lookup.
///
/// Strategy:
///  - HIT (fresh):   serve cache, no network call
///  - HIT (stale):   serve cache immediately, kick off background refresh, never throws
///  - MISS:          go to network; on failure, return last-good cache with `stale=true`
///  - OFFLINE:       return last-good cache; if none, throw [WeatherUnavailable]
///
/// Cache TTL is short (5 min for current, hourly is bundled together) — when network
/// is up the user is always within minutes of fresh data; when offline they get the
/// most recent snapshot they ever fetched for that place.
class WeatherRepository {
  WeatherRepository(this._api, this._db, this._connectivity);

  final WeatherlyApi _api;
  final WeatherDb _db;
  final Connectivity _connectivity;

  static const _freshFor = Duration(minutes: 5);

  Future<WeatherResponse> load({
    int? placeId,
    double? lat,
    double? lon,
    bool forceRefresh = false,
    String tempUnit = 'c',
    String windUnit = 'kmh',
  }) async {
    if (placeId == null && (lat == null || lon == null)) {
      throw ArgumentError('placeId or (lat,lon) required');
    }
    final key = _db.placeKey(placeId, lat ?? 0, lon ?? 0);
    final cached = await _db.readWeather(key);

    if (!forceRefresh && cached != null) {
      final age = DateTime.now().difference(cached.fetchedAt);
      if (age <= _freshFor) {
        return _hydrate(cached.payload, ageSeconds: age.inSeconds, stale: false);
      }
    }

    if (await _isOffline()) {
      if (cached != null) {
        final age = DateTime.now().difference(cached.fetchedAt);
        return _hydrate(cached.payload, ageSeconds: age.inSeconds, stale: true);
      }
      throw const WeatherUnavailable('offline-and-no-cache');
    }

    try {
      final fresh = await _api.getWeather(
        placeId: placeId,
        lat: lat,
        lon: lon,
        tempUnit: tempUnit,
        windUnit: windUnit,
      );
      await _db.putWeather(
        key: key,
        placeId: fresh.place.id,
        lat: fresh.place.lat,
        lon: fresh.place.lon,
        timezone: fresh.place.timezone,
        payload: fresh.toJson(),
      );
      return fresh;
    } on DioException catch (e) {
      // Network came back as no-route or 5xx; serve cache if we have it.
      if (cached != null) {
        final age = DateTime.now().difference(cached.fetchedAt);
        return _hydrate(cached.payload, ageSeconds: age.inSeconds, stale: true);
      }
      throw WeatherUnavailable('network: ${e.type.name}');
    }
  }

  /// Kicks off a refresh in the background, swallowing failures. Use after a HIT to
  /// keep cache warm without blocking UI.
  Future<void> refreshInBackground({
    int? placeId,
    double? lat,
    double? lon,
    String tempUnit = 'c',
    String windUnit = 'kmh',
  }) async {
    try {
      await load(
        placeId: placeId,
        lat: lat,
        lon: lon,
        forceRefresh: true,
        tempUnit: tempUnit,
        windUnit: windUnit,
      );
    } catch (_) {/* best-effort */}
  }

  Future<bool> _isOffline() async {
    final results = await _connectivity.checkConnectivity();
    return results.every((r) => r == ConnectivityResult.none);
  }

  WeatherResponse _hydrate(Map<String, dynamic> json, {required int ageSeconds, required bool stale}) {
    final w = WeatherResponse.fromJson(json);
    return w.copyWith(meta: w.meta.copyWith(ageSeconds: ageSeconds, stale: stale));
  }
}

class WeatherUnavailable implements Exception {
  const WeatherUnavailable(this.reason);
  final String reason;
  @override
  String toString() => 'WeatherUnavailable($reason)';
}

final weatherRepositoryProvider = FutureProvider<WeatherRepository>((ref) async {
  final db = await ref.watch(weatherDbProvider.future);
  return WeatherRepository(ref.read(apiProvider), db, Connectivity());
});
