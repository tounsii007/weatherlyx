import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../core/theme/tokens.dart';
import '../core/theme/weather_palette.dart';
import '../data/models/weather.dart';
import '../l10n/gen/app_localizations.dart';
import 'animated_weather_background.dart';
import 'daily_forecast.dart';
import 'hero_weather.dart';
import 'hourly_chart.dart';
import 'offline_banner.dart';
import 'primitives/metric_card.dart';
import 'primitives/section_header.dart';
import 'sun_arc.dart';

/// Dashboard — the shared layout used by both HomeScreen (geolocation-based)
/// and ForecastScreen (placeId-based).
///
/// Consumers pass the resolved [WeatherResponse]; this widget owns the visual
/// composition only — no fetching, no state — so it can be reused for any
/// scenario where we have a complete weather payload (favourites detail,
/// compare drill-down, future "shared forecast" deep-link, etc.).
class Dashboard extends StatelessWidget {
  const Dashboard({super.key, required this.data, this.onRefresh});

  final WeatherResponse data;
  final Future<void> Function()? onRefresh;

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    final current = data.current;
    final accent = WeatherPalette.accent(current.condition);

    final list = ListView(
      padding: const EdgeInsets.fromLTRB(16, 90, 16, 28),
      children: [
        if (data.meta.stale) ...[
          OfflineBanner(ageSeconds: data.meta.ageSeconds),
          const SizedBox(height: WxTokens.space3),
        ],

        HeroWeather(
          current: current,
          placeName: '${data.place.name}, ${data.place.country}',
          subtitle: (data.place.admin1?.isNotEmpty ?? false)
              ? '${data.place.admin1} · ${data.place.timezone}'
              : data.place.timezone,
          conditionLabel: _conditionLabel(current.condition, l),
          feelsLikeLabel: l.weatherFeelsLike('{value}'),
        ),

        const SizedBox(height: WxTokens.space5),

        _MetricBento(
          current: current,
          firstDay: data.daily.isNotEmpty ? data.daily.first : null,
          accent: accent,
          l: l,
        ),

        const SizedBox(height: WxTokens.space5),

        SectionHeader(eyebrow: l.forecastNow, title: l.forecastHourly),
        HourlyChart(
          hours: data.hourly,
          timezone: data.place.timezone,
          currentCondition: current.condition,
        ),

        const SizedBox(height: WxTokens.space5),

        // Sun arc — only render when both sunrise and sunset are present.
        if (data.daily.isNotEmpty &&
            data.daily.first.sunrise != null &&
            data.daily.first.sunset != null) ...[
          SectionHeader(
            title: '${l.weatherSunrise} · ${l.weatherSunset}',
          ),
          SunArc(
            sunrise: data.daily.first.sunrise!,
            sunset: data.daily.first.sunset!,
            sunriseLabel: l.weatherSunrise,
            sunsetLabel: l.weatherSunset,
            sunriseTime: _fmtClock(data.daily.first.sunrise!, locale: l),
            sunsetTime: _fmtClock(data.daily.first.sunset!, locale: l),
            currentCondition: current.condition,
          ),
          const SizedBox(height: WxTokens.space5),
        ],

        SectionHeader(
          eyebrow: '${data.daily.length} days',
          title: l.forecastDaily(data.daily.length),
        ),
        DailyForecast(
          days: data.daily,
          timezone: data.place.timezone,
          currentCondition: current.condition,
        ),
      ],
    );

