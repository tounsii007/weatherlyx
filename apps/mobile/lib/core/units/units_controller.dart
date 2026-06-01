import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'units.dart';

/// UnitsController — persisted display-unit preferences.
///
/// Mirrors [ThemeController] / [LocaleController]: the four fields
/// (temperature, wind, precipitation, pressure) are stored in
/// SharedPreferences under `units.*` keys so they survive cold restarts. The
/// initial state is metric (the backend's native units); the persisted values
/// are read asynchronously and applied once available — no flash, since the
/// formatters fall back to metric while loading.
class UnitsController extends StateNotifier<UnitPrefs> {
  UnitsController() : super(UnitPrefs.metric) {
    _hydrate();
  }

  static const _kTemp = 'units.temperature';
  static const _kWind = 'units.wind';
  static const _kPrecip = 'units.precipitation';
  static const _kPressure = 'units.pressure';

  Future<void> _hydrate() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      state = UnitPrefs(
        temperature: TempUnit.fromId(prefs.getString(_kTemp)),
        wind: WindUnit.fromId(prefs.getString(_kWind)),
        precipitation: PrecipUnit.fromId(prefs.getString(_kPrecip)),
        pressure: PressureUnit.fromId(prefs.getString(_kPressure)),
      );
    } catch (_) {
      // Storage unavailable — keep the metric default.
    }
  }

  Future<void> _persist(UnitPrefs next) async {
    state = next;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_kTemp, next.temperature.id);
      await prefs.setString(_kWind, next.wind.id);
      await prefs.setString(_kPrecip, next.precipitation.id);
      await prefs.setString(_kPressure, next.pressure.id);
    } catch (_) {/* best-effort */}
  }

  Future<void> setTemperature(TempUnit u) =>
      _persist(state.copyWith(temperature: u));

  Future<void> setWind(WindUnit u) => _persist(state.copyWith(wind: u));

  Future<void> setPrecipitation(PrecipUnit u) =>
      _persist(state.copyWith(precipitation: u));

  Future<void> setPressure(PressureUnit u) =>
      _persist(state.copyWith(pressure: u));

  /// Apply a whole preset (Metric / Imperial quick-set in settings).
  Future<void> setAll(UnitPrefs prefs) => _persist(prefs);
}

final unitsControllerProvider =
    StateNotifierProvider<UnitsController, UnitPrefs>(
  (ref) => UnitsController(),
);
