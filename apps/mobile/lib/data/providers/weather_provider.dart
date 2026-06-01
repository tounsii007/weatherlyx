import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

import '../../core/home_widget/home_widget_service.dart';
import '../../core/units/units_controller.dart';
import '../models/weather.dart';
import '../repositories/weather_repository.dart';

/// Single shared [HomeWidgetService] for pushing fresh weather to the native
/// home-screen tiles. Provider-scoped so tests can override it with a fake sink.
final homeWidgetServiceProvider =
    Provider<HomeWidgetService>((ref) => HomeWidgetService());

class GeoCoord {
  final double lat;
  final double lon;
  const GeoCoord(this.lat, this.lon);

  @override
  bool operator ==(Object other) =>
      other is GeoCoord && other.lat == lat && other.lon == lon;

  @override
  int get hashCode => Object.hash(lat, lon);
}

final currentLocationProvider = FutureProvider<GeoCoord?>((ref) async {
  final perm = await Geolocator.checkPermission();
  if (perm == LocationPermission.denied) {
    final r = await Geolocator.requestPermission();
    if (r == LocationPermission.denied || r == LocationPermission.deniedForever) {
      return null;
    }
  }
  final pos = await Geolocator.getCurrentPosition(
    locationSettings: const LocationSettings(
      accuracy: LocationAccuracy.medium,
      distanceFilter: 100,
    ),
  );
  return GeoCoord(pos.latitude, pos.longitude);
});

final weatherForCoordsProvider =
    FutureProvider.family<WeatherResponse, GeoCoord>((ref, c) async {
  final repo = await ref.watch(weatherRepositoryProvider.future);
  // Pass the chosen units to the backend (it currently returns metric and the
  // client reformats, so this is harmless / future-proof). Read — not watch —
  // so toggling a unit reformats the existing payload instantly instead of
  // forcing a network refetch.
  final units = ref.read(unitsControllerProvider);
  final weather = await repo.load(
    lat: c.lat,
    lon: c.lon,
    tempUnit: units.temperature.id,
    windUnit: units.wind.id,
  );
  // Current location IS the user's primary place — mirror the freshly loaded
  // forecast onto the native home-screen widgets. Fire-and-forget + best-effort
  // (the service swallows all errors) so a widget hiccup never blocks the UI.
  unawaited(ref.read(homeWidgetServiceProvider).update(weather, units: units));
  return weather;
});

final weatherForPlaceProvider =
    FutureProvider.family<WeatherResponse, int>((ref, placeId) async {
  final repo = await ref.watch(weatherRepositoryProvider.future);
  final units = ref.read(unitsControllerProvider);
  return repo.load(
    placeId: placeId,
    tempUnit: units.temperature.id,
    windUnit: units.wind.id,
  );
});
