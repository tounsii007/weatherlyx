import 'dart:async';
import 'dart:io' show Platform;

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Background message handler MUST be a top-level function for FCM to wake
/// the isolate. It does the bare minimum and lets the OS deliver the notification.
@pragma('vm:entry-point')
Future<void> firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  // No-op for now — the data payload includes notification fields, so iOS/Android
  // OS surfaces them. Heavy lifting (alert dedup, geo filter) happens server-side.
  if (kDebugMode) {
    // ignore: avoid_print
    print('FCM background message: ${message.messageId}');
  }
}

class PushService {
  PushService(this._localNotifications);
  final FlutterLocalNotificationsPlugin _localNotifications;

  static const _channel = AndroidNotificationChannel(
    'severe_weather',
    'Severe weather alerts',
    description: 'High-priority warnings for your saved places',
    importance: Importance.high,
  );

  bool _ready = false;
  String? _cachedToken;

  Future<void> initialize() async {
    if (_ready) return;
    _ready = true;

    // 1) local notifications channel + init.
    await _localNotifications.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings('@mipmap/ic_launcher'),
        iOS: DarwinInitializationSettings(),
      ),
    );
    await _localNotifications
        .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
        ?.createNotificationChannel(_channel);

    // 2) FCM permission (iOS prompts; Android 13+ also requires it).
    final settings = await FirebaseMessaging.instance.requestPermission(
      alert: true,
      badge: true,
      sound: true,
    );
    if (settings.authorizationStatus == AuthorizationStatus.denied) {
      return; // user said no — give up gracefully
    }

    // 3) Foreground messages: render via local notification so the app shows
    //    the same banner as when backgrounded.
    FirebaseMessaging.onMessage.listen((m) {
      final n = m.notification;
      if (n == null) return;
      _localNotifications.show(
        id: n.hashCode,
        title: n.title,
        body: n.body,
        notificationDetails: NotificationDetails(
          android: AndroidNotificationDetails(
            _channel.id,
            _channel.name,
            channelDescription: _channel.description,
            importance: Importance.high,
          ),
          iOS: const DarwinNotificationDetails(),
        ),
      );
    });
  }

  /// FCM token, cached. Pair the token with the user via [registerWithBackend].
  Future<String?> currentToken() async {
    if (_cachedToken != null) return _cachedToken;
    try {
      final t = await FirebaseMessaging.instance.getToken();
      _cachedToken = t;
      return t;
    } catch (_) {
      return null;
    }
  }

  String get platform => Platform.isIOS ? 'ios' : 'android';

  /// Streams replacement tokens (FCM rotates them).
  Stream<String> tokenChanges() => FirebaseMessaging.instance.onTokenRefresh;

  /// Current OS notification authorization status — used by the settings
  /// UI to decide whether to show the Enable CTA, the "subscribed" line,
  /// or the "blocked, go to OS settings" instructions.
  Future<AuthorizationStatus> currentStatus() async {
    try {
      final s = await FirebaseMessaging.instance.getNotificationSettings();
      return s.authorizationStatus;
    } catch (_) {
      return AuthorizationStatus.notDetermined;
    }
  }

  /// Force a permission prompt.  Returns the resulting status.  Calling this
  /// after a previous `denied` is a no-op on iOS (user must go to Settings);
  /// on Android 13+ the OS may show the runtime permission dialog again.
  Future<AuthorizationStatus> requestPermission() async {
    try {
      final s = await FirebaseMessaging.instance.requestPermission(
        alert: true,
        badge: true,
        sound: true,
      );
      return s.authorizationStatus;
    } catch (_) {
      return AuthorizationStatus.notDetermined;
    }
  }
}

final pushServiceProvider = Provider<PushService>((ref) {
  return PushService(FlutterLocalNotificationsPlugin());
});
