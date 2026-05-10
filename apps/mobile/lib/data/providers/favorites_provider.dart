import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/storage/weather_db.dart';
import '../models/weather.dart';

/// AsyncNotifier wrapping the sqflite favorites table. Persistent across launches,
/// drives the Compare screen and (later) the Favorites tab.
class FavoritesNotifier extends AsyncNotifier<List<PlaceSuggestion>> {
  late final WeatherDb _db;

  @override
  Future<List<PlaceSuggestion>> build() async {
    _db = await ref.watch(weatherDbProvider.future);
    return _load();
  }

  Future<List<PlaceSuggestion>> _load() async {
    final rows = await _db.listFavorites();
    return rows.map(_rowToPlace).toList(growable: false);
  }

  Future<void> add(PlaceSuggestion p) async {
    state = const AsyncLoading();
    await _db.addFavorite({
      'place_id': p.id,
      'name': p.name,
      'country': p.country,
      'country_code': p.countryCode,
      'admin1': p.admin1,
      'timezone': p.timezone,
      'lat': p.lat,
      'lon': p.lon,
    });
    state = AsyncData(await _load());
  }

  Future<void> remove(int placeId) async {
    state = const AsyncLoading();
    await _db.removeFavorite(placeId);
    state = AsyncData(await _load());
  }

  PlaceSuggestion _rowToPlace(Map<String, Object?> row) => PlaceSuggestion(
        id: row['place_id']! as int,
        name: row['name']! as String,
        asciiName: row['name']! as String,
        countryCode: (row['country_code'] as String?) ?? '',
        country: row['country']! as String,
        admin1: row['admin1'] as String?,
        population: null,
        timezone: row['timezone']! as String,
        lat: (row['lat']! as num).toDouble(),
        lon: (row['lon']! as num).toDouble(),
        distanceKm: null,
      );
}

final favoritesProvider =
    AsyncNotifierProvider<FavoritesNotifier, List<PlaceSuggestion>>(FavoritesNotifier.new);
