import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'notification_prefs.dart';

/// NotificationPrefsController — persisted push-notification preferences.
///
/// Mirrors [UnitsController]: the toggles + quiet-hours window are stored in
/// SharedPreferences under `notify.*` keys so they survive cold restarts. The
/// initial state is the historical default (severe-weather only); persisted
/// values are read asynchronously and applied once available.
///
/// The push subscription is (re)sent to the backend whenever these change so a
/// preference edit takes effect on the next token registration — see
/// `PushSubscriptionHandle`, which reads `toTypes()` + the quiet-hours bounds.
class NotificationPrefsController extends StateNotifier<NotificationPrefs> {
  NotificationPrefsController() : super(const NotificationPrefs()) {
    _hydrate();
  }

  static const _kSevere = 'notify.severe';
  static const _kDaily = 'notify.daily';
  static const _kRain = 'notify.rain';
  static const _kTempSwing = 'notify.tempswing';
  static const _kQuietFrom = 'notify.quietFrom';
  static const _kQuietTo = 'notify.quietTo';

  Future<void> _hydrate() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      state = NotificationPrefs(
        severe: prefs.getBool(_kSevere) ?? true,
        daily: prefs.getBool(_kDaily) ?? false,
        rain: prefs.getBool(_kRain) ?? false,
        tempSwing: prefs.getBool(_kTempSwing) ?? false,
        quietFrom: prefs.getInt(_kQuietFrom),
        quietTo: prefs.getInt(_kQuietTo),
      );
    } catch (_) {
      // Storage unavailable — keep the severe-only default.
    }
  }

  Future<void> _persist(NotificationPrefs next) async {
    state = next;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_kSevere, next.severe);
      await prefs.setBool(_kDaily, next.daily);
      await prefs.setBool(_kRain, next.rain);
      await prefs.setBool(_kTempSwing, next.tempSwing);
      if (next.quietFrom != null) {
        await prefs.setInt(_kQuietFrom, next.quietFrom!);
      } else {
        await prefs.remove(_kQuietFrom);
      }
      if (next.quietTo != null) {
        await prefs.setInt(_kQuietTo, next.quietTo!);
      } else {
        await prefs.remove(_kQuietTo);
      }
    } catch (_) {/* best-effort */}
  }

  Future<void> setSevere(bool v) => _persist(state.copyWith(severe: v));
  Future<void> setDaily(bool v) => _persist(state.copyWith(daily: v));
  Future<void> setRain(bool v) => _persist(state.copyWith(rain: v));
  Future<void> setTempSwing(bool v) => _persist(state.copyWith(tempSwing: v));

  /// Enable quiet hours with the given local-hour window (0–23).
  Future<void> setQuietHours(int from, int to) =>
      _persist(state.copyWith(quietFrom: from, quietTo: to));

  /// Disable quiet hours entirely.
  Future<void> clearQuietHours() =>
      _persist(state.copyWith(clearQuiet: true));
}

final notificationPrefsControllerProvider =
    StateNotifierProvider<NotificationPrefsController, NotificationPrefs>(
  (ref) => NotificationPrefsController(),
);
