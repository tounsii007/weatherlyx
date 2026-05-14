import 'package:flutter/material.dart';

import '../core/intl/date_format_x.dart';
import '../data/models/weather.dart';
import '../l10n/gen/app_localizations.dart';
import 'glass_card.dart';

class HourlyStrip extends StatelessWidget {
  const HourlyStrip({
    super.key,
    required this.hours,
    required this.timezone,
  });

  final List<HourlyPoint> hours;
  final String timezone;

  @override
  Widget build(BuildContext context) {
    final locale = Localizations.localeOf(context).toLanguageTag();
    final l = AppL.of(context);
    if (hours.isEmpty) return const SizedBox.shrink();

    return GlassCard(
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
      child: SizedBox(
        height: 110,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 8),
          itemCount: hours.length.clamp(0, 24),
          separatorBuilder: (_, __) => const SizedBox(width: 8),
          itemBuilder: (ctx, i) {
            final h = hours[i];
            final label = i == 0
                ? l.forecastNow
                : DateFormatX.hour(h.time, timezone, locale);
            return Container(
              width: 64,
              padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.06),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
              ),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(label,
                      style: const TextStyle(fontSize: 11, color: Colors.white70),),
                  const SizedBox(height: 4),
                  Icon(_iconFor(h.condition, h.isDay),
                      size: 20, color: Colors.white70,),
                  const SizedBox(height: 4),
                  Text('${h.temperature.toStringAsFixed(0)}°',
                      style: const TextStyle(
                        fontSize: 14,
                        fontFeatures: [FontFeature.tabularFigures()],
                      ),),
                  if (h.precipitationProbability != null && h.precipitationProbability! > 10) ...[
                    const SizedBox(height: 2),
                    Text('${h.precipitationProbability}%',
                        style: const TextStyle(
                          fontSize: 11,
                          color: Color(0xFF38BDF8),
                          fontFeatures: [FontFeature.tabularFigures()],
                        ),),
                  ],
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  IconData _iconFor(String c, bool day) {
    switch (c) {
      case 'clear-day':            return Icons.wb_sunny_outlined;
      case 'clear-night':          return Icons.nightlight_outlined;
      case 'partly-cloudy-day':    return Icons.wb_cloudy_outlined;
      case 'partly-cloudy-night':  return Icons.cloud_outlined;
      case 'cloudy':
      case 'overcast':             return Icons.cloud_outlined;
      case 'fog':                  return Icons.foggy;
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
