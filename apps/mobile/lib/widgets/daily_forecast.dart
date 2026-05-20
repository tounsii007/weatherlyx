import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../core/intl/date_format_x.dart';
import '../core/theme/tokens.dart';
import '../core/theme/weather_palette.dart';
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
  });

  final List<DailyPoint> days;
  final String timezone;
  final String currentCondition;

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
  });

  final DailyPoint day;
  final int index;
  final bool isToday;
  final String label;
  final double tMin;
  final double range;
  final Color accent;
  final Color glow;

  @override
  Widget build(BuildContext context) {
    final weekday = day.date.weekday;
    final isWeekend = weekday == DateTime.saturday || weekday == DateTime.sunday;
    final showRain = day.precipitationProbability != null &&
        day.precipitationProbability! > 30;

    return Container(
      decoration: BoxDecoration(
        color: isWeekend ? accent.withValues(alpha: 0.045) : null,
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: WxTokens.space4, vertical: 12),
        child: Row(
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
                          color: Color(0xFF38BDF8),
                        ),
                        const SizedBox(width: 2),
                        Text(
                          '${day.precipitationProbability!.round()}%',
                          style: const TextStyle(
                            fontSize: 10.5,
                            color: Color(0xFF38BDF8),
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
              color: Colors.white.withValues(alpha: 0.85),
            ),
            const SizedBox(width: WxTokens.space3),
            Expanded(
              child: _Bar(
                min: day.temperatureMin,
                max: day.temperatureMax,
                rangeMin: tMin,
                rangeSpan: range,
                glow: glow,
              ).animate(delay: (40 * index).ms).fadeIn(duration: 280.ms).slideX(
                    begin: -0.05,
                    end: 0,
                    duration: 320.ms,
                    curve: WxTokens.curveStandard,
                  ),
            ),
            const SizedBox(width: WxTokens.space3),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerRight,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    '${day.temperatureMin.round()}°',
                    style: TextStyle(
                      fontSize: 13.5,
                      color: Colors.white.withValues(alpha: 0.55),
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Text(
                    '${day.temperatureMax.round()}°',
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
      ),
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

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (_, c) {
      final w = c.maxWidth;
      final left = ((min - rangeMin) / rangeSpan) * w;
      final width = ((max - min) / rangeSpan) * w;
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
                  gradient: const LinearGradient(
                    colors: [Color(0xFF38BDF8), Color(0xFFFBBF24), Color(0xFFEF4444)],
                  ),
                  borderRadius: BorderRadius.circular(WxTokens.radiusPill),
                  boxShadow: [
                    BoxShadow(
                      color: glow.withValues(alpha: 0.4),
                      blurRadius: 6,
                      spreadRadius: -2,
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      );
    },);
  }
}
