import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../core/intl/date_format_x.dart';
import '../core/theme/tokens.dart';
import '../core/theme/weather_palette.dart';
import '../core/units/units.dart';
import '../data/models/weather.dart';
import '../l10n/gen/app_localizations.dart';
import 'primitives/surface.dart';

/// DailyForecast — multi-day list with normalised min/max bars.
///
/// Improvements over the original DailyGrid:
///   - "Today" + "Tomorrow" labels for the first two rows
///   - Weekend rows tinted softly (Sat/Sun) with the current accent
///   - Animated bar reveal staggered per row
///   - Rain-probability chip under the day name when > 30%
///   - Larger touch targets (52px vs 40px in original)
class DailyForecast extends StatelessWidget {
  const DailyForecast({
    super.key,
    required this.days,
    required this.timezone,
    required this.currentCondition,
    this.units = UnitPrefs.metric,
  });

  final List<DailyPoint> days;
  final String timezone;
  final String currentCondition;

  /// Display-unit preferences (min/max temps + the meta-strip wind/precip).
  /// Defaults to metric so existing call sites stay valid.
  final UnitPrefs units;

  @override
  Widget build(BuildContext context) {
    if (days.isEmpty) return const SizedBox.shrink();
    final l = AppL.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final accent = WeatherPalette.accent(currentCondition);
    final glow = WeatherPalette.glow(currentCondition);

    final tMin = days.map((d) => d.temperatureMin).reduce((a, b) => a < b ? a : b);
    final tMax = days.map((d) => d.temperatureMax).reduce((a, b) => a > b ? a : b);
    final range = (tMax - tMin).clamp(1, 100).toDouble();

    return Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: EdgeInsets.zero,
      child: Column(
        children: [
          for (var i = 0; i < days.length; i++) ...[
            if (i > 0)
              Divider(
                height: 1,
                thickness: 1,
                color: Colors.white.withValues(alpha: 0.07),
              ),
            _Row(
              day: days[i],
              index: i,
              isToday: DateFormatX.isToday(days[i].date, timezone),
              label: _labelFor(i, days[i], timezone, locale, l),
              tMin: tMin,
              range: range,
              accent: accent,
              glow: glow,
              units: units,
            ),
          ],
        ],
      ),
    );
  }

  String _labelFor(int i, DailyPoint d, String tz, String locale, AppL l) {
    if (i == 0) return l.forecastToday;
    if (i == 1) return l.forecastTomorrow;
    return DateFormatX.weekdayShort(d.date, tz, locale);
  }
}

class _Row extends StatelessWidget {
  const _Row({
    required this.day,
    required this.index,
    required this.isToday,
    required this.label,
    required this.tMin,
    required this.range,
    required this.accent,
    required this.glow,
    required this.units,
  });

  final DailyPoint day;
  final int index;
  final bool isToday;
  final String label;
  final double tMin;
  final double range;
  final Color accent;
  final Color glow;
  final UnitPrefs units;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final weekday = day.date.weekday;
    final isWeekend = weekday == DateTime.saturday || weekday == DateTime.sunday;
    final chance = day.precipitationProbability ?? 0;
    final showRain = chance > 30;

