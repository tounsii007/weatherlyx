// GENERATED placeholder — replace by running:
//   dart pub global activate flutterfire_cli
//   flutterfire configure --project=<your-firebase-project-id>
//
// Until that runs, the FirebaseOptions below are dummy values that allow the
// app to BOOT in dev (Firebase init throws gracefully and we degrade), but
// you must run `flutterfire configure` before shipping.

import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart' show TargetPlatform, defaultTargetPlatform, kIsWeb;

class DefaultFirebaseOptions {
  static FirebaseOptions get currentPlatform {
    if (kIsWeb) return _web;
    switch (defaultTargetPlatform) {
      case TargetPlatform.android: return _android;
      case TargetPlatform.iOS:     return _ios;
      default:                     return _web;
    }
  }

  static const FirebaseOptions _android = FirebaseOptions(
    apiKey: 'PLACEHOLDER',
    appId: '1:000000000000:android:0000000000000000',
    messagingSenderId: '000000000000',
    projectId: 'weatherlyx-dev',
  );

  static const FirebaseOptions _ios = FirebaseOptions(
    apiKey: 'PLACEHOLDER',
    appId: '1:000000000000:ios:0000000000000000',
    messagingSenderId: '000000000000',
    projectId: 'weatherlyx-dev',
    iosBundleId: 'com.weatherlyx.app',
  );

  static const FirebaseOptions _web = FirebaseOptions(
    apiKey: 'PLACEHOLDER',
    appId: '1:000000000000:web:0000000000000000',
    messagingSenderId: '000000000000',
    projectId: 'weatherlyx-dev',
  );
}
