import 'package:flutter/material.dart';

import '../core/intl/date_format_x.dart';
import '../data/models/weather.dart';
import '../l10n/gen/app_localizations.dart';
import 'glass_card.dart';

class DailyGrid extends StatelessWidget {
  const DailyGrid({
    super.key,
    required this.days,
    required this.timezone,
  });

  final List<DailyPoint> days;
  final String timezone;

  @override
  Widget build(BuildContext context) {
    if (days.isEmpty) return const SizedBox.shrink();
    final locale = Localizations.localeOf(context).toLanguageTag();
    final l = AppL.of(context);

    final tMin = days.map((d) => d.temperatureMin).reduce((a, b) => a < b ? a : b);
    final tMax = days.map((d) => d.temperatureMax).reduce((a, b) => a > b ? a : b);
    final range = (tMax - tMin).clamp(1, 100).toDouble();

    return GlassCard(
      padding: EdgeInsets.zero,
      child: Column(
        children: [
          for (var i = 0; i < days.length; i++) ...[
            if (i > 0) const Divider(height: 1, thickness: 1, color: Color(0x1AFFFFFF)),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              child: Row(
                children: [
                  SizedBox(
                    width: 64,
                    child: Text(
                      DateFormatX.isToday(days[i].date, timezone)
                          ? l.forecastToday
                          : DateFormatX.weekdayShort(days[i].date, timezone, locale),
                      style: const TextStyle(fontWeight: FontWeight.w500),
                    ),
                  ),
                  Icon(_iconFor(days[i].condition), size: 18, color: Colors.white70),
                  const SizedBox(width: 10),
                  Expanded(
                    child: _Bar(
                      min: days[i].temperatureMin,
                      max: days[i].temperatureMax,
                      rangeMin: tMin,
                      rangeSpan: range,
                    ),
                  ),
                  const SizedBox(width: 12),
                  // FittedBox scales the min/max pair down if a worst-case
                  // sub-zero two-digit reading wouldn't otherwise fit. The
                  // intrinsic width drives the parent layout so we don't need
                  // a fragile fixed SizedBox here.
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: Alignment.centerRight,
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text('${days[i].temperatureMin.toStringAsFixed(0)}°',
                            style: const TextStyle(
                              color: Colors.white60,
                              fontFeatures: [FontFeature.tabularFigures()],
                            ),),
                        const SizedBox(width: 8),
                        Text('${days[i].temperatureMax.toStringAsFixed(0)}°',
                            style: const TextStyle(
                              fontWeight: FontWeight.w500,
                              fontFeatures: [FontFeature.tabularFigures()],
                            ),),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  IconData _iconFor(String c) {
    switch (c) {
      case 'clear-day':           return Icons.wb_sunny_outlined;
      case 'clear-night':         return Icons.nightlight_outlined;
      case 'partly-cloudy-day':
      case 'partly-cloudy-night': return Icons.wb_cloudy_outlined;
      case 'cloudy':
      case 'overcast':            return Icons.cloud_outlined;
      case 'fog':                 return Icons.foggy;
      case 'drizzle':
      case 'rain':                return Icons.water_drop_outlined;
      case 'heavy-rain':          return Icons.thunderstorm_outlined;
      case 'snow':
      case 'heavy-snow':
      case 'sleet':               return Icons.ac_unit;
      case 'thunderstorm':
      case 'thunderstorm-rain':   return Icons.bolt_outlined;
      default:                    return Icons.help_outline;
    }
  }
}

class _Bar extends StatelessWidget {
  const _Bar({
    required this.min,
    required this.max,
    required this.rangeMin,
    required this.rangeSpan,
  });
  final double min, max, rangeMin, rangeSpan;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (_, c) {
      final w = c.maxWidth;
      final left = ((min - rangeMin) / rangeSpan) * w;
      final width = ((max - min) / rangeSpan) * w;
      return Container(
        height: 6,
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.10),
          borderRadius: BorderRadius.circular(3),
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
                  borderRadius: BorderRadius.circular(3),
                ),
              ),
            ),
          ],
        ),
      );
    },);
  }
}
