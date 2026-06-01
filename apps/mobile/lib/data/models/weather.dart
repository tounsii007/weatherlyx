import 'package:flutter/foundation.dart';

/// All weather DTOs for the mobile app.
///
/// These mirror the backend's `WeatherResponse` schema 1:1. They're hand-written
/// (not generated from OpenAPI) so we can keep null-safety pragmatic — the backend
/// already validates with Zod before serialization, so we trust required fields.
///
/// Fields that providers may legitimately omit are nullable. Never invent defaults.

@immutable
class WindDirection {
  final int degrees;
  final String cardinal;
  const WindDirection({required this.degrees, required this.cardinal});

  factory WindDirection.fromJson(Map<String, dynamic> j) =>
      WindDirection(degrees: (j['degrees'] as num).toInt(), cardinal: j['cardinal'] as String);

  Map<String, dynamic> toJson() => {'degrees': degrees, 'cardinal': cardinal};
}

@immutable
class CurrentWeather {
  final DateTime observedAt;
  final double temperature;
  final double feelsLike;
  final double humidity;
  final double? pressure;
  final double? dewPoint;
  final double? visibilityKm;
  final double? uvIndex;
  final double? cloudCover;
  final double? windSpeed;
  final double? windGust;
  final WindDirection? windDirection;
  final double? precipitationMm;
  final double? snowMm;
  final String condition;
  final String icon;
  final bool isDay;

  const CurrentWeather({
    required this.observedAt,
    required this.temperature,
    required this.feelsLike,
    required this.humidity,
    required this.pressure,
    required this.dewPoint,
    required this.visibilityKm,
    required this.uvIndex,
    required this.cloudCover,
    required this.windSpeed,
    required this.windGust,
    required this.windDirection,
    required this.precipitationMm,
    required this.snowMm,
    required this.condition,
    required this.icon,
    required this.isDay,
  });

  factory CurrentWeather.fromJson(Map<String, dynamic> j) => CurrentWeather(
        observedAt: DateTime.parse(j['observedAt'] as String).toUtc(),
        temperature: (j['temperature'] as num).toDouble(),
        feelsLike: (j['feelsLike'] as num).toDouble(),
        humidity: (j['humidity'] as num).toDouble(),
        pressure: _d(j['pressure']),
        dewPoint: _d(j['dewPoint']),
        visibilityKm: _d(j['visibilityKm']),
        uvIndex: _d(j['uvIndex']),
        cloudCover: _d(j['cloudCover']),
        windSpeed: _d(j['windSpeed']),
        windGust: _d(j['windGust']),
        windDirection: j['windDirection'] is Map<String, dynamic>
            ? WindDirection.fromJson(j['windDirection'] as Map<String, dynamic>)
            : null,
        precipitationMm: _d(j['precipitationMm']),
        snowMm: _d(j['snowMm']),
        condition: j['condition'] as String,
        icon: j['icon'] as String,
        isDay: j['isDay'] as bool,
      );

  Map<String, dynamic> toJson() => {
        'observedAt': observedAt.toIso8601String(),
        'temperature': temperature,
        'feelsLike': feelsLike,
        'humidity': humidity,
        'pressure': pressure,
        'dewPoint': dewPoint,
        'visibilityKm': visibilityKm,
        'uvIndex': uvIndex,
        'cloudCover': cloudCover,
        'windSpeed': windSpeed,
        'windGust': windGust,
        'windDirection': windDirection?.toJson(),
        'precipitationMm': precipitationMm,
        'snowMm': snowMm,
        'condition': condition,
        'icon': icon,
        'isDay': isDay,
      };
}

@immutable
class HourlyPoint {
  final DateTime time;
  final double temperature;
  final double? feelsLike;
  final double? precipitationMm;
  final int? precipitationProbability;
  final double? windSpeed;
  final double? windGust;
  final double? pressure;
  final double? cloudCover;
  final double? humidity;
  final double? uvIndex;
  final String condition;
  final String icon;
  final bool isDay;

