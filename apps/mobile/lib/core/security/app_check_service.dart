import 'dart:async';
import 'dart:io' show Platform;

import 'package:firebase_app_check/firebase_app_check.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Wraps Firebase App Check. Provides:
///  - one-shot activation for the app's lifetime
///  - cached token retrieval used by API client interceptor (X-Firebase-AppCheck)
///
/// Why: Firebase App Check makes our backend able to verify that requests
/// originated from a genuine, unmodified instance of OUR app. Without it,
/// anyone with the API URL can drain our paid weather provider quotas.
class AppCheckService {
  AppCheckService._();
  static final AppCheckService instance = AppCheckService._();

  bool _activated = false;

  Future<void> activate() async {
    if (_activated) return;
    await FirebaseAppCheck.instance.activate(
      // Debug provider in dev; on a real device the system provider takes over.
      // The debug token must be registered in the Firebase console for `kDebugMode` builds.
      providerAndroid: kDebugMode
          ? const AndroidDebugProvider()
          : const AndroidPlayIntegrityProvider(),
      providerApple: kDebugMode
          ? const AppleDebugProvider()
          : const AppleAppAttestWithDeviceCheckFallbackProvider(),
    );
    // Auto-refresh keeps the token rotating without us reaching for it.
    await FirebaseAppCheck.instance.setTokenAutoRefreshEnabled(true);
    _activated = true;
  }

  /// Returns a fresh App Check token, or null if anything goes wrong.
  /// We never block API calls on failure — we degrade to anon rate limits.
  Future<String?> getToken({bool forceRefresh = false}) async {
    if (!_activated) {
      // Cold path: tests and unit benches that didn't call activate().
      return null;
    }
    if (!Platform.isAndroid && !Platform.isIOS) return null;
    try {
      return await FirebaseAppCheck.instance.getToken(forceRefresh);
    } catch (_) {
      return null;
    }
  }
}

final appCheckProvider = Provider<AppCheckService>((_) => AppCheckService.instance);
