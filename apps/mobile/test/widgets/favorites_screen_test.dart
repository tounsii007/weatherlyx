import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:weatherlyx/data/models/weather.dart';
import 'package:weatherlyx/data/providers/favorites_provider.dart';
import 'package:weatherlyx/data/providers/weather_provider.dart';
import 'package:weatherlyx/features/favorites/favorites_screen.dart';
import 'package:weatherlyx/l10n/gen/app_localizations.dart';

import '../helpers/fixtures.dart';

/// A favorites notifier seeded with a fixed list — bypasses the sqflite layer.
class _FakeFavorites extends FavoritesNotifier {
  _FakeFavorites(this._seed);
  final List<PlaceSuggestion> _seed;

  @override
  Future<List<PlaceSuggestion>> build() async => _seed;
}

PlaceSuggestion _place(int id, String name) => PlaceSuggestion(
      id: id,
      name: name,
      asciiName: name,
      countryCode: 'TN',
      country: 'Tunisia',
      admin1: 'Tunis',
      population: 1000000,
      timezone: 'Africa/Tunis',
      lat: 36.8,
      lon: 10.1,
      distanceKm: null,
    );

List<Override> _overrides(List<PlaceSuggestion> favorites) => [
      favoritesProvider.overrideWith(() => _FakeFavorites(favorites)),
      // Every place resolves to the same fixture payload, named per place id so
      // the row never depends on the network.
      weatherForPlaceProvider.overrideWith(
        (ref, id) async => fixtureWeather(name: 'City $id', placeId: id),
      ),
    ];

/// Plain MaterialApp host (no router) — the screen only needs a router for the
/// tap → forecast navigation, exercised separately in [_routerApp].
Widget _app({
  required List<PlaceSuggestion> favorites,
  Locale locale = const Locale('en'),
}) {
  return ProviderScope(
    overrides: _overrides(favorites),
    child: MaterialApp(
      locale: locale,
      supportedLocales: AppL.supportedLocales,
      localizationsDelegates: const [
        AppL.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      theme: ThemeData.dark(),
      home: const MediaQuery(
        data: MediaQueryData(size: Size(390, 900), disableAnimations: true),
        child: FavoritesScreen(),
      ),
    ),
  );
}

/// Router host used only for the navigation test.
Widget _routerApp({required List<PlaceSuggestion> favorites}) {
  final router = GoRouter(
    initialLocation: '/favorites',
    routes: [
      GoRoute(path: '/favorites', builder: (_, __) => const FavoritesScreen()),
      GoRoute(
        path: '/forecast/:id',
        builder: (_, st) =>
            Scaffold(body: Text('FORECAST ${st.pathParameters['id']}')),
      ),
    ],
  );

  return ProviderScope(
    overrides: _overrides(favorites),
    child: MaterialApp.router(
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
  setUpAll(() async {
    tzdata.initializeTimeZones();
    await initializeDateFormatting();
  });

  testWidgets('empty favorites shows the localized empty state + CTA',
      (tester) async {
    await tester.pumpWidget(_app(favorites: const []));
    await tester.pumpAndSettle();

    expect(find.textContaining('No saved places yet'), findsOneWidget);
    expect(find.text('Add a place'), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  testWidgets('renders a loaded favourite row with its weather', (tester) async {
    await tester.pumpWidget(_app(favorites: [_place(101, 'Tunis')]));
    await tester.pumpAndSettle();

    // The tile renders the place name from the resolved weather payload.
    expect(find.text('City 101'), findsOneWidget);
    // Current temp from the fixture (24.3 → 24°).
    expect(find.text('24°'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('tapping a row navigates to that place forecast', (tester) async {
    await tester.pumpWidget(_routerApp(favorites: [_place(202, 'Sfax')]));
    await tester.pumpAndSettle();

    await tester.tap(find.text('City 202'));
    await tester.pumpAndSettle();

    expect(find.text('FORECAST 202'), findsOneWidget);
  });

  testWidgets('localizes the title in German', (tester) async {
    await tester.pumpWidget(
      _app(favorites: const [], locale: const Locale('de')),
    );
    await tester.pumpAndSettle();
    expect(find.text('Favoriten'), findsWidgets);
  });
}
