import 'package:weatherlyx/data/models/weather.dart';

WeatherResponse fixtureWeather({
  String name = 'Tunis',
  String country = 'Tunisia',
  String timezone = 'Africa/Tunis',
  double temperature = 24.3,
  String condition = 'clear-day',
  bool stale = false,
  int ageSeconds = 30,
  /// Place id. Defaults to a real-looking id; pass 0 to render the dashboard
  /// without the AI summary card (which would otherwise hit the network).
  int placeId = 2464470,
  /// Optional override. Defaults to "today at 16:30 UTC" so the daily series
  /// always renders a "Today"/"Heute" label and tests don't drift over time.
  DateTime? referenceTime,
  /// Bonus payloads — null/empty by default so existing snapshot tests are
  /// unaffected; opt in to exercise the nowcast / AQ / alerts cards.
  List<MinutelyPoint>? minutely,
  AirQuality? airQuality,
  List<WeatherAlert> alerts = const [],
}) {
  final t = DateTime.now().toUtc();
  final now = referenceTime ?? DateTime.utc(t.year, t.month, t.day, 16, 30);
  return WeatherResponse(
    locale: 'en',
    place: PlaceRef(
      id: placeId,
      name: name,
      country: country,
      countryCode: 'TN',
      admin1: 'Tunis',
      timezone: timezone,
      lat: 36.8065,
      lon: 10.1815,
    ),
    current: CurrentWeather(
      observedAt: now,
      temperature: temperature,
      feelsLike: temperature - 0.6,
      humidity: 56,
      pressure: 1014,
      dewPoint: 14,
      visibilityKm: 25,
      uvIndex: 6,
      cloudCover: 8,
      windSpeed: 11.2,
      windGust: 18,
      windDirection: const WindDirection(degrees: 25, cardinal: 'NNE'),
      precipitationMm: 0,
      snowMm: 0,
      condition: condition,
      icon: 'sun',
      isDay: true,
    ),
    hourly: [
      for (var i = 0; i < 6; i++)
        HourlyPoint(
          time: now.add(Duration(hours: i)),
          temperature: temperature - i * 0.4,
          feelsLike: temperature - 0.6 - i * 0.4,
          precipitationMm: 0,
          precipitationProbability: i == 3 ? 35 : 5,
          windSpeed: 11.2,
          windGust: 18,
          // Gently rising pressure so the trend tile reads "rising" (the
          // 3h-ahead value exceeds the 1014 hPa current observation).
          pressure: 1014 + i.toDouble(),
          cloudCover: 10,
          humidity: 55,
          uvIndex: 6 - i.toDouble(),
          condition: condition,
          icon: 'sun',
          isDay: true,
        ),
    ],
    daily: [
      for (var i = 0; i < 5; i++)
        DailyPoint(
          // Anchored at midnight of `now`'s date so day[0] is unambiguously
          // "today" in the place timezone.
          date: DateTime.utc(now.year, now.month, now.day + i),
          temperatureMin: 18.0 + i,
          temperatureMax: 26.0 + i,
          precipitationMm: 0,
          precipitationProbability: 10,
          windSpeedMax: 22,
          uvIndexMax: 7,
          sunrise: DateTime.utc(now.year, now.month, now.day + i, 4, 38),
          sunset: DateTime.utc(now.year, now.month, now.day + i, 18, 22),
          moonPhase: 0.5,
          condition: condition,
          icon: 'sun',
          summary: null,
        ),
    ],
    minutely: minutely,
    airQuality: airQuality,
    alerts: alerts,
    meta: SourceMeta(
      source: 'open-meteo',
      ageSeconds: ageSeconds,
      stale: stale,
      fallbackChain: const ['open-meteo'],
    ),
  );
}
