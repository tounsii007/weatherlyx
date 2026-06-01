import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;

import 'app/app.dart';
import 'core/background/background_refresh.dart';
import 'core/flavors/flavor.dart';
import 'core/home_widget/home_widget_service.dart';
import 'core/messaging/push_service.dart';
import 'core/onboarding/onboarding_controller.dart';
import 'core/security/app_check_service.dart';
import 'core/security/cert_pinning.dart';
import 'firebase_options.dart';

Future<void> main() async {
  await bootstrap(Flavor.prod);
}

/// Common entrypoint shared by the per-flavor `main_dev.dart` and `main_prod.dart`
/// runners. Anything that should differ between flavors lives behind a
/// `Flavor` lookup; everything else stays here so we have one boot path.
Future<void> bootstrap(Flavor flavor) async {
  WidgetsFlutterBinding.ensureInitialized();
  FlavorScope.set(flavor);

  // 1) IANA timezone DB — needed for forecast hours rendered in the place's tz.
  tzdata.initializeTimeZones();

  // 2a) Certificate pinning — loads the bundled CA cert and builds the Dio
  //     adapter in prod; no-op in dev. Must run before any network call.
  await CertPinning.initialize();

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

  // 5) Background refresh (workmanager) — keeps the offline cache + native
  //    widgets warm even when the app is closed. Web target skips this.
  try {
    await BackgroundRefresh.init();
    await BackgroundRefresh.schedulePeriodic();
  } catch (_) {/* not all platforms support workmanager */}

  // 5b) Native home-screen widgets — register the interactive/refresh callback
  //     so taps on the WidgetKit / Glance tile route into a background isolate.
  //     Best-effort; no-op where widgets aren't supported.
  await registerHomeWidget();

  // 6) First-run onboarding flag — preloaded here so the router can decide
  //    synchronously whether to open the onboarding flow, with no flash of the
  //    home screen on a fresh install.
  final seenOnboarding = await OnboardingController.loadSeen();

  runApp(
    ProviderScope(
      overrides: [
        _firebaseAvailableProvider.overrideWithValue(firebaseOk),
        onboardingSeenInitialProvider.overrideWithValue(seenOnboarding),
      ],
      child: const WeatherlyXApp(),
    ),
  );
}

/// Whether Firebase booted. Surfaced so push subscription wiring can be skipped
/// in dev without log spam.
final _firebaseAvailableProvider = Provider<bool>((_) => false);
final firebaseAvailableProvider = Provider<bool>((ref) => ref.watch(_firebaseAvailableProvider));
