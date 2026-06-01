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

/// FavoritesScreen — the dedicated list of saved places.
///
/// Each row loads that place's current weather and shows a compact summary
/// (name, current temp + condition, today's range / rain chance). Tapping a
/// row opens its full forecast; swiping it away or long-pressing it removes
/// the favourite (with an Undo affordance). Mirrors the visual language of the
/// Compare grid but in a single-column reading layout.
///
/// All motion is gated on [MediaQuery.disableAnimations]; colours come from the
/// theme + [WeatherPalette] so it reads correctly in both light and dark.
class FavoritesScreen extends ConsumerWidget {
  const FavoritesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppL.of(context);
    final favoritesAsync = ref.watch(favoritesProvider);

    return Scaffold(
      appBar: AppBar(
        title: Text(l.favoritesTitle),
        actions: [
          IconButton(
            icon: const Icon(Icons.add_location_alt_outlined),
            tooltip: l.favoritesAdd,
            onPressed: () => context.push('/search'),
          ),
        ],
      ),
      body: favoritesAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text(l.errorsGeneric)),
        data: (favorites) {
          if (favorites.isEmpty) return _EmptyState(l: l);
          return _FavoritesList(places: favorites);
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
      child: Icon(Icons.star_outline, size: 30, color: scheme.primary),
    );
    if (!reduced) {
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
            l.favoritesEmpty,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: scheme.onSurface.withValues(alpha: 0.75),
              fontSize: 14,
              height: 1.4,
            ),
          ),
          const SizedBox(height: WxTokens.space5),
          FilledButton.icon(
            onPressed: () => GoRouter.of(context).push('/search'),
            icon: const Icon(Icons.add),
            label: Text(l.favoritesAdd),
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

class _FavoritesList extends StatelessWidget {
  const _FavoritesList({required this.places});
  final List<PlaceSuggestion> places;

  @override
  Widget build(BuildContext context) {
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
      itemCount: places.length,
      separatorBuilder: (_, __) => const SizedBox(height: WxTokens.space3),
      itemBuilder: (ctx, i) {
        final p = places[i];
        // Keyed on the place id so the list diffs cleanly on add/remove and
        // the entrance only plays for genuinely-new rows.
        final row = _FavoriteRow(key: ValueKey('fav-${p.id}'), place: p);
        if (reduced) return row;
        final delay = (50 * (i.clamp(0, 10))).ms;
        return row.animate(delay: delay).fadeIn(duration: 320.ms).moveY(
              begin: 12,
              end: 0,
              duration: 420.ms,
              curve: WxTokens.curveSpring,
            );
      },
    );
  }
}

class _FavoriteRow extends ConsumerWidget {
  const _FavoriteRow({super.key, required this.place});
  final PlaceSuggestion place;

  void _remove(BuildContext context, WidgetRef ref) {
    final l = AppL.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final removed = place;
    ref.read(favoritesProvider.notifier).remove(place.id);
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(l.favoritesRemoved(removed.name)),
          action: SnackBarAction(
            label: l.commonUndo,
            onPressed: () => ref.read(favoritesProvider.notifier).add(removed),
          ),
        ),
      );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final wxAsync = ref.watch(weatherForPlaceProvider(place.id));

    return Dismissible(
      key: ValueKey('fav-dismiss-${place.id}'),
      direction: DismissDirection.endToStart,
      resizeDuration: WxTokens.durationFlow,
      movementDuration: WxTokens.durationFlow,
      background: _DismissBackground(label: AppL.of(context).favoritesRemove),
      onDismissed: (_) => _remove(context, ref),
      child: wxAsync.when(
        loading: () => _SkeletonTile(name: place.name, country: place.country),
        error: (e, _) => _SkeletonTile(
          name: place.name,
          country: place.country,
          failed: true,
        ),
        data: (data) => _LoadedTile(
          weather: data,
          place: place,
          onTap: () => GoRouter.of(context).push('/forecast/${place.id}'),
          onRemove: () => _remove(context, ref),
        ),
      ),
    );
  }
}

class _DismissBackground extends StatelessWidget {
  const _DismissBackground({required this.label});
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      alignment: Alignment.centerRight,
      padding: const EdgeInsets.symmetric(horizontal: 22),
      decoration: BoxDecoration(
        color: const Color(0xFFEF4444).withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(WxTokens.radiusLg),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            label,
            style: const TextStyle(
              color: Color(0xFFFCA5A5),
              fontWeight: FontWeight.w600,
              fontSize: 13,
            ),
          ),
          const SizedBox(width: 8),
          const Icon(Icons.delete_outline, color: Color(0xFFFCA5A5)),
        ],
      ),
    );
  }
}

/// A loaded favourite row — current temp, condition icon, and today's range,
/// over a faint weather-glow halo. Tap opens the forecast; long-press removes.
class _LoadedTile extends StatelessWidget {
  const _LoadedTile({
    required this.weather,
    required this.place,
    required this.onTap,
    required this.onRemove,
  });