  const HourlyPoint({
    required this.time,
    required this.temperature,
    required this.feelsLike,
    required this.precipitationMm,
    required this.precipitationProbability,
    required this.windSpeed,
    required this.windGust,
    required this.pressure,
    required this.cloudCover,
    required this.humidity,
    required this.uvIndex,
    required this.condition,
    required this.icon,
    required this.isDay,
  });

  factory HourlyPoint.fromJson(Map<String, dynamic> j) => HourlyPoint(
        time: DateTime.parse(j['time'] as String).toUtc(),
        temperature: (j['temperature'] as num).toDouble(),
        feelsLike: _d(j['feelsLike']),
        precipitationMm: _d(j['precipitationMm']),
        precipitationProbability: (j['precipitationProbability'] as num?)?.toInt(),
        windSpeed: _d(j['windSpeed']),
        windGust: _d(j['windGust']),
        pressure: _d(j['pressure']),
        cloudCover: _d(j['cloudCover']),
        humidity: _d(j['humidity']),
        uvIndex: _d(j['uvIndex']),
        condition: j['condition'] as String,
        icon: j['icon'] as String,
        isDay: j['isDay'] as bool,
      );

  Map<String, dynamic> toJson() => {
        'time': time.toIso8601String(),
        'temperature': temperature,
        'feelsLike': feelsLike,
        'precipitationMm': precipitationMm,
        'precipitationProbability': precipitationProbability,
        'windSpeed': windSpeed,
        'windGust': windGust,
        'pressure': pressure,
        'cloudCover': cloudCover,
        'humidity': humidity,
        'uvIndex': uvIndex,
        'condition': condition,
        'icon': icon,
        'isDay': isDay,
      };
}

@immutable
class DailyPoint {
  final DateTime date;
  final double temperatureMin;
  final double temperatureMax;
  final double? precipitationMm;
  final int? precipitationProbability;
  final double? windSpeedMax;
  final double? uvIndexMax;
  final DateTime? sunrise;
  final DateTime? sunset;
  final double? moonPhase;
  final String condition;
  final String icon;
  final String? summary;

  const DailyPoint({
    required this.date,
    required this.temperatureMin,
    required this.temperatureMax,
    required this.precipitationMm,
    required this.precipitationProbability,
    required this.windSpeedMax,
    required this.uvIndexMax,
    required this.sunrise,
    required this.sunset,
    required this.moonPhase,
    required this.condition,
    required this.icon,
    required this.summary,
  });

  factory DailyPoint.fromJson(Map<String, dynamic> j) {
    final dateStr = j['date'] as String;
    return DailyPoint(
      date: DateTime.parse('${dateStr}T00:00:00Z'),
      temperatureMin: (j['temperatureMin'] as num).toDouble(),
      temperatureMax: (j['temperatureMax'] as num).toDouble(),
      precipitationMm: _d(j['precipitationMm']),
      precipitationProbability: (j['precipitationProbability'] as num?)?.toInt(),
      windSpeedMax: _d(j['windSpeedMax']),
      uvIndexMax: _d(j['uvIndexMax']),
      sunrise: j['sunrise'] is String ? DateTime.parse(j['sunrise'] as String).toUtc() : null,
      sunset: j['sunset'] is String ? DateTime.parse(j['sunset'] as String).toUtc() : null,
      moonPhase: _d(j['moonPhase']),
      condition: j['condition'] as String,
      icon: j['icon'] as String,
      summary: j['summary'] as String?,
    );
  }

  Map<String, dynamic> toJson() => {
        'date': date.toIso8601String().substring(0, 10),
        'temperatureMin': temperatureMin,
        'temperatureMax': temperatureMax,
        'precipitationMm': precipitationMm,
        'precipitationProbability': precipitationProbability,
        'windSpeedMax': windSpeedMax,
        'uvIndexMax': uvIndexMax,
        'sunrise': sunrise?.toIso8601String(),
        'sunset': sunset?.toIso8601String(),
        'moonPhase': moonPhase,
        'condition': condition,
        'icon': icon,
        'summary': summary,
      };
}

@immutable
class PlaceRef {
  final int? id;
  final String name;
  final String country;
  final String? countryCode;
  final String? admin1;
  final String timezone;
  final double lat;
  final double lon;