    return Container(
      decoration: BoxDecoration(
        color: isWeekend ? accent.withValues(alpha: 0.045) : null,
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: WxTokens.space4, vertical: 11),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                SizedBox(
                  width: 78,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        label,
                        style: TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w600,
                          color: isToday ? accent : null,
                        ),
                      ),
                      if (showRain) ...[
                        const SizedBox(height: 2),
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.water_drop_outlined,
                              size: 10,
                              color: _rainColor,
                            ),
                            const SizedBox(width: 2),
                            Text(
                              '$chance%',
                              style: const TextStyle(
                                fontSize: 10.5,
                                color: _rainColor,
                                fontFeatures: [FontFeature.tabularFigures()],
                              ),
                            ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
                Icon(
                  _iconFor(day.condition),
                  size: 20,
                  color: scheme.onSurface.withValues(alpha: 0.85),
                ),
                const SizedBox(width: WxTokens.space3),
                Expanded(
                  child: _buildBar(context),
                ),
                const SizedBox(width: WxTokens.space3),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerRight,
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        '${tempValue(day.temperatureMin, units)}°',
                        style: TextStyle(
                          fontSize: 13.5,
                          color: scheme.onSurface.withValues(alpha: 0.55),
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                      const SizedBox(width: 10),
                      Text(
                        '${tempValue(day.temperatureMax, units)}°',
                        style: const TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w600,
                          fontFeatures: [FontFeature.tabularFigures()],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            _MetaStrip(day: day, units: units),
          ],
        ),
      ),
    );
  }

  static const _rainColor = Color(0xFF38BDF8);

  /// The min/max range bar with a staggered per-row reveal. Under reduced
  /// motion the bar is rendered at rest; otherwise it fades and slides in
  /// with a springy settle (curveSpring) cascaded by row index.
  Widget _buildBar(BuildContext context) {
    final bar = _Bar(
      min: day.temperatureMin,
      max: day.temperatureMax,
      rangeMin: tMin,
      rangeSpan: range,
      glow: glow,
    );

    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    if (reduced) return bar;

    return bar.animate(delay: (45 * index).ms).fadeIn(duration: 300.ms).slideX(
          begin: -0.06,
          end: 0,
          duration: 420.ms,
          curve: WxTokens.curveSpring,
        );
  }

  IconData _iconFor(String c) {
    switch (c) {
      case 'clear-day':            return Icons.wb_sunny_outlined;
      case 'clear-night':          return Icons.nightlight_outlined;
      case 'partly-cloudy-day':
      case 'partly-cloudy-night':  return Icons.wb_cloudy_outlined;
      case 'cloudy':
      case 'overcast':             return Icons.cloud_outlined;
      case 'fog':
      case 'haze':                 return Icons.foggy;
      case 'drizzle':
      case 'rain':                 return Icons.water_drop_outlined;
      case 'heavy-rain':           return Icons.thunderstorm_outlined;
      case 'snow':
      case 'heavy-snow':
      case 'sleet':                return Icons.ac_unit;
      case 'thunderstorm':
      case 'thunderstorm-rain':    return Icons.bolt_outlined;
      default:                     return Icons.help_outline;
    }
  }
}

/// Compact secondary strip beneath each daily row — precip amount, max wind
/// and max UV as tiny muted glyphs, plus a thin chance-of-rain indicator.
/// Indented to sit under the temperature bar so it reads as that row's
/// supporting detail. Renders nothing when the day carries no extra signal.
class _MetaStrip extends StatelessWidget {
  const _MetaStrip({required this.day, required this.units});
  final DailyPoint day;
  final UnitPrefs units;

  static const _rainColor = Color(0xFF38BDF8);

  @override
  Widget build(BuildContext context) {
    final locale = Localizations.localeOf(context).toLanguageTag();
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    final chance = day.precipitationProbability;
    final mm = day.precipitationMm ?? 0;
    final wind = day.windSpeedMax;
    final uv = day.uvIndexMax;

    final items = <Widget>[];

    // Precip amount (only when measurable) — the chance already shows in the
    // day column, so here we add the "how much" the column can't.
    if (mm > 0) {
      items.add(
        _chip(
          icon: Icons.umbrella_outlined,
          text: fmtPrecip(mm, units, locale: locale),
          color: _rainColor,
        ),
      );
    }
    if (wind != null) {
      items.add(
        _chip(
          icon: Icons.air,
          text: fmtWind(wind, units, locale: locale),
          color: muted,
        ),
      );
    }
    if (uv != null && uv >= 1) {
      items.add(
        _chip(
          icon: Icons.wb_sunny_outlined,
          text: 'UV ${uv.round()}',
          color: _uvColor(uv),
        ),
      );
    }

    // A hairline chance-of-rain track — present whenever we have a probability,
    // giving an at-a-glance wetness read even on rows with no measurable mm.
    final showBar = chance != null && chance > 0;
    if (items.isEmpty && !showBar) return const SizedBox.shrink();

    return Padding(
      // 78 (day col) + 20 (condition icon) + 12 (gap) to align under the bar.
      padding: const EdgeInsets.only(left: 110, top: 6),
      child: Row(
        children: [
          if (showBar) ...[
            _ChanceBar(chance: chance, color: _rainColor),
            const SizedBox(width: WxTokens.space3),
          ],
          Expanded(
            child: Wrap(
              spacing: 10,
              runSpacing: 2,
              children: items,
            ),
          ),
        ],
      ),
    );
  }

