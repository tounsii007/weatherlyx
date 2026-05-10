import 'package:weatherlyx/data/models/weather.dart';

WeatherResponse fixtureWeather({
  String name = 'Tunis',
  String country = 'Tunisia',
  String timezone = 'Africa/Tunis',
  double temperature = 24.3,
  String condition = 'clear-day',
  bool stale = false,
  int ageSeconds = 30,
}) {
  final now = DateTime.utc(2026, 5, 10, 16, 30);
  return WeatherResponse(
    locale: 'en',
    place: PlaceRef(
      id: 2464470,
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
          date: DateTime.utc(2026, 5, 10 + i),
          temperatureMin: 18.0 + i,
          temperatureMax: 26.0 + i,
          precipitationMm: 0,
          precipitationProbability: 10,
          windSpeedMax: 22,
          uvIndexMax: 7,
          sunrise: DateTime.utc(2026, 5, 10 + i, 4, 38),
          sunset: DateTime.utc(2026, 5, 10 + i, 18, 22),
          moonPhase: 0.5,
          condition: condition,
          icon: 'sun',
          summary: null,
        ),
    ],
    meta: SourceMeta(
      source: 'open-meteo',
      ageSeconds: ageSeconds,
      stale: stale,
      fallbackChain: const ['open-meteo'],
    ),
  );
}
