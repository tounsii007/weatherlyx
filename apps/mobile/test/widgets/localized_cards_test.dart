import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:weatherlyx/data/models/weather.dart';
import 'package:weatherlyx/l10n/gen/app_localizations.dart';
import 'package:weatherlyx/widgets/air_quality_card.dart';
import 'package:weatherlyx/widgets/alerts_banner.dart';
import 'package:weatherlyx/widgets/minutely_nowcast_card.dart';
import 'package:weatherlyx/widgets/sun_arc.dart';

/// Wraps a card with localizations + a fixed (animations-off) MediaQuery so
/// reduced-motion paths render at rest.
Widget _scaffold(Widget child, {Locale locale = const Locale('en')}) {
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
    home: MediaQuery(
      data: const MediaQueryData(size: Size(390, 900), disableAnimations: true),
      child: Scaffold(body: SingleChildScrollView(child: child)),
    ),
  );
}

List<MinutelyPoint> _rainStartingSeries() {
  final base = DateTime.utc(2026, 1, 1, 12);
  // Dry now, rain kicks in around the 3rd 5-min step.
  return [
    for (var i = 0; i < 9; i++)
      MinutelyPoint(
        time: base.add(Duration(minutes: i * 5)),
        precipitationMm: i >= 3 ? 2.0 : 0.0,
        precipitationProbability: i >= 3 ? 80 : 0,
      ),
  ];
}

AirQuality _aq({String category = 'moderate'}) => AirQuality(
      observedAt: DateTime.utc(2026, 1, 1, 12),
      aqi: 72,
      aqiScale: 'us-epa',
      category: category,
      pm25: 18,
      pm10: 30,
      o3: 60,
      no2: 12,
      so2: 4,
      co: 300,
      pollen: const Pollen(grass: 20, tree: 5, weed: 0.5),
      hourly: null,
    );

WeatherAlert _alert({String severity = 'moderate', String id = 'a1'}) =>
    WeatherAlert(
      id: id,
      source: 'NOAA',
      severity: severity,
      category: 'wind',
      certainty: 'likely',
      startsAt: DateTime.utc(2026, 1, 1, 12),
      endsAt: DateTime.utc(2026, 1, 1, 18),
      headline: 'High Wind Warning',
      body: 'Damaging winds expected.',
      areas: const ['County A', 'County B'],
    );

void main() {
  testWidgets('nowcast card shows localized rain-starting headline (EN)',
      (tester) async {
    await tester.pumpWidget(
      _scaffold(MinutelyNowcastCard(minutely: _rainStartingSeries())),
    );
    await tester.pump();

    // ~15 min to the 3rd 5-min step.
    expect(find.text('Rain starting in ~15 min'), findsOneWidget);
    expect(find.text('Grab an umbrella before you head out'), findsOneWidget);
    // Axis label localized.
    expect(find.text('now'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('nowcast card localizes headline in German', (tester) async {
    await tester.pumpWidget(
      _scaffold(
        MinutelyNowcastCard(minutely: _rainStartingSeries()),
        locale: const Locale('de'),
      ),
    );
    await tester.pump();

    expect(find.text('Regen beginnt in ~15 Min.'), findsOneWidget);
    expect(find.text('jetzt'), findsOneWidget);
  });

  testWidgets('air quality card renders localized category + guidance + pollen',
      (tester) async {
    await tester.pumpWidget(_scaffold(AirQualityCard(data: _aq())));
    await tester.pump();

    expect(find.text('Air quality'), findsWidgets);
    // Category · scale line.
    expect(find.textContaining('Moderate'), findsWidgets);
    expect(find.textContaining('US AQI'), findsOneWidget);
    // Health guidance line.
    expect(
      find.textContaining('Air quality is acceptable'),
      findsOneWidget,
    );
    // Pollen section header + a band label.
    expect(find.text('POLLEN'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('air quality card localizes guidance in German', (tester) async {
    await tester.pumpWidget(
      _scaffold(AirQualityCard(data: _aq()), locale: const Locale('de')),
    );
    await tester.pump();

    expect(find.textContaining('Die Luftqualität ist akzeptabel'), findsOneWidget);
  });

  testWidgets('alerts banner shows localized +N more + dismiss tooltip',
      (tester) async {
    // Two moderate alerts → top is non-loud (no repeating pulse timer), and
    // othersCount == 1 → "+1 more".
    await tester.pumpWidget(
      _scaffold(AlertsBanner(alerts: [_alert(), _alert(id: 'a2')])),
    );
    // Let the finite entrance (fadeIn + moveY) play out.
    await tester.pump(const Duration(milliseconds: 600));

    expect(find.text('High Wind Warning'), findsOneWidget);
    expect(find.text('+1 more'), findsOneWidget);
    // Dismiss IconButton carries the localized tooltip.
    expect(
      find.byTooltip('Dismiss'),
      findsOneWidget,
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('sun arc shows localized daylight + moon label', (tester) async {
    final sunrise = DateTime.utc(2026, 1, 1, 6, 0);
    final sunset = DateTime.utc(2026, 1, 1, 18, 30);
    await tester.pumpWidget(
      _scaffold(
        SunArc(
          sunrise: sunrise,
          sunset: sunset,
          sunriseLabel: 'Sunrise',
          sunsetLabel: 'Sunset',
          sunriseTime: '06:00',
          sunsetTime: '18:30',
          currentCondition: 'clear-day',
          moonPhase: 0.5, // full moon
          now: DateTime.utc(2026, 1, 1, 12),
        ),
      ),
    );
    await tester.pump();

    // 12h 30m daylight, localized prefix.
    expect(find.textContaining('Daylight'), findsOneWidget);
    expect(find.text('Full moon'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
