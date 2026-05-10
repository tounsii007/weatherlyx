import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;

import 'app/app.dart';
import 'core/messaging/push_service.dart';
import 'core/security/app_check_service.dart';
import 'firebase_options.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // 1) IANA timezone DB — needed for forecast hours rendered in the place's tz.
  tzdata.initializeTimeZones();

  // 2) Firebase. If options are still placeholder, init throws — we degrade silently
  //    so dev work doesn't require Firebase to be configured first.
  var firebaseOk = false;
  try {
    await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
    firebaseOk = true;
  } catch (_) {
    // No Firebase project yet → no App Check, no FCM. Backend will treat us as anon.
  }

  if (firebaseOk) {
    // 3) App Check — must activate BEFORE any other Firebase API call that we
    //    want token-protected. Auth is on the api client interceptor side.
    await AppCheckService.instance.activate();

    // 4) FCM background handler must be registered very early.
    FirebaseMessaging.onBackgroundMessage(firebaseMessagingBackgroundHandler);
  }

  runApp(
    ProviderScope(
      overrides: [_firebaseAvailableProvider.overrideWithValue(firebaseOk)],
      child: const WeatherlyXApp(),
    ),
  );
}

/// Whether Firebase booted. Surfaced so push subscription wiring can be skipped
/// in dev without log spam.
final _firebaseAvailableProvider = Provider<bool>((_) => false);
final firebaseAvailableProvider = Provider<bool>((ref) => ref.watch(_firebaseAvailableProvider));
