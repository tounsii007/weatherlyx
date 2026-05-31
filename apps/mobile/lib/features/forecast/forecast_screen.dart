import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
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
///
/// Load polish: the three async states (loading / error / data) cross-fade
/// through an [AnimatedSwitcher] so the spinner → dashboard hand-off is a
/// smooth dissolve rather than a hard cut. The loading view is a gently
/// breathing glass card, and the error card springs in. All motion is gated
/// on [MediaQuery.disableAnimations].
class ForecastScreen extends ConsumerWidget {
  const ForecastScreen({super.key, required this.placeId});
  final int placeId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppL.of(context);
    final wx = ref.watch(weatherForPlaceProvider(placeId));
    final reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;

    final body = wx.when(
      loading: () =>
          _LoadingView(key: const ValueKey('loading'), reduced: reduced),
      error: (e, _) => _ErrorView(
        key: const ValueKey('error'),
        message: l.errorsGeneric,
        reduced: reduced,
      ),
      data: (data) => Dashboard(
        key: const ValueKey('data'),
        data: data,
        onRefresh: () async {
          ref.invalidate(weatherForPlaceProvider(placeId));
        },
      ),
    );

    return Scaffold(
      extendBodyBehindAppBar: true,
      appBar: AppBar(title: Text(l.appName)),
      body: reduced
          ? body
          : AnimatedSwitcher(
              duration: WxTokens.durationFlow,
              switchInCurve: WxTokens.curveStandard,
              switchOutCurve: WxTokens.curveStandard,
              child: body,
            ),
    );
  }
}

/// Branded loading view — a glass card holding the spinner, centred in place
/// of the bare progress indicator so the wait sits in the app's glass
/// language. The card breathes (a gentle scale pulse) while in flight. Under
/// reduced motion it renders at rest (no pulse, no entrance).
class _LoadingView extends StatelessWidget {
  const _LoadingView({super.key, required this.reduced});
  final bool reduced;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;

    final card = Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: const EdgeInsets.all(24),
      child: SizedBox(
        width: 32,
        height: 32,
        child:
            CircularProgressIndicator(strokeWidth: 2.4, color: scheme.primary),
      ),
    );

    if (reduced) return Center(child: card);

    // Entrance: fade + spring scale; then a slow, continuous breathing pulse.
    final animated = card
        .animate(onPlay: (c) => c.repeat(reverse: true))
        .scaleXY(
          begin: 0.97,
          end: 1.03,
          duration: WxTokens.durationLush,
          curve: WxTokens.curveStandard,
        )
        .animate()
        .fadeIn(duration: 320.ms)
        .scale(
          begin: const Offset(0.94, 0.94),
          end: const Offset(1, 1),
          duration: 420.ms,
          curve: WxTokens.curveSpring,
        );

    return Center(child: animated);
  }
}

/// Error view — the original glass card, now with a gated spring entrance and
/// a little pop on the alert icon.
class _ErrorView extends StatelessWidget {
  const _ErrorView({
    super.key,
    required this.message,
    required this.reduced,
  });

  final String message;
  final bool reduced;

  @override
  Widget build(BuildContext context) {
    Widget icon = const Icon(
      Icons.error_outline,
      size: 36,
      color: Color(0xFFEF4444),
    );
    if (!reduced) {
      icon = icon.animate(delay: 120.ms).fadeIn(duration: 300.ms).scale(
            begin: const Offset(0.7, 0.7),
            end: const Offset(1, 1),
            duration: 440.ms,
            curve: WxTokens.curveSpring,
          );
    }

    final card = Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          icon,
          const SizedBox(height: 12),
          Text(message, textAlign: TextAlign.center),
        ],
      ),
    );

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: reduced
            ? card
            : card.animate().fadeIn(duration: 360.ms).moveY(
                  begin: 14,
                  end: 0,
                  duration: 480.ms,
                  curve: WxTokens.curveSpring,
                ),
      ),
    );
  }
}
