import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/intl/date_format_x.dart';
import '../core/theme/tokens.dart';
import '../core/theme/weather_palette.dart';
import '../core/units/units.dart';
import '../core/units/units_controller.dart';
import '../data/models/weather.dart';
import '../l10n/gen/app_localizations.dart';
import 'ai_summary_card.dart';
import 'air_quality_card.dart';
import 'alerts_banner.dart';
import 'animated_weather_background.dart';
import 'daily_forecast.dart';
import 'hero_weather.dart';
import 'hourly_chart.dart';
import 'minutely_nowcast_card.dart';
import 'offline_banner.dart';
import 'primitives/metric_card.dart';
import 'primitives/section_header.dart';
import 'sun_arc.dart';

/// Direction the barometric pressure is heading.
enum PressureTrend { rising, steady, falling }

/// Compares the current pressure (hPa) with the forecast ~3h out (the 4th
/// hourly sample) and classifies the change. A pure mirror of the web's
/// `pressureTrend`: a ±0.5 hPa dead-band keeps ordinary drift "steady"; returns
/// null when there isn't enough data (no current reading, fewer than 4 hourly
/// points, or that sample lacks pressure) so callers can hide the indicator.
PressureTrend? pressureTrend(double? current, List<HourlyPoint> hourly) {
  if (current == null || hourly.length < 4) return null;
  final future = hourly[3].pressure;
  if (future == null) return null;
  final delta = future - current;
  if (delta > 0.5) return PressureTrend.rising;
  if (delta < -0.5) return PressureTrend.falling;
  return PressureTrend.steady;
}

/// Dashboard — the shared layout used by both HomeScreen (geolocation-based)
/// and ForecastScreen (placeId-based).
///
/// Consumers pass the resolved [WeatherResponse]; this widget owns the visual
/// composition only — no fetching, no state — so it can be reused for any
/// scenario where we have a complete weather payload (favourites detail,
/// compare drill-down, future "shared forecast" deep-link, etc.).
class Dashboard extends ConsumerStatefulWidget {
  const Dashboard({super.key, required this.data, this.onRefresh});

  final WeatherResponse data;
  final Future<void> Function()? onRefresh;

  @override
  ConsumerState<Dashboard> createState() => _DashboardState();
}

class _DashboardState extends ConsumerState<Dashboard> {
  /// Drives the hero scroll-parallax. Owned here so it survives rebuilds and
  /// is disposed cleanly.
  final ScrollController _scroll = ScrollController();

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final data = widget.data;
    final onRefresh = widget.onRefresh;
    final l = AppL.of(context);
    final current = data.current;
    final accent = WeatherPalette.accent(current.condition);
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    // Display-unit preferences — watching here rebuilds the whole feed (hero,
    // bento, charts) the moment the user changes a unit in settings.
    final units = ref.watch(unitsControllerProvider);

    // Running stagger cursor — each major section reveals a beat after the
    // previous one for a smooth top-down cascade on load. `move: false` still
    // claims a beat (so later sections stay in rhythm) but skips the rise —
    // used for the bento, whose cards already self-stagger.
    var step = 0;
    Widget enter(Widget child, {bool move = true}) {
      final delay = (60 * step++).ms;
      if (reduced || !move) return child;
      return child.animate(delay: delay).fadeIn(duration: 420.ms).moveY(
            begin: 16,
            end: 0,
            duration: 520.ms,
            curve: WxTokens.curveSpring,
          );
    }

