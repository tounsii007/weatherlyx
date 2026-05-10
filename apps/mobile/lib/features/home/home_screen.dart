import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../data/models/weather.dart';
import '../../data/providers/weather_provider.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/animated_weather_background.dart';
import '../../widgets/daily_grid.dart';
import '../../widgets/glass_card.dart';
import '../../widgets/hourly_strip.dart';
import '../../widgets/offline_banner.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppL.of(context);
    final coords = ref.watch(currentLocationProvider);

    return Scaffold(
      extendBodyBehindAppBar: true,
      appBar: AppBar(
        title: Text(l.appName),
        actions: [
          IconButton(
            icon: const Icon(Icons.search),
            tooltip: l.commonSearch,
            onPressed: () => context.push('/search'),
          ),
          IconButton(
            icon: const Icon(Icons.compare_arrows),
            tooltip: l.compareTitle,
            onPressed: () => context.push('/compare'),
          ),
          IconButton(
            icon: const Icon(Icons.map_outlined),
            tooltip: l.navRadar,
            onPressed: () => context.push('/radar'),
          ),
          IconButton(
            icon: const Icon(Icons.tune),
            tooltip: l.navSettings,
            onPressed: () => context.push('/settings'),
          ),
        ],
      ),
      body: coords.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => _Error(message: l.errorsGeneric),
        data: (loc) {
          if (loc == null) {
            return _LocationDenied(message: l.errorsLocationDenied);
          }
          final wx = ref.watch(weatherForCoordsProvider(loc));
          return wx.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => _Error(message: l.errorsGeneric),
            data: (data) => _Dashboard(data: data),
          );
        },
      ),
    );
  }
}

class _Dashboard extends StatelessWidget {
  const _Dashboard({required this.data});
  final WeatherResponse data;

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        Positioned.fill(child: AnimatedWeatherBackground(condition: data.current.condition)),
        RefreshIndicator(
          onRefresh: () async {
            // Riverpod will re-run the family provider on a coordinate change; this is a hint.
            await Future<void>.delayed(const Duration(milliseconds: 300));
          },
          child: ListView(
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
                      AppL.of(context).weatherFeelsLike(
                        '${data.current.feelsLike.toStringAsFixed(0)}°',
                      ),
                      style: const TextStyle(fontSize: 14, color: Colors.white70),
                    ),
                  ],
                ),
              ).animate().fadeIn(duration: 400.ms).moveY(begin: 12, duration: 400.ms),
              const SizedBox(height: 20),
              HourlyStrip(hours: data.hourly, timezone: data.place.timezone),
              const SizedBox(height: 20),
              DailyGrid(days: data.daily, timezone: data.place.timezone),
            ],
          ),
        ),
      ],
    );
  }
}

class _Error extends StatelessWidget {
  const _Error({required this.message});
  final String message;
  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(message, textAlign: TextAlign.center),
        ),
      );
}

class _LocationDenied extends StatelessWidget {
  const _LocationDenied({required this.message});
  final String message;
  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.location_off, size: 48),
              const SizedBox(height: 16),
              Text(message, textAlign: TextAlign.center),
              const SizedBox(height: 24),
              FilledButton(
                onPressed: () => GoRouter.of(context).push('/search'),
                child: Text(AppL.of(context).commonSearch),
              ),
            ],
          ),
        ),
      );
}
