import 'package:flutter/material.dart';

import '../data/models/weather.dart';
import 'glass_card.dart';

/// Compact card used in the Compare screen and (later) the Favorites list.
/// Shows: place name, current temp + condition, today's min/max, precip %.
class ForecastSummaryCard extends StatelessWidget {
  const ForecastSummaryCard({super.key, required this.weather, this.onTap});

  final WeatherResponse weather;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final cur = weather.current;
    final today = weather.daily.isNotEmpty ? weather.daily.first : null;

    return GlassCard(
      padding: const EdgeInsets.all(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Padding(
          padding: const EdgeInsets.all(2),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                weather.place.name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 16),
              ),
              Text(
                weather.place.country,
                style: const TextStyle(color: Colors.white60, fontSize: 12),
              ),
              const SizedBox(height: 10),
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    '${cur.temperature.toStringAsFixed(0)}°',
                    style: const TextStyle(
                      fontSize: 36,
                      fontFeatures: [FontFeature.tabularFigures()],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Text(
                      cur.condition,
                      style: const TextStyle(color: Colors.white70, fontSize: 13),
                    ),
                  ),
                ],
              ),
              if (today != null) ...[
                const SizedBox(height: 6),
                Text(
                  '${today.temperatureMin.toStringAsFixed(0)}° / ${today.temperatureMax.toStringAsFixed(0)}°'
                  '${today.precipitationProbability != null && today.precipitationProbability! > 10 ? '  ·  ${today.precipitationProbability}%' : ''}',
                  style: const TextStyle(color: Colors.white60, fontSize: 12),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