    final list = ListView(
      controller: _scroll,
      padding: const EdgeInsets.fromLTRB(16, 90, 16, 28),
      children: [
        if (data.meta.stale) ...[
          OfflineBanner(ageSeconds: data.meta.ageSeconds),
          const SizedBox(height: WxTokens.space3),
        ],

        // Severe-weather warning (NOAA / DWD / Meteoalarm) — top of the feed.
        if (AlertsBanner.hasShowable(data.alerts)) AlertsBanner(alerts: data.alerts),

        _HeroParallax(
          controller: _scroll,
          enabled: !reduced,
          child: HeroWeather(
            current: current,
            units: units,
            placeName: '${data.place.name}, ${data.place.country}',
            subtitle: (data.place.admin1?.isNotEmpty ?? false)
                ? '${data.place.admin1} · ${data.place.timezone}'
                : data.place.timezone,
            conditionLabel: _conditionLabel(current.condition, l),
            feelsLikeLabel: l.weatherFeelsLike('{value}'),
            // Today's forecast high/low feeds the hero's summary line.
            highC: data.daily.isNotEmpty ? data.daily.first.temperatureMax : null,
            lowC: data.daily.isNotEmpty ? data.daily.first.temperatureMin : null,
          ),
        ),

        // Minute-scale "rain starting in X min" nowcast — only when there's signal.
        if (MinutelyNowcastCard.shouldShow(data.minutely)) ...[
          const SizedBox(height: WxTokens.space4),
          MinutelyNowcastCard(minutely: data.minutely!),
        ],

        // AI plain-language summary — needs a real (non-synthetic) place id.
        if ((data.place.id ?? 0) > 0) ...[
          const SizedBox(height: WxTokens.space4),
          AiSummaryCard(
            placeId: data.place.id!,
            locale: data.locale,
            condition: current.condition,
          ),
        ],

        // Larger break before the first major content group — the bento opens
        // the "details" tier below the hero/nowcast cluster, so it gets more
        // air than the tight gaps that bind those top cards together.
        const SizedBox(height: WxTokens.space6),

        // The bento cards self-stagger internally, so we claim a beat but skip
        // the wrapper rise (move: false) to avoid a double-animation.
        enter(
          _MetricBento(
            current: current,
            firstDay: data.daily.isNotEmpty ? data.daily.first : null,
            hourly: data.hourly,
            timezone: data.place.timezone,
            accent: accent,
            units: units,
            l: l,
          ),
          move: false,
        ),

        const SizedBox(height: WxTokens.space6),

        enter(
          SectionHeader(
            eyebrow: l.forecastNow,
            title: l.forecastHourly,
            accent: accent,
          ),
        ),
        enter(
          HourlyChart(
            hours: data.hourly,
            timezone: data.place.timezone,
            currentCondition: current.condition,
            units: units,
          ),
        ),

        const SizedBox(height: WxTokens.space6),

        // Sun arc — only render when both sunrise and sunset are present.
        if (data.daily.isNotEmpty &&
            data.daily.first.sunrise != null &&
            data.daily.first.sunset != null) ...[
          enter(
            SectionHeader(
              title: '${l.weatherSunrise} · ${l.weatherSunset}',
              accent: accent,
              action: data.daily.first.moonPhase != null
                  ? _MoonChip(phase: data.daily.first.moonPhase!)
                  : null,
            ),
          ),
          enter(
            SunArc(
              sunrise: data.daily.first.sunrise!,
              sunset: data.daily.first.sunset!,
              sunriseLabel: l.weatherSunrise,
              sunsetLabel: l.weatherSunset,
              sunriseTime: _fmtClock(data.daily.first.sunrise!, locale: l),
              sunsetTime: _fmtClock(data.daily.first.sunset!, locale: l),
              currentCondition: current.condition,
              moonPhase: data.daily.first.moonPhase,
            ),
          ),
          const SizedBox(height: WxTokens.space6),
        ],

        enter(
          _DailySection(
            days: data.daily,
            timezone: data.place.timezone,
            currentCondition: current.condition,
            accent: accent,
            units: units,
          ),
        ),

        // Air quality + pollen — only when the provider delivered it.
        if (data.airQuality != null) ...[
          const SizedBox(height: WxTokens.space6),
          enter(AirQualityCard(data: data.airQuality!)),
        ],
      ],
    );

