import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:weatherlyx/core/units/units.dart';
import 'package:weatherlyx/data/models/weather.dart';
import 'package:weatherlyx/l10n/gen/app_localizations.dart';
import 'package:weatherlyx/widgets/daily_forecast.dart';
import 'package:weatherlyx/widgets/dashboard.dart' show pressureTrend, PressureTrend;

import '../helpers/fixtures.dart';

HourlyPoint _hour(DateTime t, {double? pressure}) => HourlyPoint(
      time: t,
      temperature: 20,
      feelsLike: 20,
      precipitationMm: 0,
      precipitationProbability: 0,
      windSpeed: 10,
      windGust: 12,
      pressure: pressure,
      cloudCover: 0,
      humidity: 50,
      uvIndex: 1,
      condition: 'clear-day',
      icon: 'sun',
      isDay: true,
    );

List<HourlyPoint> _series(List<double?> pressures) {
  final base = DateTime.utc(2026, 1, 1, 12);
  return [
    for (var i = 0; i < pressures.length; i++)
      _hour(base.add(Duration(hours: i)), pressure: pressures[i]),
  ];
}

Widget _wrap(Widget child, {double width = 320}) {
  return MaterialApp(
    locale: const Locale('en'),
    supportedLocales: AppL.supportedLocales,
    localizationsDelegates: const [
      AppL.delegate,
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    theme: ThemeData.dark(),
    home: MediaQuery(
      // Disable animations so reduced-motion paths render at rest (no pending
      // tickers) and the layout settles immediately.
      data: MediaQueryData(
        size: Size(width, 900),
        disableAnimations: true,
      ),
      child: Scaffold(body: SizedBox(width: width, child: child)),
    ),
  );
}

void main() {
  setUpAll(() async {
    tzdata.initializeTimeZones();
    await initializeDateFormatting();
  });

  group('pressureTrend (mirrors web)', () {
    test('rising when ~3h-ahead exceeds current by > 0.5 hPa', () {
      // 4th sample (index 3) = 1016 vs current 1013 → rising.
      expect(
        pressureTrend(1013, _series([1013, 1014, 1015, 1016])),
        PressureTrend.rising,
      );
    });

    test('falling when ~3h-ahead drops by > 0.5 hPa', () {
      expect(
        pressureTrend(1016, _series([1016, 1015, 1014, 1013])),
        PressureTrend.falling,
      );
    });

    test('steady inside the ±0.5 hPa dead-band', () {
      expect(
        pressureTrend(1013, _series([1013, 1013.1, 1013.2, 1013.3])),
        PressureTrend.steady,
      );
    });

    test('null when current pressure is missing', () {
      expect(pressureTrend(null, _series([1013, 1014, 1015, 1016])), isNull);
    });

    test('null with fewer than 4 hourly points', () {
      expect(pressureTrend(1013, _series([1013, 1014, 1015])), isNull);
    });

    test('null when the 3h-ahead sample lacks pressure', () {
      expect(pressureTrend(1013, _series([1013, 1014, 1015, null])), isNull);
    });
  });

  group('imperial formatting at display points', () {
    // NB: the hero card runs unconditional decorative tickers, so its °F
    // conversion is covered via the `tempValue`/`fmtTemp` unit tests instead of
    // a full widget pump. DailyForecast is reduced-motion-clean and gives a
    // real end-to-end render of the formatter at a display point (incl. a
    // 320 dp overflow check).
    testWidgets('daily forecast shows mph wind + in precip in imperial',
        (tester) async {
      // windSpeedMax 22 km/h → ~14 mph; precip 30 mm → ~1.18 in.
      final wx = fixtureWeather();
      final days = [
        DailyPoint(
          date: wx.daily.first.date,
          temperatureMin: 0, // 32°F
          temperatureMax: 10, // 50°F
          precipitationMm: 30,
          precipitationProbability: 80,
          windSpeedMax: 22,
          uvIndexMax: 5,
          sunrise: wx.daily.first.sunrise,
          sunset: wx.daily.first.sunset,
          moonPhase: 0.5,
          condition: 'rain',
          icon: 'rain',
          summary: null,
        ),
      ];

      await tester.pumpWidget(_wrap(
        DailyForecast(
          days: days,
          timezone: wx.place.timezone,
          currentCondition: 'rain',
          units: UnitPrefs.imperial,
        ),
      ),);
      await tester.pump();

      expect(find.text('32°'), findsOneWidget); // min in °F
      expect(find.text('50°'), findsOneWidget); // max in °F
      expect(find.text('14 mph'), findsOneWidget);
      expect(find.text('1.18 in'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('daily forecast stays metric by default', (tester) async {
      final wx = fixtureWeather();
      final days = [
        DailyPoint(
          date: wx.daily.first.date,
          temperatureMin: 0,
          temperatureMax: 10,
          precipitationMm: 30,
          precipitationProbability: 80,
          windSpeedMax: 22,
          uvIndexMax: 5,
          sunrise: wx.daily.first.sunrise,
          sunset: wx.daily.first.sunset,
          moonPhase: 0.5,
          condition: 'rain',
          icon: 'rain',
          summary: null,
        ),
      ];

      await tester.pumpWidget(_wrap(
        DailyForecast(
          days: days,
          timezone: wx.place.timezone,
          currentCondition: 'rain',
        ),
      ),);
      await tester.pump();

      expect(find.text('22 km/h'), findsOneWidget);
      expect(find.text('30 mm'), findsOneWidget);
    });
  });
}
