import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:weatherlyx/l10n/gen/app_localizations.dart';
import 'package:weatherlyx/widgets/daily_grid.dart';

import '../helpers/fixtures.dart';

Widget _wrap(Widget child, {Locale locale = const Locale('en')}) {
  return MaterialApp(
    locale: locale,
    supportedLocales: AppL.supportedLocales,
    localizationsDelegates: const [
      AppL.delegate,
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    theme: ThemeData.dark(),
    home: Scaffold(body: child),
  );
}

void main() {
  setUpAll(() async {
    tzdata.initializeTimeZones();
    await initializeDateFormatting();
  });

  testWidgets('renders today + remaining days with min/max values', (tester) async {
    final wx = fixtureWeather();
    await tester.pumpWidget(_wrap(DailyGrid(days: wx.daily, timezone: wx.place.timezone)));
    await tester.pumpAndSettle();

    // Today label
    expect(find.text('Today'), findsOneWidget);
    // First row min/max — 18° / 26°
    expect(find.text('18°'), findsOneWidget);
    expect(find.text('26°'), findsOneWidget);
  });

  testWidgets('renders empty when no days', (tester) async {
    await tester.pumpWidget(_wrap(const DailyGrid(days: [], timezone: 'UTC')));
    expect(find.byType(DailyGrid), findsOneWidget);
  });

  testWidgets('uses German weekday labels in DE locale', (tester) async {
    final wx = fixtureWeather();
    await tester.pumpWidget(_wrap(
      DailyGrid(days: wx.daily, timezone: wx.place.timezone),
      locale: const Locale('de'),
    ),);
    await tester.pumpAndSettle();
    expect(find.text('Heute'), findsOneWidget);
  });
}