    return Stack(
      children: [
        Positioned.fill(
          child: AnimatedWeatherBackground(
            condition: current.condition,
            temperatureC: current.temperature,
          ),
        ),
        onRefresh != null
            ? RefreshIndicator(
                onRefresh: onRefresh,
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

/// Gentle scroll parallax for the hero card.
///
/// As the feed scrolls up, the hero drifts down at a fraction of the scroll
/// speed and eases back slightly in scale + opacity — a cheap "recede into
/// the background" effect that adds depth without a heavy SliverAppBar. Driven
/// by an [AnimatedBuilder] on the existing [ScrollController]; no extra ticker.
class _HeroParallax extends StatelessWidget {
  const _HeroParallax({
    required this.controller,
    required this.child,
    required this.enabled,
  });

  final ScrollController controller;
  final Widget child;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    if (!enabled) return child;
    return AnimatedBuilder(
      animation: controller,
      child: child,
      builder: (context, child) {
        // Guard: before first layout the controller has no attached position.
        final offset = controller.hasClients ? controller.offset : 0.0;
        // Only react while the hero is still near the top of the viewport.
        final t = (offset / 240).clamp(0.0, 1.0);
        final dy = offset * 0.18; // drifts at ~18% of scroll speed
        final scale = 1 - 0.04 * t;
        final opacity = 1 - 0.35 * t;
        return Transform.translate(
          offset: Offset(0, dy),
          child: Transform.scale(
            scale: scale,
            alignment: Alignment.topCenter,
            child: Opacity(opacity: opacity, child: child),
          ),
        );
      },
    );
  }
}

class _MetricBento extends StatelessWidget {
  const _MetricBento({
    required this.current,
    required this.firstDay,
    required this.hourly,
    required this.timezone,
    required this.accent,
    required this.units,
    required this.l,
  });

  final CurrentWeather current;
  final DailyPoint? firstDay;
  final List<HourlyPoint> hourly;
  final String timezone;
  final Color accent;
  final UnitPrefs units;
  final AppL l;

  @override
  Widget build(BuildContext context) {
    final locale = Localizations.localeOf(context).toLanguageTag();
    final infoTint = _toneColor(context, MetricTone.info);
    final uvPeak = _uvPeak();
    final pressureInfo = _pressureInfo();
    final precip = _precipToday();
    final dayLength = _dayLength();

    // WIND — speed + gusts (secondary) + a needle pointing where it blows to.
    // The richest tile, so it leads the bento as a full-width featured hero.
    final wind = MetricCard(
      label: l.weatherWind,
      value: current.windSpeed != null
          ? fmtWind(current.windSpeed!, units, locale: locale)
          : '—',
      hint: current.windDirection?.cardinal,
      secondary: current.windGust != null
          ? '${l.weatherGust} ${fmtWind(current.windGust!, units, locale: locale)}'
          : null,
      icon: Icons.air,
      trailing: current.windDirection != null && (current.windSpeed ?? 0) > 0
          ? WindArrow(
              fromDegrees: current.windDirection!.degrees.toDouble(),
              color: infoTint,
            )
          : null,
      tone: MetricTone.info,
      live: true,
      featured: true,
      weatherAccent: accent,
      delay: 20.ms,
    );
    // HUMIDITY — % with dew point underneath.
    final humidity = MetricCard(
      label: l.weatherHumidity,
      value: '${current.humidity.round()}%',
      hint: current.dewPoint != null
          ? '${l.weatherDewpoint} ${tempValue(current.dewPoint!, units)}°'
          : null,
      icon: Icons.water_drop_outlined,
      progress: current.humidity / 100,
      tone: MetricTone.weather,
      weatherAccent: accent,
      delay: 80.ms,
    );
    // Dew point hint honours the temperature unit so a °F user sees a °F value.
    // UV — index + descriptor, plus today's peak hour derived from hourly.
    // (No progress bar here: the two supporting lines already carry the read,
    // and a bar on top would tip the tile from informative into cluttered.)
    final uv = MetricCard(
      label: l.weatherUv,
      value: current.uvIndex != null ? current.uvIndex!.round().toString() : '—',
      hint: _uvHint(current.uvIndex),
      secondary: uvPeak != null
          ? 'Peak ${DateFormatX.hour(uvPeak, timezone, locale)}'
          : null,
      icon: Icons.wb_sunny_outlined,
      tone: _uvTone(current.uvIndex),
      delay: 140.ms,
    );
    // PRESSURE — value + a rising / steady / falling barometric TREND, derived
    // by comparing the current reading with the forecast ~3h ahead (mirrors the
    // web's `pressureTrend`). The arrow icon makes the direction glanceable.
    final pressure = MetricCard(
      label: l.weatherPressure,
      value: current.pressure != null
          ? fmtPressure(current.pressure!, units, locale: locale)
          : '—',
      hint: pressureInfo?.label,
      icon: pressureInfo?.icon ?? Icons.speed_outlined,
      tone: MetricTone.neutral,
      delay: 200.ms,
    );
    // VISIBILITY — km + a plain-language category.
    final visibility = MetricCard(
      label: l.weatherVisibility,
      value: current.visibilityKm != null
          ? '${current.visibilityKm!.toStringAsFixed(0)} km'
          : '—',
      hint: _visibilityWord(current.visibilityKm),
      icon: Icons.visibility_outlined,
      tone: MetricTone.neutral,
      delay: 260.ms,
    );
    // PRECIPITATION — today's total with the day's max chance.
    final precipitation = MetricCard(
      label: l.weatherPrecipitation,
      value: fmtPrecip(precip.totalMm ?? 0, units, locale: locale),
      hint: precip.maxChance != null
          ? l.weatherPrecipitationChance(precip.maxChance!)
          : null,
      icon: Icons.grain,
      tone: (precip.maxChance ?? 0) >= 50 || (precip.totalMm ?? 0) > 0
          ? MetricTone.info
          : MetricTone.neutral,
      delay: 320.ms,
    );
    // FEELS LIKE — apparent temp with the delta from the dry-bulb reading.
    // The second featured tile: it anchors the wide cell of the mixed row.
    final feelsLike = MetricCard(
      label: _feelsLabel(l),
      value: '${tempValue(current.feelsLike, units)}°',
      hint: _feelsDelta(),
      icon: Icons.thermostat_outlined,
      tone: _feelsTone(),
      featured: true,
      weatherAccent: accent,
      delay: 380.ms,
    );
    // SUNRISE / SUNSET — times plus the resulting day length. Reads naturally
    // wide (two clock times side by side), so it closes the bento full-width.
    final sun = MetricCard(
      label: '${l.weatherSunrise} · ${l.weatherSunset}',
      value: firstDay?.sunrise != null && firstDay?.sunset != null
          ? '${_fmtTime(firstDay!.sunrise!)} · ${_fmtTime(firstDay!.sunset!)}'
          : '—',
      hint: dayLength,
      icon: current.isDay ? Icons.wb_twilight : Icons.bedtime_outlined,
      tone: MetricTone.warning,
      delay: 440.ms,
    );

    // Asymmetric bento — the "modern weather app" signature. Instead of a
    // uniform 2-col grid, tiles flow through four distinct rhythms:
    //   • a full-width WIND hero (featured)
    //   • a mixed row: wide FEELS-LIKE (featured) + narrower HUMIDITY
    //   • two even pairs (UV/Pressure, Visibility/Precip)
    //   • a full-width SUNRISE·SUNSET footer band
    //
    // Heights are pinned per band (not aspect ratios): the enriched tiles carry
    // up to two supporting lines + a progress bar whose height is independent of
    // width, so fixed extents keep everything fitting on 320–390 dp phones where
    // an aspect ratio would crush and overflow them. Widths are bounded by
    // Expanded, so the layout is fully deterministic and can't overflow
    // horizontally either.
    const gap = WxTokens.space3;
    const featuredH = 150.0; // hero / wide featured tiles (bigger value type)
    const standardH = 138.0; // the original compact tile extent
    // Closing band is shorter than a standard tile (its value is single-line)
    // but must still clear the 32 dp icon ring in the header row + the hint
    // line — 120 leaves headroom on a 320 dp phone.
    const sunH = 120.0;

    return Column(
      children: [
        // Band 1 — WIND hero, full width.
        SizedBox(height: featuredH, width: double.infinity, child: wind),
        const SizedBox(height: gap),
        // Band 2 — mixed widths: wide featured feels-like + narrower humidity.
        SizedBox(
          height: featuredH,
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(flex: 11, child: feelsLike),
              const SizedBox(width: gap),
              Expanded(flex: 9, child: humidity),
            ],
          ),
        ),
        const SizedBox(height: gap),
        // Band 3 — even pair.
        SizedBox(
          height: standardH,
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(child: uv),
              const SizedBox(width: gap),
              Expanded(child: pressure),
            ],
          ),
        ),
        const SizedBox(height: gap),
        // Band 4 — even pair.
        SizedBox(
          height: standardH,
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(child: visibility),
              const SizedBox(width: gap),
              Expanded(child: precipitation),
            ],
          ),
        ),
        const SizedBox(height: gap),
        // Band 5 — SUNRISE·SUNSET footer, full width.
        SizedBox(height: sunH, width: double.infinity, child: sun),
      ],
    );
  }

  // ---- derivations -------------------------------------------------------

  /// Time of the hour with the highest UV across the next ~24h of forecast.
  /// Returns null when no future hour carries a usable (>0) UV reading.
  DateTime? _uvPeak() {
    DateTime? at;
    double best = 0;
    final horizon = hourly.length < 24 ? hourly.length : 24;
    for (var i = 0; i < horizon; i++) {
      final uv = hourly[i].uvIndex;
      if (uv != null && uv > best) {
        best = uv;
        at = hourly[i].time;
      }
    }
    return best > 0 ? at : null;
  }

  /// Barometric TREND from the current reading vs the value ~3h out — the
  /// rising/steady/falling read a barometer needle gives, which forecasts
  /// change better than an absolute high/normal/low band. Delegates to the
  /// pure [pressureTrend]; returns null (no hint, plain icon) when there isn't
  /// enough data — exactly when the web hides its trend chip too.
  ({String label, IconData icon})? _pressureInfo() {
    switch (pressureTrend(current.pressure, hourly)) {
      case PressureTrend.rising:
        return (label: 'Rising', icon: Icons.trending_up);
      case PressureTrend.falling:
        return (label: 'Falling', icon: Icons.trending_down);
      case PressureTrend.steady:
        return (label: 'Steady', icon: Icons.trending_flat);
      case null:
        return null;
    }
  }

  /// Today's accumulated precipitation + the peak hourly chance, from the
  /// first daily point (falls back to current observation for the amount).
  ({double? totalMm, int? maxChance}) _precipToday() {
    final total = firstDay?.precipitationMm ?? current.precipitationMm;
    final chance = firstDay?.precipitationProbability;
    return (totalMm: total, maxChance: chance);
  }

  /// Daylight span as "Xh Ym", or null when sun times are missing.
  String? _dayLength() {
    final sr = firstDay?.sunrise;
    final ss = firstDay?.sunset;
    if (sr == null || ss == null) return null;
    final mins = ss.difference(sr).inMinutes;
    if (mins <= 0) return null;
    final h = mins ~/ 60;
    final m = mins % 60;
    return '${h}h ${m.toString().padLeft(2, '0')}m daylight';
  }

  /// Signed difference between feels-like and the dry-bulb temperature. The
  /// delta is a temperature *difference*, so for °F it scales by 1.8 only (no
  /// +32 offset); the "vs X°" reference is a real reading, so it goes through
  /// [tempValue].
  String? _feelsDelta() {
    final isF = units.temperature == TempUnit.f;
    final rawDelta = current.feelsLike - current.temperature;
    final d = (isF ? rawDelta * 1.8 : rawDelta).round();
    if (d == 0) return 'Same as actual';
    final sign = d > 0 ? '+' : '−';
    return '$sign${d.abs()}° vs ${tempValue(current.temperature, units)}°';
  }

  /// Warm tone when it feels hotter than it is, cool/info when colder.
  MetricTone _feelsTone() {
    final d = current.feelsLike - current.temperature;
    if (d >= 2) return MetricTone.warning;
    if (d <= -2) return MetricTone.info;
    return MetricTone.neutral;
  }

  String _feelsLabel(AppL l) {
    // The localised string is a template ("Feels like {value}"); strip the
    // placeholder so the tile label reads cleanly without a trailing value.
    final raw = l.weatherFeelsLike('').replaceAll(RegExp(r'\s+'), ' ').trim();
    return raw.isEmpty ? 'Feels like' : raw;
  }

  Color _toneColor(BuildContext context, MetricTone tone) {
    final scheme = Theme.of(context).colorScheme;
    switch (tone) {
      case MetricTone.weather: return accent;
      case MetricTone.success: return const Color(0xFF22C55E);
      case MetricTone.warning: return const Color(0xFFF59E0B);
      case MetricTone.danger:  return const Color(0xFFEF4444);
      case MetricTone.info:    return const Color(0xFF38BDF8);
      case MetricTone.neutral: return scheme.onSurface.withValues(alpha: 0.7);
    }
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

  static String? _visibilityWord(double? km) {
    if (km == null) return null;
    if (km >= 20) return 'Crystal clear';
    if (km >= 10) return 'Clear';
    if (km >= 4)  return 'Moderate';
    if (km >= 1)  return 'Hazy';
    return 'Poor';
  }

  static MetricTone _uvTone(double? uv) {
    if (uv == null) return MetricTone.neutral;
    if (uv >= 8) return MetricTone.danger;
    if (uv >= 3) return MetricTone.warning;
    return MetricTone.success;
  }
}