  final WeatherResponse weather;
  final PlaceSuggestion place;
  final VoidCallback onTap;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final l = AppL.of(context);
    final scheme = Theme.of(context).colorScheme;
    final palette = WeatherPalette.pair(weather.current.condition);
    final today = weather.daily.isNotEmpty ? weather.daily.first : null;
    final showRain = today?.precipitationProbability != null &&
        today!.precipitationProbability! > 10;
    final muted = scheme.onSurfaceVariant;

    return GestureDetector(
      onLongPress: onRemove,
      child: Surface(
        tier: SurfaceTier.t2,
        radius: WxTokens.radiusLg,
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
        onTap: onTap,
        glow: palette.accent,
        child: Stack(
          children: [
            // Weather-glow halo in the trailing edge.
            Positioned(
              right: -30,
              top: -34,
              child: Container(
                width: 92,
                height: 92,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: palette.glow.withValues(alpha: 0.22),
                  boxShadow: [
                    BoxShadow(
                      color: palette.glow.withValues(alpha: 0.35),
                      blurRadius: 38,
                      spreadRadius: 2,
                    ),
                  ],
                ),
              ),
            ),
            Row(
              children: [
                // Condition icon
                Icon(
                  _iconFor(weather.current.condition),
                  size: 34,
                  color: palette.accent,
                  shadows: [
                    Shadow(
                      color: palette.glow.withValues(alpha: 0.5),
                      blurRadius: 12,
                    ),
                  ],
                ),
                const SizedBox(width: WxTokens.space4),
                // Name + sub
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        weather.place.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontFamily: 'Manrope',
                          fontWeight: FontWeight.w600,
                          fontSize: 16,
                          letterSpacing: -0.2,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        weather.place.country,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 12, color: muted),
                      ),
                      if (today != null) ...[
                        const SizedBox(height: 6),
                        Row(
                          children: [
                            Text(
                              '${today.temperatureMin.round()}° · ${today.temperatureMax.round()}°',
                              style: TextStyle(
                                fontSize: 12,
                                color: muted,
                                fontFeatures: const [
                                  FontFeature.tabularFigures(),
                                ],
                              ),
                            ),
                            if (showRain) ...[
                              const SizedBox(width: 10),
                              const Icon(
                                Icons.water_drop_outlined,
                                size: 12,
                                color: Color(0xFF38BDF8),
                              ),
                              const SizedBox(width: 2),
                              Text(
                                l.weatherPrecipitationChance(
                                  today.precipitationProbability!.round(),
                                ),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: Color(0xFF38BDF8),
                                  fontFeatures: [FontFeature.tabularFigures()],
                                ),
                              ),
                            ],
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(width: WxTokens.space3),
                // Current temperature
                Text(
                  '${weather.current.temperature.round()}°',
                  style: TextStyle(
                    fontFamily: 'Manrope',
                    fontSize: 38,
                    fontWeight: FontWeight.w300,
                    letterSpacing: -1.5,
                    height: 1,
                    color: scheme.onSurface,
                    fontFeatures: const [FontFeature.tabularFigures()],
                  ),
                ),
              ],
            ),
          ],
        ),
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
      case 'dust':
        return Icons.foggy;
      case 'drizzle':
      case 'rain':
      case 'showers':
        return Icons.water_drop_outlined;
      case 'heavy-rain':
        return Icons.thunderstorm_outlined;
      case 'snow':
      case 'heavy-snow':
      case 'sleet':
      case 'hail':
        return Icons.ac_unit;
      case 'thunderstorm':
      case 'thunderstorm-rain':
        return Icons.bolt_outlined;
      case 'wind':
        return Icons.air;
      default:
        return Icons.help_outline;
    }
  }
}

/// Placeholder row used while a favourite's weather is loading, or a muted
/// "couldn't load" variant when the fetch failed. Keeps the name visible so
/// the list never collapses to bare spinners.
class _SkeletonTile extends StatelessWidget {
  const _SkeletonTile({
    required this.name,
    required this.country,
    this.failed = false,
  });

  final String name;
  final String country;
  final bool failed;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final muted = scheme.onSurfaceVariant;
    return Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
      child: Row(
        children: [
          Icon(
            failed ? Icons.cloud_off : Icons.location_on_outlined,
            size: 30,
            color: failed ? const Color(0xFFFCA5A5) : muted,
          ),
          const SizedBox(width: WxTokens.space4),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontFamily: 'Manrope',
                    fontWeight: FontWeight.w600,
                    fontSize: 16,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  country,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 12, color: muted),
                ),
              ],
            ),
          ),
          if (!failed)
            const SizedBox(
              height: 20,
              width: 20,
              child: CircularProgressIndicator(strokeWidth: 2),
            ),
        ],
      ),
    );
  }
}
