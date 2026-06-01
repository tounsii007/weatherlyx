import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme/tokens.dart';
import '../../data/providers/weather_provider.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/dashboard.dart';
import '../../widgets/primitives/surface.dart';

/// HomeScreen — landing route.  Resolves the user's geolocation, then
/// delegates rendering to the shared [Dashboard] widget so home + forecast
/// stay in lockstep.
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
            icon: const Icon(Icons.star_outline),
            tooltip: l.favoritesTitle,
            onPressed: () => context.push('/favorites'),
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
        loading: () => const _LoadingShimmer(),
        error: (e, _) => _Error(message: l.errorsGeneric),
        data: (loc) {
          if (loc == null) return _LocationDenied(message: l.errorsLocationDenied);
          final wx = ref.watch(weatherForCoordsProvider(loc));
          return wx.when(
            loading: () => const _LoadingShimmer(),
            error: (e, _) => _Error(message: l.errorsGeneric),
            data: (data) => Dashboard(
              data: data,
              onRefresh: () async {
                // Trigger a re-fetch by invalidating the family provider entry.
                ref.invalidate(weatherForCoordsProvider(loc));
              },
            ),
          );
        },
      ),
    );
  }
}

/// Shimmer placeholder while we wait for weather — matches the real
/// Dashboard's shape so hydration doesn't pop.
class _LoadingShimmer extends StatelessWidget {
  const _LoadingShimmer();

  @override
  Widget build(BuildContext context) {
    Widget block(double h) => Surface(
          tier: SurfaceTier.t2,
          radius: WxTokens.radiusLg,
          padding: EdgeInsets.zero,
          child: SizedBox(height: h, width: double.infinity),
        ).animate(onPlay: (c) => c.repeat()).shimmer(
              delay: 200.ms,
              duration: 1400.ms,
              color: Colors.white.withValues(alpha: 0.06),
            );

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 90, 16, 28),
      children: [
        block(220),
        const SizedBox(height: WxTokens.space5),
        SizedBox(
          height: 168,
          child: GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: WxTokens.space3,
            crossAxisSpacing: WxTokens.space3,
            childAspectRatio: 1.65,
            children: [for (var i = 0; i < 6; i++) block(76)],
          ),
        ),
        const SizedBox(height: WxTokens.space5),
        block(140),
        const SizedBox(height: WxTokens.space5),
        block(360),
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
          child: Surface(
            tier: SurfaceTier.t2,
            radius: WxTokens.radiusLg,
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.error_outline, size: 36, color: Color(0xFFEF4444)),
                const SizedBox(height: 12),
                Text(message, textAlign: TextAlign.center),
              ],
            ),
          ),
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
          child: Surface(
            tier: SurfaceTier.t2,
            radius: WxTokens.radiusLg,
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.location_off, size: 48, color: Color(0xFF94A3B8)),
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
        ),
      );
}