  Widget _chip({
    required IconData icon,
    required String text,
    required Color color,
  }) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 11, color: color),
        const SizedBox(width: 3),
        Text(
          text,
          style: TextStyle(
            fontSize: 10.5,
            color: color,
            fontFeatures: const [FontFeature.tabularFigures()],
          ),
        ),
      ],
    );
  }

  static Color _uvColor(double uv) {
    if (uv >= 8) return const Color(0xFFEF4444);
    if (uv >= 6) return const Color(0xFFF59E0B);
    if (uv >= 3) return const Color(0xFFFBBF24);
    return const Color(0xFF22C55E);
  }
}

/// A short, thin chance-of-rain pill whose fill width tracks the probability.
class _ChanceBar extends StatelessWidget {
  const _ChanceBar({required this.chance, required this.color});
  final int chance;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final track = Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.08);
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    final bar = SizedBox(
      width: 34,
      height: 3,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(WxTokens.radiusPill),
        child: Stack(
          children: [
            Container(color: track),
            FractionallySizedBox(
              widthFactor: (chance / 100).clamp(0.0, 1.0),
              child: Container(
                decoration: BoxDecoration(
                  color: color,
                  borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                ),
              ),
            ),
          ],
        ),
      ),
    );
    if (reduced) return bar;
    return bar.animate().fadeIn(duration: 320.ms);
  }
}

class _Bar extends StatelessWidget {
  const _Bar({
    required this.min,
    required this.max,
    required this.rangeMin,
    required this.rangeSpan,
    required this.glow,
  });

  final double min, max, rangeMin, rangeSpan;
  final Color glow;

  // On-brand cool→warm→hot ramp, mapped to the Aurora semantic tokens
  // (info / warning / danger — the exact triplet the web bar uses via
  // `from-info via-warning to-danger`). Kept as named constants like the
  // metric/pill tone colours since `warning` has no ColorScheme slot.
  static const _cool = Color(0xFF41B4FB); // --info  203 96% 62%
  static const _warm = Color(0xFFFCAD36); // --warning 36 97% 60%
  static const _hot = Color(0xFFF25065); // --danger 352 86% 63%

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (_, c) {
      final w = c.maxWidth;
      final left = ((min - rangeMin) / rangeSpan) * w;
      final width = ((max - min) / rangeSpan) * w;
      // Sample the global ramp at THIS day's min/max so a cool day stays
      // blue→teal and a hot day glows amber→red, instead of every bar
      // showing the full spectrum regardless of its actual temperatures.
      final tLo = ((min - rangeMin) / rangeSpan).clamp(0.0, 1.0);
      final tHi = ((max - rangeMin) / rangeSpan).clamp(0.0, 1.0);
      return Container(
        height: 6,
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.08),
          borderRadius: BorderRadius.circular(WxTokens.radiusPill),
        ),
        child: Stack(
          children: [
            Positioned(
              left: left.clamp(0, w),
              width: width.clamp(2, w),
              top: 0,
              bottom: 0,
              child: Container(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [_rampAt(tLo), _rampAt(tHi)],
                  ),
                  borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                  boxShadow: [
                    // Wide tinted bloom so the bar feels lit from within…
                    BoxShadow(
                      color: glow.withValues(alpha: 0.32),
                      blurRadius: 10,
                      spreadRadius: -3,
                    ),
                    // …plus a tight halo hugging the pill for definition.
                    BoxShadow(
                      color: _rampAt(tHi).withValues(alpha: 0.45),
                      blurRadius: 4,
                      spreadRadius: -2,
                    ),
                  ],
                ),
                // Thin top sheen — a glassy highlight along the upper edge that
                // gives the bar a rounded, three-dimensional read.
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [
                        Colors.white.withValues(alpha: 0.35),
                        Colors.white.withValues(alpha: 0.0),
                      ],
                      stops: const [0.0, 0.55],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      );
    },);
  }

  /// Two-segment lerp across the cool→warm→hot ramp (info→warning→danger).
  static Color _rampAt(double t) => t <= 0.5
      ? Color.lerp(_cool, _warm, t * 2)!
      : Color.lerp(_warm, _hot, (t - 0.5) * 2)!;
}
