import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../data/api_client.dart';
import '../../data/models/weather.dart';
import '../../data/providers/favorites_provider.dart';
import '../../data/providers/weather_provider.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/forecast_summary_card.dart';

/// Side-by-side comparison of saved cities. Each tile is a `ForecastSummaryCard`,
/// arranged in a responsive grid.
///
/// - Empty state: prompts to add at least two cities
/// - Loading: shimmer placeholders
/// - Each tile reads its own `weatherForPlaceProvider` so failures are isolated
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
          if (favorites.length < 2) {
            return Padding(
              padding: const EdgeInsets.all(24),
              child: Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.compare_arrows, size: 56, color: Colors.white24),
                    const SizedBox(height: 16),
                    Text(l.compareEmpty, textAlign: TextAlign.center),
                    const SizedBox(height: 24),
                    FilledButton.icon(
                      onPressed: () => context.push('/search'),
                      icon: const Icon(Icons.add),
                      label: Text(l.compareAddCity),
                    ),
                  ],
                ),
              ),
            );
          }
          return _CompareGrid(places: favorites);
        },
      ),
    );
  }
}

class _CompareGrid extends StatelessWidget {
  const _CompareGrid({required this.places});
  final List<PlaceSuggestion> places;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (ctx, c) {
        final cols = c.maxWidth > 600 ? 3 : 2;
        return GridView.builder(
          padding: const EdgeInsets.all(12),
          itemCount: places.length,
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: cols,
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 0.95,
          ),
          itemBuilder: (ctx, i) {
            final p = places[i];
            return _CompareTile(place: p);
          },
        );
      },
    );
  }
}

class _CompareTile extends ConsumerWidget {
  const _CompareTile({required this.place});
  final PlaceSuggestion place;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final wxAsync = ref.watch(weatherForPlaceProvider(place.id));
    return wxAsync.when(
      loading: () => _LoadingTile(name: place.name, country: place.country),
      error: (e, _) => _ErrorTile(name: place.name, country: place.country),
      data: (data) => Dismissible(
        key: ValueKey('cmp-${place.id}'),
        direction: DismissDirection.endToStart,
        background: Container(
          alignment: Alignment.centerRight,
          padding: const EdgeInsets.only(right: 16),
          decoration: BoxDecoration(
            color: const Color(0x33EF4444),
            borderRadius: BorderRadius.circular(16),
          ),
          child: const Icon(Icons.delete, color: Color(0xFFFCA5A5)),
        ),
        onDismissed: (_) =>
            ref.read(favoritesProvider.notifier).remove(place.id),
        child: ForecastSummaryCard(
          weather: data,
          onTap: () => GoRouter.of(context).push('/forecast/${place.id}'),
        ),
      ),
    );
  }
}

class _LoadingTile extends StatelessWidget {
  const _LoadingTile({required this.name, required this.country});
  final String name;
  final String country;
  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.04),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
        ),
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(name, style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 16)),
            Text(country, style: const TextStyle(color: Colors.white60, fontSize: 12)),
            const SizedBox(height: 14),
            const SizedBox(
              height: 24, width: 24,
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
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(
          color: const Color(0x33EF4444),
          borderRadius: BorderRadius.circular(16),
        ),
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(name, style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 16)),
            Text(country, style: const TextStyle(color: Colors.white60, fontSize: 12)),
            const Spacer(),
            const Icon(Icons.cloud_off, color: Color(0xFFFCA5A5)),
          ],
        ),
      );
}