/// Moon-phase chip shown beside the sunrise/sunset header. Reads the
/// previously-unrendered `daily.moonPhase` (0 = new … 0.5 = full … 1 = new).
class _MoonChip extends StatelessWidget {
  const _MoonChip({required this.phase});
  final double phase;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final tint = scheme.onSurface;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: tint.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(WxTokens.radiusPill),
        border: Border.all(color: tint.withValues(alpha: 0.12)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(_glyph(phase), style: const TextStyle(fontSize: 14)),
          const SizedBox(width: 6),
          Text(
            _label(phase),
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
              color: scheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }

  static String _glyph(double p) {
    if (p < 0.0625 || p >= 0.9375) return '🌑';
    if (p < 0.1875) return '🌒';
    if (p < 0.3125) return '🌓';
    if (p < 0.4375) return '🌔';
    if (p < 0.5625) return '🌕';
    if (p < 0.6875) return '🌖';
    if (p < 0.8125) return '🌗';
    return '🌘';
  }

  static String _label(double p) {
    if (p < 0.0625 || p >= 0.9375) return 'New';
    if (p < 0.1875) return 'Waxing crescent';
    if (p < 0.3125) return 'First quarter';
    if (p < 0.4375) return 'Waxing gibbous';
    if (p < 0.5625) return 'Full';
    if (p < 0.6875) return 'Waning gibbous';
    if (p < 0.8125) return 'Last quarter';
    return 'Waning crescent';
  }
}

/// Daily forecast with a 7 ⇄ 14 day expand toggle. The backend always ships 14
/// days, so revealing the rest is a pure client-side reveal — no refetch.
class _DailySection extends StatefulWidget {
  const _DailySection({
    required this.days,
    required this.timezone,
    required this.currentCondition,
    required this.units,
    this.accent,
  });

