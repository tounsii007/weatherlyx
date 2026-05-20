import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/tokens.dart';
import '../../data/providers/weather_provider.dart';
import '../../l10n/gen/app_localizations.dart';
import '../../widgets/dashboard.dart';
import '../../widgets/primitives/surface.dart';

/// ForecastScreen — place-specific detail route (/forecast/:placeId).
///
/// Same shape as HomeScreen but driven by a placeId instead of geolocation.
/// Both delegate to the shared [Dashboard] widget — keep them visually
/// identical so the user doesn't notice the routing layer.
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
            child: Surface(
              tier: SurfaceTier.t2,
              radius: WxTokens.radiusLg,
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.error_outline,
                    size: 36,
                    color: Color(0xFFEF4444),
                  ),
                  const SizedBox(height: 12),
                  Text(l.errorsGeneric, textAlign: TextAlign.center),
                ],
              ),
            ),
          ),
        ),
        data: (data) => Dashboard(
          data: data,
          onRefresh: () async {
            ref.invalidate(weatherForPlaceProvider(placeId));
          },
        ),
      ),
    );
  }
}