  const PlaceRef({
    required this.id,
    required this.name,
    required this.country,
    required this.countryCode,
    required this.admin1,
    required this.timezone,
    required this.lat,
    required this.lon,
  });

  factory PlaceRef.fromJson(Map<String, dynamic> j) => PlaceRef(
        id: (j['id'] as num?)?.toInt(),
        name: j['name'] as String,
        country: j['country'] as String,
        countryCode: j['countryCode'] as String?,
        admin1: j['admin1'] as String?,
        timezone: j['timezone'] as String? ?? 'UTC',
        lat: (j['lat'] as num).toDouble(),
        lon: (j['lon'] as num).toDouble(),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'country': country,
        'countryCode': countryCode,
        'admin1': admin1,
        'timezone': timezone,
        'lat': lat,
        'lon': lon,
      };
}

@immutable
class SourceMeta {
  final String source;
  final int ageSeconds;
  final bool stale;
  final List<String> fallbackChain;
  const SourceMeta({
    required this.source,
    required this.ageSeconds,
    required this.stale,
    required this.fallbackChain,
  });

  factory SourceMeta.fromJson(Map<String, dynamic> j) => SourceMeta(
        source: j['source'] as String,
        ageSeconds: (j['ageSeconds'] as num).toInt(),
        stale: j['stale'] as bool,
        fallbackChain: ((j['fallbackChain'] as List<dynamic>?) ?? const <dynamic>[])
            .cast<String>()
            .toList(growable: false),
      );

  Map<String, dynamic> toJson() => {
        'source': source,
        'ageSeconds': ageSeconds,
        'stale': stale,
        'fallbackChain': fallbackChain,
      };

  SourceMeta copyWith({int? ageSeconds, bool? stale}) => SourceMeta(
        source: source,
        ageSeconds: ageSeconds ?? this.ageSeconds,
        stale: stale ?? this.stale,
        fallbackChain: fallbackChain,
      );
}

/// One step of the minute-scale precipitation nowcast. `precipitationMm` is a
/// rate in mm/h (already normalized backend-side from the provider's native
/// 1-min or 15-min cadence), so a 1-min and a 15-min step share one axis.
@immutable
class MinutelyPoint {
  final DateTime time;
  final double precipitationMm;
  final int? precipitationProbability;

  const MinutelyPoint({
    required this.time,
    required this.precipitationMm,
    required this.precipitationProbability,
  });

  factory MinutelyPoint.fromJson(Map<String, dynamic> j) => MinutelyPoint(
        time: DateTime.parse(j['time'] as String).toUtc(),
        precipitationMm: (j['precipitationMm'] as num?)?.toDouble() ?? 0,
        precipitationProbability: (j['precipitationProbability'] as num?)?.toInt(),
      );

  Map<String, dynamic> toJson() => {
        'time': time.toIso8601String(),
        'precipitationMm': precipitationMm,
        'precipitationProbability': precipitationProbability,
      };
}

/// Single hour of the air-quality trend (drives the AQI sparkline).
@immutable
class AirQualityHour {
  final DateTime time;
  final double? aqi;
  final double? pm25;
  final double? pm10;

  const AirQualityHour({
    required this.time,
    required this.aqi,
    required this.pm25,
    required this.pm10,
  });

  factory AirQualityHour.fromJson(Map<String, dynamic> j) => AirQualityHour(
        time: DateTime.parse(j['time'] as String).toUtc(),
        aqi: _d(j['aqi']),
        pm25: _d(j['pm25']),
        pm10: _d(j['pm10']),
      );

  Map<String, dynamic> toJson() => {
        'time': time.toIso8601String(),
        'aqi': aqi,
        'pm25': pm25,
        'pm10': pm10,
      };
}

@immutable
class Pollen {
  final double? grass;
  final double? tree;
  final double? weed;
  const Pollen({required this.grass, required this.tree, required this.weed});

  factory Pollen.fromJson(Map<String, dynamic> j) =>
      Pollen(grass: _d(j['grass']), tree: _d(j['tree']), weed: _d(j['weed']));