    return Stack(
      children: [
        Positioned.fill(
          child: AnimatedWeatherBackground(condition: current.condition),
        ),
        onRefresh != null
            ? RefreshIndicator(
                onRefresh: onRefresh!,
                color: accent,
                backgroundColor: Theme.of(context).cardColor,
                child: list,
              )
            : list,
      ],
    );
  }

  /// Format a DateTime as HH:mm — caller-supplied locale would let us swap
  /// to a 12h scheme; for now we use 24h since it's the cross-locale norm
  /// for weather apps in continental EU which is our primary audience.
  String _fmtClock(DateTime t, {required AppL locale}) {
    final hh = t.hour.toString().padLeft(2, '0');
    final mm = t.minute.toString().padLeft(2, '0');
    return '$hh:$mm';
  }

  /// Translates a canonical weather condition code into the localised
  /// human-readable phrase.  Falls back to the raw code (humanised) when
  /// no translation is wired — defensive against future code additions.
  String _conditionLabel(String code, AppL l) {
    switch (code) {
      case 'clear-day':           return l.conditionClearDay;
      case 'clear-night':         return l.conditionClearNight;
      case 'partly-cloudy-day':   return l.conditionPartlyCloudyDay;
      case 'partly-cloudy-night': return l.conditionPartlyCloudyNight;
      case 'cloudy':              return l.conditionCloudy;
      case 'overcast':            return l.conditionOvercast;
      case 'fog':                 return l.conditionFog;
      case 'drizzle':             return l.conditionDrizzle;
      case 'rain':                return l.conditionRain;
      case 'heavy-rain':          return l.conditionHeavyRain;
      case 'sleet':               return l.conditionSleet;
      case 'snow':                return l.conditionSnow;
      case 'heavy-snow':          return l.conditionHeavySnow;
      case 'thunderstorm':        return l.conditionThunderstorm;
      case 'thunderstorm-rain':   return l.conditionThunderstormRain;
      case 'hail':                return l.conditionHail;
      case 'tornado':             return l.conditionTornado;
      case 'hurricane':           return l.conditionHurricane;
      case 'wind':                return l.conditionWind;
      case 'dust':                return l.conditionDust;
      case 'haze':                return l.conditionHaze;
      default:                    return l.conditionUnknown;
    }
  }
}

class _MetricBento extends StatelessWidget {
  const _MetricBento({
    required this.current,
    required this.firstDay,
    required this.accent,
    required this.l,
  });

  final CurrentWeather current;
  final DailyPoint? firstDay;
  final Color accent;
  final AppL l;

  @override
  Widget build(BuildContext context) {
    final tiles = <Widget>[
      MetricCard(
        label: l.weatherWind,
        value: current.windSpeed != null
            ? '${current.windSpeed!.round()} km/h'
            : '—',
        hint: current.windDirection?.cardinal,
        icon: Icons.air,
        tone: MetricTone.info,
        live: true,
        delay: 20.ms,
      ),
      MetricCard(
        label: l.weatherHumidity,
        value: '${current.humidity.round()}%',
        icon: Icons.water_drop_outlined,
        progress: current.humidity / 100,
        tone: MetricTone.weather,
        weatherAccent: accent,
        delay: 80.ms,
      ),
      MetricCard(
        label: l.weatherUv,
        value: current.uvIndex != null ? current.uvIndex!.round().toString() : '—',
        hint: _uvHint(current.uvIndex),
        icon: Icons.wb_sunny_outlined,
        progress: current.uvIndex != null
            ? (current.uvIndex!.clamp(0, 11) / 11).toDouble()
            : null,
        tone: _uvTone(current.uvIndex),
        delay: 140.ms,
      ),
      MetricCard(
        label: l.weatherPressure,
        value: current.pressure != null
            ? '${current.pressure!.round()} hPa'
            : '—',
        icon: Icons.speed_outlined,
        tone: MetricTone.neutral,
        delay: 200.ms,
      ),
      MetricCard(
        label: l.weatherVisibility,
        value: current.visibilityKm != null
            ? '${current.visibilityKm!.toStringAsFixed(0)} km'
            : '—',
        icon: Icons.visibility_outlined,
        tone: MetricTone.neutral,
        delay: 260.ms,
      ),
      MetricCard(
        label: '${l.weatherSunrise} · ${l.weatherSunset}',
        value: firstDay?.sunrise != null && firstDay?.sunset != null
            ? '${_fmtTime(firstDay!.sunrise!)} · ${_fmtTime(firstDay!.sunset!)}'
            : '—',
        icon: current.isDay ? Icons.wb_twilight : Icons.bedtime_outlined,
        tone: MetricTone.warning,
        delay: 320.ms,
      ),
    ];

    return GridView.count(
      crossAxisCount: 2,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: WxTokens.space3,
      crossAxisSpacing: WxTokens.space3,
      childAspectRatio: 1.65,
      children: tiles,
    );
  }

  static String _fmtTime(DateTime t) {
    final hh = t.hour.toString().padLeft(2, '0');
    final mm = t.minute.toString().padLeft(2, '0');
    return '$hh:$mm';
  }

  static String? _uvHint(double? uv) {
    if (uv == null) return null;
    if (uv >= 11) return 'Extreme';
    if (uv >= 8)  return 'Very high';
    if (uv >= 6)  return 'High';
    if (uv >= 3)  return 'Moderate';
    return 'Low';
  }

  static MetricTone _uvTone(double? uv) {
    if (uv == null) return MetricTone.neutral;
    if (uv >= 8) return MetricTone.danger;
    if (uv >= 3) return MetricTone.warning;
    return MetricTone.success;
  }
}
