import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:sqflite/sqflite.dart';

/// Local database — used as last-good cache so offline launches still show data,
/// and as the favorites/history backing store.
///
/// Migrations are version-numbered; never drop columns destructively.
class WeatherDb {
  WeatherDb._(this._db);
  final Database _db;

  static const _version = 1;

  static Future<WeatherDb> open() async {
    final dir = await getApplicationDocumentsDirectory();
    final path = p.join(dir.path, 'weatherlyx.db');
    final db = await openDatabase(
      path,
      version: _version,
      onCreate: (db, v) async {
        await db.execute('''
          CREATE TABLE weather_cache (
            place_key TEXT PRIMARY KEY,
            place_id INTEGER,
            lat REAL NOT NULL,
            lon REAL NOT NULL,
            timezone TEXT NOT NULL,
            fetched_at INTEGER NOT NULL,
            payload TEXT NOT NULL
          )
        ''');
        await db.execute('CREATE INDEX wx_cache_fetched ON weather_cache(fetched_at DESC)');

        await db.execute('''
          CREATE TABLE favorites (
            place_id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            country TEXT NOT NULL,
            country_code TEXT,
            admin1 TEXT,
            timezone TEXT NOT NULL,
            lat REAL NOT NULL,
            lon REAL NOT NULL,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL
          )
        ''');

        await db.execute('''
          CREATE TABLE recent_searches (
            place_id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            country TEXT NOT NULL,
            timezone TEXT NOT NULL,
            lat REAL NOT NULL,
            lon REAL NOT NULL,
            last_used_at INTEGER NOT NULL
          )
        ''');
      },
    );
    return WeatherDb._(db);
  }

  Future<void> close() => _db.close();

  // ---------- weather cache ----------

  /// Round to 3 decimals so neighbours share the same key (~110m).
  String coordKey(double lat, double lon) =>
      '${lat.toStringAsFixed(3)},${lon.toStringAsFixed(3)}';

  String placeKey(int? placeId, double lat, double lon) =>
      placeId != null && placeId > 0 ? 'p:$placeId' : 'c:${coordKey(lat, lon)}';

  Future<void> putWeather({
    required String key,
    required int? placeId,
    required double lat,
    required double lon,
    required String timezone,
    required Map<String, dynamic> payload,
  }) async {
    await _db.insert(
      'weather_cache',
      {
        'place_key': key,
        'place_id': placeId,
        'lat': lat,
        'lon': lon,
        'timezone': timezone,
        'fetched_at': DateTime.now().millisecondsSinceEpoch,
        'payload': jsonEncode(payload),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<({Map<String, dynamic> payload, DateTime fetchedAt})?> readWeather(String key) async {
    final rows = await _db.query(
      'weather_cache',
      where: 'place_key = ?',
      whereArgs: [key],
      limit: 1,
    );
    if (rows.isEmpty) return null;
    final row = rows.first;
    return (
      payload: jsonDecode(row['payload']! as String) as Map<String, dynamic>,
      fetchedAt: DateTime.fromMillisecondsSinceEpoch(row['fetched_at']! as int),
    );
  }

  Future<void> evictWeatherOlderThan(Duration age) async {
    final cutoff = DateTime.now().subtract(age).millisecondsSinceEpoch;
    await _db.delete('weather_cache', where: 'fetched_at < ?', whereArgs: [cutoff]);
  }

  // ---------- favorites ----------

  Future<List<Map<String, Object?>>> listFavorites() =>
      _db.query('favorites', orderBy: 'sort_order ASC, created_at ASC');

  Future<void> addFavorite(Map<String, Object?> place) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    await _db.insert(
      'favorites',
      {...place, 'created_at': now, 'sort_order': now},
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> removeFavorite(int placeId) =>
      _db.delete('favorites', where: 'place_id = ?', whereArgs: [placeId]);

  // ---------- recent searches ----------

  Future<List<Map<String, Object?>>> listRecent({int limit = 8}) =>
      _db.query('recent_searches', orderBy: 'last_used_at DESC', limit: limit);

  Future<void> markRecent(Map<String, Object?> place) async {
    await _db.insert(
      'recent_searches',
      {...place, 'last_used_at': DateTime.now().millisecondsSinceEpoch},
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }
}

final weatherDbProvider = FutureProvider<WeatherDb>((ref) async {
  final db = await WeatherDb.open();
  ref.onDispose(db.close);
  // Drop entries older than 24h on startup — keeps the file small.
  await db.evictWeatherOlderThan(const Duration(hours: 24));
  return db;
});
