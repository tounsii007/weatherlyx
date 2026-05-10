import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../data/providers/weather_provider.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/animated_weather_background.dart';
import '../../widgets/daily_grid.dart';
import '../../widgets/glass_card.dart';
import '../../widgets/hourly_strip.dart';
import '../../widgets/offline_banner.dart';

class ForecastScreen extends ConsumerWidget {
  const ForecastScreen({super.key, required this.placeId});
  final int placeId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppL.of(context);
    final wx = ref.watch(weatherForPlaceProvider(placeId));

    return Scaffold(
      extendBodyBehindAppBar: true,
      appBar: AppBar(title: Text(l.appName)),
      body: wx.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Text(l.errorsGeneric, textAlign: TextAlign.center),
          ),
        ),
        data: (data) {
          return Stack(
            children: [
              Positioned.fill(
                child: AnimatedWeatherBackground(condition: data.current.condition),
              ),
              ListView(
                padding: const EdgeInsets.fromLTRB(16, 100, 16, 24),
                children: [
                  if (data.meta.stale) ...[
                    OfflineBanner(ageSeconds: data.meta.ageSeconds),
                    const SizedBox(height: 12),
                  ],
                  GlassCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${data.place.name}, ${data.place.country}',
                          style: const TextStyle(fontSize: 13, letterSpacing: 1.5),
                        ),
                        const SizedBox(height: 12),
                        Text(
                          '${data.current.temperature.toStringAsFixed(0)}°',
                          style: Theme.of(context).textTheme.displayLarge,
                        ),
                        const SizedBox(height: 6),
                        Text(
                          l.weatherFeelsLike(
                            '${data.current.feelsLike.toStringAsFixed(0)}°',
                          ),
                          style: const TextStyle(fontSize: 14, color: Colors.white70),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  HourlyStrip(hours: data.hourly, timezone: data.place.timezone),
                  const SizedBox(height: 20),
                  DailyGrid(days: data.daily, timezone: data.place.timezone),
                ],
              ),
            ],
          );
        },
      ),
    );
  }
}
