import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme/tokens.dart';
import '../../core/theme/weather_palette.dart';
import '../../data/models/weather.dart';
import '../../data/providers/favorites_provider.dart';
import '../../data/providers/weather_provider.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/primitives/surface.dart';

/// CompareScreen — side-by-side weather for saved favourites.
///
/// Visual updates:
///   - Empty state in a Surface card that springs in, with a popping compass
///     icon and primary tint
///   - Tiles use the new Surface tier-2 with a per-tile weather-glow halo
///   - Animated condition icon with weather-tinted drop shadow
///   - Springy staggered tile reveal (capped 60ms cascade); each tile is
///     keyed on its place id so add/remove diffs cleanly
///   - Dismissible swipe-to-remove with a smooth token-timed collapse
///
/// All motion is gated on [MediaQuery.disableAnimations].
class CompareScreen extends ConsumerWidget {
  const CompareScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppL.of(context);
    final favoritesAsync = ref.watch(favoritesProvider);

    return Scaffold(
      appBar: AppBar(
        title: Text(l.compareTitle),
        actions: [
          IconButton(
            icon: const Icon(Icons.add_location_alt_outlined),
            tooltip: l.compareAddCity,
            onPressed: () => context.push('/search'),
          ),
        ],
      ),
      body: favoritesAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text(l.errorsGeneric)),
        data: (favorites) {
          if (favorites.length < 2) return _EmptyState(l: l);
          return _CompareGrid(places: favorites);
        },
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.l});
  final AppL l;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;

    Widget badge = Container(
      width: 64,
      height: 64,
      decoration: BoxDecoration(
        color: scheme.primary.withValues(alpha: 0.12),
        shape: BoxShape.circle,
      ),
      child: Icon(Icons.compare_arrows, size: 30, color: scheme.primary),
    );
    if (!reduced) {
      // Compass icon pops in with a spring overshoot just after the card.
      badge = badge.animate(delay: 120.ms).fadeIn(duration: 320.ms).scale(
            begin: const Offset(0.7, 0.7),
            end: const Offset(1, 1),
            duration: 440.ms,
            curve: WxTokens.curveSpring,
          );
    }

    final card = Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: const EdgeInsets.all(28),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          badge,
          const SizedBox(height: WxTokens.space4),
          Text(
            l.compareEmpty,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: scheme.onSurface.withValues(alpha: 0.75),
              fontSize: 14,
            ),
          ),
          const SizedBox(height: WxTokens.space5),
          FilledButton.icon(
            onPressed: () => GoRouter.of(context).push('/search'),
            icon: const Icon(Icons.add),
            label: Text(l.compareAddCity),
          ),
        ],
      ),
    );

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Center(
        child: reduced
            ? card
            : card.animate().fadeIn(duration: 380.ms).moveY(
                  begin: 14,
                  end: 0,
                  duration: 480.ms,
                  curve: WxTokens.curveSpring,
                ),
      ),
    );
  }
}

class _CompareGrid extends StatelessWidget {
  const _CompareGrid({required this.places});
  final List<PlaceSuggestion> places;

  @override
  Widget build(BuildContext context) {
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    return LayoutBuilder(
      builder: (ctx, c) {
        final cols = c.maxWidth > 600 ? 3 : 2;
        return GridView.builder(
          padding: const EdgeInsets.all(WxTokens.space3),
          itemCount: places.length,
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: cols,
            mainAxisSpacing: WxTokens.space3,
            crossAxisSpacing: WxTokens.space3,
            childAspectRatio: 0.95,
          ),
          itemBuilder: (ctx, i) {
            final p = places[i];
            // Stable identity keyed on the place id so the grid diffs cleanly
            // when a favourite is added or removed — the springy entrance then
            // plays for the genuinely-new tile rather than the whole grid.
            final tile = _CompareTile(
              key: ValueKey('cmp-grid-${p.id}'),
              place: p,
              index: i,
            );
            if (reduced) return tile;
            // Cap the cascade so large favourite sets still settle quickly.
            final delay = (60 * (i.clamp(0, 10))).ms;
            return tile.animate(delay: delay).fadeIn(duration: 320.ms).scale(
                  begin: const Offset(0.9, 0.9),
                  end: const Offset(1, 1),
                  duration: 380.ms,
                  curve: WxTokens.curveSpring,
                );
          },
        );
      },
    );
  }
}

class _CompareTile extends ConsumerWidget {
  const _CompareTile({super.key, required this.place, required this.index});
  final PlaceSuggestion place;
  final int index;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final wxAsync = ref.watch(weatherForPlaceProvider(place.id));
    return wxAsync.when(
      loading: () => _LoadingTile(name: place.name, country: place.country),
      error: (e, _) => _ErrorTile(name: place.name, country: place.country),
      data: (data) => Dismissible(
        key: ValueKey('cmp-${place.id}'),
        direction: DismissDirection.endToStart,
        // Smooth, on-brand collapse after the swipe completes.
        resizeDuration: WxTokens.durationFlow,
        movementDuration: WxTokens.durationFlow,
        background: Container(
          alignment: Alignment.centerRight,
          padding: const EdgeInsets.only(right: 16),
          decoration: BoxDecoration(
            color: const Color(0xFFEF4444).withValues(alpha: 0.18),
            borderRadius: BorderRadius.circular(WxTokens.radiusMd),
          ),
          child: const Icon(Icons.delete, color: Color(0xFFFCA5A5)),
        ),
        onDismissed: (_) =>
            ref.read(favoritesProvider.notifier).remove(place.id),
        child: _LoadedTile(weather: data, place: place),
      ),
    );
  }
}