  final List<DailyPoint> days;
  final String timezone;
  final String currentCondition;
  final UnitPrefs units;
  final Color? accent;

  @override
  State<_DailySection> createState() => _DailySectionState();
}

class _DailySectionState extends State<_DailySection> {
  static const _collapsed = 7;
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    final canExpand = widget.days.length > _collapsed;
    final shown = (_expanded || !canExpand)
        ? widget.days
        : widget.days.take(_collapsed).toList(growable: false);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeader(
          eyebrow: '${shown.length} days',
          title: l.forecastDaily(shown.length),
          accent: widget.accent,
          action: canExpand
              ? _ExpandToggle(
                  expanded: _expanded,
                  fullCount: widget.days.length,
                  onTap: () => setState(() => _expanded = !_expanded),
                )
              : null,
        ),
        AnimatedSize(
          duration: WxTokens.durationFlow,
          curve: WxTokens.curveStandard,
          alignment: Alignment.topCenter,
          child: DailyForecast(
            key: ValueKey(shown.length),
            days: shown,
            timezone: widget.timezone,
            currentCondition: widget.currentCondition,
            units: widget.units,
          ),
        ),
      ],
    );
  }
}

/// Pill toggle that flips the daily list between its collapsed (7) and full
/// length. Theme-tinted so it reads on both the dark glass and the light card.
class _ExpandToggle extends StatelessWidget {
  const _ExpandToggle({
    required this.expanded,
    required this.fullCount,
    required this.onTap,
  });

  final bool expanded;
  final int fullCount;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final tint = scheme.onSurface;
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: tint.withValues(alpha: 0.07),
          borderRadius: BorderRadius.circular(WxTokens.radiusPill),
          border: Border.all(color: tint.withValues(alpha: 0.12)),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              expanded ? '7 days' : '$fullCount days',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: scheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(width: 4),
            Icon(
              expanded ? Icons.expand_less : Icons.expand_more,
              size: 16,
              color: scheme.onSurfaceVariant,
            ),
          ],
        ),
      ),
    );
  }
}
