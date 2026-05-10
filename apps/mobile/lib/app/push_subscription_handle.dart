import 'dart:async';

import '../core/messaging/push_service.dart';
import '../data/api_client.dart';

/// Bridges PushService and the backend. Lifecycle:
///   1. asks the OS for permission + initializes channels
///   2. fetches the FCM token
///   3. POSTs it to backend `/me/push/subscribe`
///   4. listens for token rotation and re-registers
class PushSubscriptionHandle {
  PushSubscriptionHandle(this._push, this._api);
  final PushService _push;
  final WeatherlyApi _api;
  StreamSubscription<String>? _sub;

  Future<void> start() async {
    await _push.initialize();
    final token = await _push.currentToken();
    if (token != null) {
      await _safeRegister(token);
    }
    _sub = _push.tokenChanges().listen(_safeRegister);
  }

  Future<void> stop() async {
    await _sub?.cancel();
    _sub = null;
  }

  Future<void> _safeRegister(String token) async {
    try {
      await _api.registerPushSubscription(
        token: token,
        platform: _push.platform,
      );
    } catch (_) {
      // Backend may be down or user is anon — not fatal. We'll retry on next token rotation.
    }
  }
}