class _LoadedTile extends StatelessWidget {
  const _LoadedTile({required this.weather, required this.place});
  final WeatherResponse weather;
  final PlaceSuggestion place;

  @override
  Widget build(BuildContext context) {
    final palette = WeatherPalette.pair(weather.current.condition);
    final today = weather.daily.isNotEmpty ? weather.daily.first : null;
    final showRain = today?.precipitationProbability != null &&
        today!.precipitationProbability! > 10;

    return Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: const EdgeInsets.all(14),
      onTap: () => GoRouter.of(context).push('/forecast/${place.id}'),
      child: Stack(
        children: [
          // Per-tile weather-glow halo
          Positioned(
            right: -28,
            top: -28,
            child: Container(
              width: 90,
              height: 90,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: palette.glow.withValues(alpha: 0.25),
                boxShadow: [
                  BoxShadow(
                    color: palette.glow.withValues(alpha: 0.4),
                    blurRadius: 40,
                    spreadRadius: 4,
                  ),
                ],
              ),
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                weather.place.name,
                style: const TextStyle(
                  fontFamily: 'Manrope',
                  fontWeight: FontWeight.w600,
                  fontSize: 15,
                ),
                overflow: TextOverflow.ellipsis,
              ),
              Text(
                weather.place.country,
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.55),
                  fontSize: 11,
                ),
                overflow: TextOverflow.ellipsis,
              ),
              const Spacer(),
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: Text(
                      '${weather.current.temperature.round()}°',
                      style: TextStyle(
                        fontFamily: 'Manrope',
                        fontSize: 38,
                        fontWeight: FontWeight.w300,
                        letterSpacing: -1.5,
                        height: 1,
                        color: Theme.of(context).colorScheme.onSurface,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                  ),
                  Icon(
                    _iconFor(weather.current.condition),
                    size: 30,
                    color: palette.accent,
                    shadows: [
                      Shadow(
                        color: palette.glow.withValues(alpha: 0.5),
                        blurRadius: 10,
                      ),
                    ],
                  ),
                ],
              ),
              const SizedBox(height: 6),
              if (today != null)
                Row(
                  children: [
                    Text(
                      '${today.temperatureMin.round()}° · ${today.temperatureMax.round()}°',
                      style: TextStyle(
                        fontSize: 11.5,
                        color: Colors.white.withValues(alpha: 0.55),
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                    if (showRain) ...[
                      const Spacer(),
                      const Icon(
                        Icons.water_drop_outlined,
                        size: 11,
                        color: Color(0xFF38BDF8),
                      ),
                      const SizedBox(width: 2),
                      Text(
                        '${today.precipitationProbability!.round()}%',
                        style: const TextStyle(
                          fontSize: 11,
                          color: Color(0xFF38BDF8),
                          fontFeatures: [FontFeature.tabularFigures()],
                        ),
                      ),
                    ],
                  ],
                ),
            ],
          ),
        ],
      ),
    );
  }

  IconData _iconFor(String c) {
    switch (c) {
      case 'clear-day':
        return Icons.wb_sunny_outlined;
      case 'clear-night':
        return Icons.nightlight_outlined;
      case 'partly-cloudy-day':
      case 'partly-cloudy-night':
        return Icons.wb_cloudy_outlined;
      case 'cloudy':
      case 'overcast':
        return Icons.cloud_outlined;
      case 'fog':
      case 'haze':
        return Icons.foggy;
      case 'drizzle':
      case 'rain':
        return Icons.water_drop_outlined;
      case 'heavy-rain':
        return Icons.thunderstorm_outlined;
      case 'snow':
      case 'heavy-snow':
      case 'sleet':
        return Icons.ac_unit;
      case 'thunderstorm':
      case 'thunderstorm-rain':
        return Icons.bolt_outlined;
      default:
        return Icons.help_outline;
    }
  }
}

class _LoadingTile extends StatelessWidget {
  const _LoadingTile({required this.name, required this.country});
  final String name;
  final String country;

  @override
  Widget build(BuildContext context) => Surface(
        tier: SurfaceTier.t2,
        radius: WxTokens.radiusLg,
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              name,
              style: const TextStyle(
                fontFamily: 'Manrope',
                fontWeight: FontWeight.w600,
                fontSize: 15,
              ),
            ),
            Text(
              country,
              style: TextStyle(
                color: Colors.white.withValues(alpha: 0.55),
                fontSize: 11,
              ),
            ),
            const Spacer(),
            const SizedBox(
              height: 22,
              width: 22,
              child: CircularProgressIndicator(strokeWidth: 2),
            ),
          ],
        ),
      );
}

class _ErrorTile extends StatelessWidget {
  const _ErrorTile({required this.name, required this.country});
  final String name;
  final String country;

  @override
  Widget build(BuildContext context) => Surface(
        tier: SurfaceTier.t2,
        radius: WxTokens.radiusLg,
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              name,
              style: const TextStyle(
                fontFamily: 'Manrope',
                fontWeight: FontWeight.w600,
                fontSize: 15,
              ),
            ),
            Text(
              country,
              style: TextStyle(
                color: Colors.white.withValues(alpha: 0.55),
                fontSize: 11,
              ),
            ),
            const Spacer(),
            const Icon(Icons.cloud_off, color: Color(0xFFFCA5A5)),
          ],
        ),
      );
}
