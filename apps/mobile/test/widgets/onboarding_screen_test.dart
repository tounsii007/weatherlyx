import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:weatherlyx/core/onboarding/onboarding_controller.dart';
import 'package:weatherlyx/features/onboarding/onboarding_screen.dart';
import 'package:weatherlyx/l10n/gen/app_localizations.dart';

/// Minimal router with just the onboarding route + a home stub, gated by the
/// onboarding controller the same way the real router is.
Widget _app({Locale locale = const Locale('en')}) {
  final router = GoRouter(
    initialLocation: '/onboarding',
    redirect: (context, state) {
      // No-op redirect placeholder; navigation is driven explicitly by the
      // screen's "Get started"/"Skip" → context.go('/').
      return null;
    },
    routes: [
      GoRoute(path: '/onboarding', builder: (_, __) => const OnboardingScreen()),
      GoRoute(
        path: '/',
        builder: (_, __) => const Scaffold(body: Text('HOME')),
      ),
    ],
  );

  return ProviderScope(
    overrides: [onboardingSeenInitialProvider.overrideWithValue(false)],
    child: MaterialApp.router(
      locale: locale,
      supportedLocales: AppL.supportedLocales,
      localizationsDelegates: const [
        AppL.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      theme: ThemeData.dark(),
      routerConfig: router,
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(disableAnimations: true),
        child: child!,
      ),
    ),
  );
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('welcome page renders localized title + Next CTA', (tester) async {
    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    expect(find.text('Weather you can plan around'), findsOneWidget);
    expect(find.text('Next'), findsOneWidget);
    expect(find.text('Skip'), findsOneWidget);
  });

  testWidgets('Next advances through the three pages to Get started',
      (tester) async {
    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    // Page 1 → 2 (location).
    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(find.text('Forecasts for right where you are'), findsOneWidget);
    expect(find.text('Allow location'), findsOneWidget);

    // Page 2 → 3 (prefs). The bottom Next is the primary CTA.
    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(find.text('Make it yours'), findsOneWidget);
    // Units quick-set is present on the final page.
    expect(find.text('Metric'), findsOneWidget);
    expect(find.text('Get started'), findsOneWidget);
  });

  testWidgets('Get started marks onboarding seen and routes home',
      (tester) async {
    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Next')); // → location
    await tester.pumpAndSettle();
    await tester.tap(find.text('Next')); // → prefs
    await tester.pumpAndSettle();
    await tester.tap(find.text('Get started'));
    await tester.pumpAndSettle();

    expect(find.text('HOME'), findsOneWidget);
    // Flag persisted.
    expect(await OnboardingController.loadSeen(), isTrue);
  });

  testWidgets('Skip jumps straight home', (tester) async {
    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Skip'));
    await tester.pumpAndSettle();

    expect(find.text('HOME'), findsOneWidget);
    expect(await OnboardingController.loadSeen(), isTrue);
  });

  testWidgets('localizes the welcome page in German', (tester) async {
    await tester.pumpWidget(_app(locale: const Locale('de')));
    await tester.pumpAndSettle();

    expect(find.text('Wetter, mit dem du planen kannst'), findsOneWidget);
    expect(find.text('Weiter'), findsOneWidget);
  });
}
