import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/messaging/push_service.dart';
import '../core/notifications/notification_prefs.dart';
import '../core/notifications/notification_prefs_controller.dart';
import '../data/api_client.dart';

/// Bridges PushService and the backend. Lifecycle:
///   1. asks the OS for permission + initializes channels
///   2. fetches the FCM token
///   3. POSTs it to backend `/me/push/subscribe` with the user's notification
///      preferences (types[] + quiet hours)
///   4. listens for token rotation and re-registers
///
/// [readPrefs] supplies the current [NotificationPrefs] at send time so a
/// preference edit in Settings is reflected on the next registration. Calling
/// [resync] re-sends the latest token with the current prefs — settings uses
/// this to push a change immediately rather than waiting for token rotation.
class PushSubscriptionHandle {
  PushSubscriptionHandle(this._push, this._api, {NotificationPrefs Function()? readPrefs})
      : _readPrefs = readPrefs ?? (() => const NotificationPrefs());
  final PushService _push;
  final WeatherlyApi _api;
  final NotificationPrefs Function() _readPrefs;
  StreamSubscription<String>? _sub;
  String? _lastToken;

  Future<void> start() async {
    await _push.initialize();
    final token = await _push.currentToken();
    if (token != null) {
      _lastToken = token;
      await _safeRegister(token);
    }
    _sub = _push.tokenChanges().listen((t) {
      _lastToken = t;
      _safeRegister(t);
    });
  }

  /// Re-register the last known token with the current preferences. No-op until
  /// a token has been obtained. Best-effort, like the initial registration.
  Future<void> resync() async {
    final token = _lastToken;
    if (token == null) return;
    await _safeRegister(token);
  }

  Future<void> stop() async {
    await _sub?.cancel();
    _sub = null;
  }

  Future<void> _safeRegister(String token) async {
    final prefs = _readPrefs();
    try {
      await _api.registerPushSubscription(
        token: token,
        platform: _push.platform,
        types: prefs.toTypes(),
        quietFrom: prefs.quietFrom,
        quietTo: prefs.quietTo,
      );
    } catch (_) {
      // Backend may be down or user is anon — not fatal. We'll retry on next token rotation.
    }
  }
}

/// Retained handle so the app can `start()` it once and Settings can call
/// `resync()` after a preference edit. Reads the live [NotificationPrefs] at
/// each registration, so toggles take effect on the next sync without rebuilds.
final pushSubscriptionHandleProvider = Provider<PushSubscriptionHandle>((ref) {
  return PushSubscriptionHandle(
    ref.read(pushServiceProvider),
    ref.read(apiProvider),
    readPrefs: () => ref.read(notificationPrefsControllerProvider),
  );
});
