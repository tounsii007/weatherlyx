import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// ThemeController — persisted light/dark/system preference.
///
/// Stores the preferred mode in SharedPreferences under `theme.mode` so it
/// survives cold restarts.  The initial read is async; while loading, the
/// app uses `ThemeMode.system` (the previous static default), then upgrades
/// to the persisted value once available — no flash because both initial
/// states use the same scaffold colour.
class ThemeController extends StateNotifier<ThemeMode> {
  ThemeController() : super(ThemeMode.system) {
    _hydrate();
  }

  static const _prefKey = 'theme.mode';

  Future<void> _hydrate() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_prefKey);
      if (raw == null) return;
      switch (raw) {
        case 'light': state = ThemeMode.light; break;
        case 'dark':  state = ThemeMode.dark;  break;
        case 'system':
        default:      state = ThemeMode.system;
      }
    } catch (_) {
      // Storage unavailable — keep the system default.
    }
  }

  /// Persist + apply the new mode.
  Future<void> set(ThemeMode mode) async {
    state = mode;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_prefKey, mode.name);
    } catch (_) {/* best-effort */}
  }
}

final themeControllerProvider =
    StateNotifierProvider<ThemeController, ThemeMode>((ref) => ThemeController());
