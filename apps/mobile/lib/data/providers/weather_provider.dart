import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

import '../../core/units/units_controller.dart';
import '../models/weather.dart';
import '../repositories/weather_repository.dart';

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
  return repo.load(
    lat: c.lat,
    lon: c.lon,
    tempUnit: units.temperature.id,
    windUnit: units.wind.id,
  );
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