  Map<String, dynamic> toJson() => {'grass': grass, 'tree': tree, 'weed': weed};

  bool get hasAny => grass != null || tree != null || weed != null;
}

/// Air quality + pollen. Mirrors the backend `AirQuality` schema 1:1.
@immutable
class AirQuality {
  final DateTime observedAt;
  final double aqi;
  final String aqiScale; // 'us-epa' | 'eu-eaqi'
  final String category; // good | moderate | unhealthy-sg | unhealthy | very-unhealthy | hazardous
  final double? pm25;
  final double? pm10;
  final double? o3;
  final double? no2;
  final double? so2;
  final double? co;
  final Pollen? pollen;
  final List<AirQualityHour>? hourly;

  const AirQuality({
    required this.observedAt,
    required this.aqi,
    required this.aqiScale,
    required this.category,
    required this.pm25,
    required this.pm10,
    required this.o3,
    required this.no2,
    required this.so2,
    required this.co,
    required this.pollen,
    required this.hourly,
  });

  factory AirQuality.fromJson(Map<String, dynamic> j) => AirQuality(
        observedAt: DateTime.parse(j['observedAt'] as String).toUtc(),
        aqi: (j['aqi'] as num).toDouble(),
        aqiScale: j['aqiScale'] as String? ?? 'eu-eaqi',
        category: j['category'] as String? ?? 'good',
        pm25: _d(j['pm25']),
        pm10: _d(j['pm10']),
        o3: _d(j['o3']),
        no2: _d(j['no2']),
        so2: _d(j['so2']),
        co: _d(j['co']),
        pollen: j['pollen'] is Map<String, dynamic>
            ? Pollen.fromJson(j['pollen'] as Map<String, dynamic>)
            : null,
        hourly: j['hourly'] is List
            ? (j['hourly'] as List<dynamic>)
                .map((h) => AirQualityHour.fromJson(h as Map<String, dynamic>))
                .toList(growable: false)
            : null,
      );

  Map<String, dynamic> toJson() => {
        'observedAt': observedAt.toIso8601String(),
        'aqi': aqi,
        'aqiScale': aqiScale,
        'category': category,
        'pm25': pm25,
        'pm10': pm10,
        'o3': o3,
        'no2': no2,
        'so2': so2,
        'co': co,
        'pollen': pollen?.toJson(),
        'hourly': hourly?.map((h) => h.toJson()).toList(),
      };
}

/// Active severe-weather alert. Mirrors the backend `WeatherAlert` schema.
@immutable
class WeatherAlert {
  final String id;
  final String source;
  final String severity; // minor | moderate | severe | extreme | unknown
  final String category;
  final String certainty;
  final DateTime startsAt;
  final DateTime? endsAt;
  final String headline;
  final String body;
  final List<String> areas;

  const WeatherAlert({
    required this.id,
    required this.source,
    required this.severity,
    required this.category,
    required this.certainty,
    required this.startsAt,
    required this.endsAt,
    required this.headline,
    required this.body,
    required this.areas,
  });

  factory WeatherAlert.fromJson(Map<String, dynamic> j) => WeatherAlert(
        id: j['id'] as String,
        source: j['source'] as String? ?? '',
        severity: j['severity'] as String? ?? 'unknown',
        category: j['category'] as String? ?? 'other',
        certainty: j['certainty'] as String? ?? 'unknown',
        startsAt: DateTime.parse(j['startsAt'] as String).toUtc(),
        endsAt: j['endsAt'] is String ? DateTime.parse(j['endsAt'] as String).toUtc() : null,
        headline: j['headline'] as String? ?? '',
        body: j['body'] as String? ?? '',
        areas: ((j['areas'] as List<dynamic>?) ?? const <dynamic>[])
            .cast<String>()
            .toList(growable: false),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'source': source,
        'severity': severity,
        'category': category,
        'certainty': certainty,
        'startsAt': startsAt.toIso8601String(),
        'endsAt': endsAt?.toIso8601String(),
        'headline': headline,
        'body': body,
        'areas': areas,
      };
}

