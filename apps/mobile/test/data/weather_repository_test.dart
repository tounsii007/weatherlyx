import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:weatherlyx/core/storage/weather_db.dart';
import 'package:weatherlyx/data/api_client.dart';
import 'package:weatherlyx/data/models/weather.dart';
import 'package:weatherlyx/data/repositories/weather_repository.dart';

import '../helpers/fixtures.dart';

class _MockApi extends Mock implements WeatherlyApi {}

class _MockDb extends Mock implements WeatherDb {}

class _MockConn extends Mock implements Connectivity {}

void main() {
  setUpAll(() {
    registerFallbackValue(const Duration(seconds: 1));
  });

  late _MockApi api;
  late _MockDb db;
  late _MockConn conn;
  late WeatherRepository repo;

  setUp(() {
    api = _MockApi();
    db = _MockDb();
    conn = _MockConn();
    repo = WeatherRepository(api, db, conn);

    when(() => db.placeKey(any(), any(), any())).thenReturn('p:42');
    when(() => db.coordKey(any(), any())).thenReturn('0,0');
    when(() => conn.checkConnectivity()).thenAnswer((_) async => [ConnectivityResult.wifi]);
  });

  group('WeatherRepository.load', () {
    test('returns fresh cache without hitting network', () async {
      final fixture = fixtureWeather();
      when(() => db.readWeather(any())).thenAnswer((_) async => (
            payload: fixture.toJson(),
            fetchedAt: DateTime.now(),
          ));

      final result = await repo.load(placeId: 42);

      expect(result.place.name, fixture.place.name);
      expect(result.meta.stale, false);
      verifyNever(() => api.getWeather(
            placeId: any(named: 'placeId'),
            lat: any(named: 'lat'),
            lon: any(named: 'lon'),
            tempUnit: any(named: 'tempUnit'),
            windUnit: any(named: 'windUnit'),
          ));
    });

    test('falls back to stale cache when offline', () async {
      final fixture = fixtureWeather();
      when(() => db.readWeather(any())).thenAnswer((_) async => (
            payload: fixture.toJson(),
            fetchedAt: DateTime.now().subtract(const Duration(hours: 2)),
          ));
      when(() => conn.checkConnectivity())
          .thenAnswer((_) async => [ConnectivityResult.none]);

      final result = await repo.load(placeId: 42);

      expect(result.meta.stale, true);
      expect(result.meta.ageSeconds, greaterThan(60));
    });

    test('throws WeatherUnavailable when offline and no cache', () async {
      when(() => db.readWeather(any())).thenAnswer((_) async => null);
      when(() => conn.checkConnectivity())
          .thenAnswer((_) async => [ConnectivityResult.none]);

      expect(
        () => repo.load(placeId: 42),
        throwsA(isA<WeatherUnavailable>()),
      );
    });

    test('refetches when cache is stale and network is up', () async {
      final fresh = fixtureWeather(temperature: 28);
      when(() => db.readWeather(any())).thenAnswer((_) async => (
            payload: fixtureWeather(temperature: 10).toJson(),
            fetchedAt: DateTime.now().subtract(const Duration(minutes: 30)),
          ));
      when(() => api.getWeather(
            placeId: any(named: 'placeId'),
            lat: any(named: 'lat'),
            lon: any(named: 'lon'),
            tempUnit: any(named: 'tempUnit'),
            windUnit: any(named: 'windUnit'),
          )).thenAnswer((_) async => fresh);
      when(() => db.putWeather(
            key: any(named: 'key'),
            placeId: any(named: 'placeId'),
            lat: any(named: 'lat'),
            lon: any(named: 'lon'),
            timezone: any(named: 'timezone'),
            payload: any(named: 'payload'),
          )).thenAnswer((_) async {});

      final result = await repo.load(placeId: 42);
      expect(result.current.temperature, 28);
    });

    test('falls back to stale cache when network errors out', () async {
      final cached = fixtureWeather(temperature: 10);
      when(() => db.readWeather(any())).thenAnswer((_) async => (
            payload: cached.toJson(),
            fetchedAt: DateTime.now().subtract(const Duration(minutes: 30)),
          ));
      when(() => api.getWeather(
            placeId: any(named: 'placeId'),
            lat: any(named: 'lat'),
            lon: any(named: 'lon'),
            tempUnit: any(named: 'tempUnit'),
            windUnit: any(named: 'windUnit'),
          )).thenThrow(DioException(
            type: DioExceptionType.connectionError,
            requestOptions: RequestOptions(path: 'weather'),
          ));

      final result = await repo.load(placeId: 42);
      expect(result.current.temperature, 10);
      expect(result.meta.stale, true);
    });

    test('rejects calls without enough info', () {
      expect(() => repo.load(), throwsArgumentError);
    });
  });
}