@immutable
class WeatherResponse {
  final String locale;
  final PlaceRef place;
  final CurrentWeather current;
  final List<HourlyPoint> hourly;
  final List<DailyPoint> daily;
  final List<MinutelyPoint>? minutely;
  final AirQuality? airQuality;
  final List<WeatherAlert> alerts;
  final SourceMeta meta;

  const WeatherResponse({
    required this.locale,
    required this.place,
    required this.current,
    required this.hourly,
    required this.daily,
    required this.minutely,
    required this.airQuality,
    required this.alerts,
    required this.meta,
  });

  factory WeatherResponse.fromJson(Map<String, dynamic> j) => WeatherResponse(
        locale: j['locale'] as String,
        place: PlaceRef.fromJson(j['place'] as Map<String, dynamic>),
        current: CurrentWeather.fromJson(j['current'] as Map<String, dynamic>),
        hourly: (j['hourly'] as List<dynamic>)
            .map((h) => HourlyPoint.fromJson(h as Map<String, dynamic>))
            .toList(growable: false),
        daily: (j['daily'] as List<dynamic>)
            .map((d) => DailyPoint.fromJson(d as Map<String, dynamic>))
            .toList(growable: false),
        minutely: j['minutely'] is List
            ? (j['minutely'] as List<dynamic>)
                .map((m) => MinutelyPoint.fromJson(m as Map<String, dynamic>))
                .toList(growable: false)
            : null,
        airQuality: j['airQuality'] is Map<String, dynamic>
            ? AirQuality.fromJson(j['airQuality'] as Map<String, dynamic>)
            : null,
        alerts: ((j['alerts'] as List<dynamic>?) ?? const <dynamic>[])
            .cast<Map<String, dynamic>>()
            .map(WeatherAlert.fromJson)
            .toList(growable: false),
        meta: SourceMeta.fromJson(j['meta'] as Map<String, dynamic>),
      );

  Map<String, dynamic> toJson() => {
        'locale': locale,
        'place': place.toJson(),
        'current': current.toJson(),
        'hourly': hourly.map((h) => h.toJson()).toList(),
        'daily': daily.map((d) => d.toJson()).toList(),
        'minutely': minutely?.map((m) => m.toJson()).toList(),
        'airQuality': airQuality?.toJson(),
        'alerts': alerts.map((a) => a.toJson()).toList(),
        'meta': meta.toJson(),
      };

  WeatherResponse copyWith({SourceMeta? meta}) => WeatherResponse(
        locale: locale,
        place: place,
        current: current,
        hourly: hourly,
        daily: daily,
        minutely: minutely,
        airQuality: airQuality,
        alerts: alerts,
        meta: meta ?? this.meta,
      );
}

@immutable
class PlaceSuggestion {
  final int id;
  final String name;
  final String asciiName;
  final String countryCode;
  final String country;
  final String? admin1;
  final int? population;
  final String timezone;
  final double lat;
  final double lon;
  final double? distanceKm;

  const PlaceSuggestion({
    required this.id,
    required this.name,
    required this.asciiName,
    required this.countryCode,
    required this.country,
    required this.admin1,
    required this.population,
    required this.timezone,
    required this.lat,
    required this.lon,
    required this.distanceKm,
  });

  factory PlaceSuggestion.fromJson(Map<String, dynamic> j) => PlaceSuggestion(
        id: (j['id'] as num).toInt(),
        name: j['name'] as String,
        asciiName: j['asciiName'] as String,
        countryCode: j['countryCode'] as String,
        country: j['country'] as String,
        admin1: j['admin1'] as String?,
        population: (j['population'] as num?)?.toInt(),
        timezone: j['timezone'] as String? ?? 'UTC',
        lat: (j['lat'] as num).toDouble(),
        lon: (j['lon'] as num).toDouble(),
        distanceKm: _d(j['distanceKm']),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'asciiName': asciiName,
        'countryCode': countryCode,
        'country': country,
        'admin1': admin1,
        'population': population,
        'timezone': timezone,
        'lat': lat,
        'lon': lon,
        'distanceKm': distanceKm,
      };
}

double? _d(Object? v) {
  if (v == null) return null;
  if (v is num) return v.toDouble();
  return null;
}
